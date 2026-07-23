/**
 * BillingService — enterprise billing and usage tracking
 *
 * Plans: FREE | STARTER | GROWTH | ENTERPRISE
 * Tracks: API calls, payment volume, fees, invoices
 */

import { db } from "../../db";
import { safeJsonStringify, parseJsonField } from "../../packages/shared";
import { auditService } from "../audit/audit-service";

export class BillingService {
  async getBilling(developerId: string) {
    let billing = await db.developerBilling.findUnique({ where: { developerId }, include: { invoices: true } });
    if (!billing) {
      billing = await db.developerBilling.create({ data: { developerId, plan: "FREE" }, include: { invoices: true } });
    }
    return billing;
  }

  async updatePlan(developerId: string, plan: string): Promise<{ developerId: string; plan: string }> {
    const billing = await this.getBilling(developerId);
    await db.developerBilling.update({ where: { developerId }, data: { plan } });
    await auditService.log({ action: "billing.plan_updated", resource: "developer_billing", metadata: { developerId, from: billing.plan, to: plan } });
    return { developerId, plan };
  }

  async recordUsage(developerId: string, apiCalls: number, paymentVolume: string): Promise<void> {
    const billing = await this.getBilling(developerId);
    await db.developerBilling.update({
      where: { developerId },
      data: {
        monthlyApiCalls: billing.monthlyApiCalls + apiCalls,
        monthlyPaymentVolume: String(Number(billing.monthlyPaymentVolume) + Number(paymentVolume)),
      },
    });
  }

  async createInvoice(input: { billingId: string; period: string; amount: string; apiCalls: number; paymentVolume: string; paymentFees: string; platformFee: string }): Promise<{ id: string; status: string }> {
    const invoice = await db.usageInvoice.create({
      data: {
        billingId: input.billingId,
        period: input.period,
        amount: input.amount,
        apiCalls: input.apiCalls,
        paymentVolume: input.paymentVolume,
        paymentFees: input.paymentFees,
        platformFee: input.platformFee,
        dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      },
    });
    return { id: invoice.id, status: invoice.status };
  }

  async payInvoice(invoiceId: string): Promise<{ id: string; status: string }> {
    const invoice = await db.usageInvoice.update({ where: { id: invoiceId }, data: { status: "PAID", paidAt: new Date() } });
    return { id: invoice.id, status: "PAID" };
  }

  async listInvoices(billingId: string) {
    return db.usageInvoice.findMany({ where: { billingId }, orderBy: { createdAt: "desc" }, take: 50 });
  }

  async getFeeSchedule(name?: string) {
    if (name) {
      const schedule = await db.feeSchedule.findUnique({ where: { name } });
      if (schedule) return schedule;
    }
    let schedule = await db.feeSchedule.findFirst({ where: { isActive: true } });
    if (!schedule) {
      schedule = await db.feeSchedule.create({
        data: { name: "default", paymentFeeBps: 200, payoutFeeBps: 100, fxFeeBps: 50, volumeThresholds: safeJsonStringify([]) },
      });
    }
    return schedule;
  }

  async calculateFee(amount: string, type: "PAYMENT" | "PAYOUT" | "FX"): Promise<{ fee: string; total: string }> {
    const schedule = await this.getFeeSchedule();
    const amt = Number(amount);
    let fee = 0;
    if (type === "PAYMENT") fee = amt * schedule.paymentFeeBps / 10000 + Number(schedule.paymentFeeFixed);
    else if (type === "PAYOUT") fee = amt * schedule.payoutFeeBps / 10000 + Number(schedule.payoutFeeFixed);
    else fee = amt * schedule.fxFeeBps / 10000;
    return { fee: String(Math.ceil(fee)), total: String(amt + fee) };
  }

  async getStats() {
    const billings = await db.developerBilling.findMany();
    const planCounts: Record<string, number> = {};
    let totalApiCalls = 0;
    let totalVolume = 0;
    for (const b of billings) {
      planCounts[b.plan] = (planCounts[b.plan] ?? 0) + 1;
      totalApiCalls += b.monthlyApiCalls;
      totalVolume += Number(b.monthlyPaymentVolume);
    }
    const totalInvoices = await db.usageInvoice.count();
    const paidInvoices = await db.usageInvoice.count({ where: { status: "PAID" } });
    return { planCounts, totalApiCalls, totalVolume: String(totalVolume), totalInvoices, paidInvoices };
  }
}

export const billingService = new BillingService();
