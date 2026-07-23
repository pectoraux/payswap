/**
 * DeveloperService — developer accounts, applications, API credentials
 *
 * Supports: pk_test_, pk_live_, sk_test_, sk_live_ keys with scoped permissions,
 * expiration, rotation, revocation, audit logging.
 */

import { db } from "../../db";
import { safeJsonStringify, parseJsonField } from "../../packages/shared";
import crypto from "crypto";
import { auditService } from "../audit/audit-service";
import { getEventBus } from "../events/event-bus";

const DEV_EVENTS = {
  DEVELOPER_CREATED: "developer.created",
  APPLICATION_CREATED: "developer.application_created",
  CREDENTIAL_CREATED: "developer.credential_created",
  CREDENTIAL_REVOKED: "developer.credential_revoked",
} as const;

function generateCredentialKey(type: string): { fullKey: string; keyHash: string; prefix: string } {
  const random = crypto.randomBytes(24).toString("hex");
  const fullKey = `${type}_${random}`;
  const keyHash = crypto.createHash("sha256").update(fullKey).digest("hex");
  const prefix = fullKey.slice(0, 12);
  return { fullKey, keyHash, prefix };
}

export class DeveloperService {
  async createAccount(input: { email: string; name: string; userId?: string }): Promise<{ id: string; email: string; status: string }> {
    const existing = await db.developerAccount.findUnique({ where: { email: input.email } });
    if (existing) throw new Error("Developer account already exists with this email");

    const account = await db.developerAccount.create({
      data: { email: input.email, name: input.name, userId: input.userId ?? null },
    });

    // Create default billing
    await db.developerBilling.create({ data: { developerId: account.id, plan: "FREE" } });

    const bus = getEventBus();
    await bus.publish(DEV_EVENTS.DEVELOPER_CREATED, { developerId: account.id, email: input.email }, { developerId: account.id });
    await auditService.log({ action: "developer.account_created", resource: "developer_account", metadata: { developerId: account.id, email: input.email } });

    return { id: account.id, email: account.email, status: account.status };
  }

  async getAccount(id: string) {
    return db.developerAccount.findUnique({ where: { id }, include: { billing: true } });
  }

  async listAccounts() {
    return db.developerAccount.findMany({ orderBy: { createdAt: "desc" }, take: 50 });
  }

  async createApplication(input: { developerId: string; name: string; description?: string; appType?: string; webhookUrl?: string }): Promise<{ id: string; clientId: string; name: string }> {
    const clientId = `pswap_client_${crypto.randomBytes(12).toString("hex")}`;
    const app = await db.developerApplication.create({
      data: {
        developerId: input.developerId,
        name: input.name,
        description: input.description ?? "",
        appType: input.appType ?? "WEB",
        webhookUrl: input.webhookUrl ?? null,
        clientId,
      },
    });

    const bus = getEventBus();
    await bus.publish(DEV_EVENTS.APPLICATION_CREATED, { applicationId: app.id, developerId: input.developerId }, { applicationId: app.id });
    await auditService.log({ action: "developer.application_created", resource: "developer_application", metadata: { applicationId: app.id, name: input.name } });

    return { id: app.id, clientId: app.clientId, name: app.name };
  }

  async getApplication(id: string) {
    return db.developerApplication.findUnique({ where: { id } });
  }

  async listApplications(developerId: string) {
    return db.developerApplication.findMany({ where: { developerId }, orderBy: { createdAt: "desc" } });
  }

  async createCredential(input: {
    developerId?: string;
    applicationId?: string;
    organizationId?: string;
    credentialType: string; // pk_test | pk_live | sk_test | sk_live
    scopes?: string[];
    expiresAt?: Date;
  }): Promise<{ id: string; key: string; prefix: string; credentialType: string; environment: string }> {
    const { fullKey, keyHash, prefix } = generateCredentialKey(input.credentialType);
    const environment = input.credentialType.includes("test") ? "TEST" : "LIVE";

    const credential = await db.apiCredential.create({
      data: {
        developerId: input.developerId ?? null,
        applicationId: input.applicationId ?? null,
        organizationId: input.organizationId ?? null,
        credentialType: input.credentialType,
        keyHash,
        prefix,
        environment,
        scopes: safeJsonStringify(input.scopes ?? []),
        expiresAt: input.expiresAt ?? null,
      },
    });

    const bus = getEventBus();
    await bus.publish(DEV_EVENTS.CREDENTIAL_CREATED, { credentialId: credential.id, credentialType: input.credentialType, environment }, { credentialId: credential.id });
    await auditService.log({ action: "developer.credential_created", resource: "api_credential", metadata: { credentialId: credential.id, credentialType: input.credentialType, environment } });

    return { id: credential.id, key: fullKey, prefix, credentialType: input.credentialType, environment };
  }

  async revokeCredential(credentialId: string): Promise<void> {
    await db.apiCredential.update({ where: { id: credentialId }, data: { isActive: false, revokedAt: new Date() } });
    const bus = getEventBus();
    await bus.publish(DEV_EVENTS.CREDENTIAL_REVOKED, { credentialId }, { credentialId });
    await auditService.log({ action: "developer.credential_revoked", resource: "api_credential", metadata: { credentialId } });
  }

  async listCredentials(developerId: string) {
    return db.apiCredential.findMany({ where: { developerId, isActive: true }, orderBy: { createdAt: "desc" } });
  }

  async recordUsage(input: {
    credentialId?: string;
    endpoint: string;
    method: string;
    statusCode: number;
    responseTimeMs: number;
    developerId?: string;
    organizationId?: string;
    ipAddress?: string;
    userAgent?: string;
  }): Promise<void> {
    await db.apiUsageRecord.create({ data: input });
  }

  async getUsageStats(developerId: string) {
    const records = await db.apiUsageRecord.findMany({ where: { developerId }, orderBy: { timestamp: "desc" }, take: 1000 });
    const byEndpoint: Record<string, number> = {};
    let totalCalls = 0;
    let avgResponseTime = 0;
    let errorCount = 0;
    for (const r of records) {
      totalCalls++;
      avgResponseTime += r.responseTimeMs;
      if (r.statusCode >= 400) errorCount++;
      byEndpoint[r.endpoint] = (byEndpoint[r.endpoint] ?? 0) + 1;
    }
    return {
      totalCalls,
      avgResponseTime: totalCalls > 0 ? Math.round(avgResponseTime / totalCalls) : 0,
      errorRate: totalCalls > 0 ? (errorCount / totalCalls) * 100 : 0,
      byEndpoint,
    };
  }
}

export const developerService = new DeveloperService();
export { DEV_EVENTS };
