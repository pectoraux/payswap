/**
 * MarketplaceService — developer application marketplace
 *
 * Apps: remittance, payroll, lending, merchant tools, community finance, AI agents
 * Features: publish, review, install, revenue shares
 */

import { db } from "../../db";
import { safeJsonStringify, parseJsonField } from "../../packages/shared";
import { auditService } from "../audit/audit-service";

export class MarketplaceService {
  async publishApp(input: {
    developerId: string;
    name: string;
    slug: string;
    description?: string;
    category?: string;
    pricingModel?: string;
    priceAmount?: string;
    priceCurrency?: string;
    iconUrl?: string;
    websiteUrl?: string;
    documentationUrl?: string;
  }): Promise<{ id: string; slug: string; status: string }> {
    const existing = await db.application.findUnique({ where: { slug: input.slug } });
    if (existing) throw new Error("App with this slug already exists");

    const app = await db.application.create({
      data: {
        developerId: input.developerId,
        name: input.name,
        slug: input.slug,
        description: input.description ?? "",
        category: input.category ?? "PAYMENTS",
        pricingModel: input.pricingModel ?? "FREE",
        priceAmount: input.priceAmount ?? "0",
        priceCurrency: input.priceCurrency ?? "USD",
        iconUrl: input.iconUrl ?? null,
        websiteUrl: input.websiteUrl ?? null,
        documentationUrl: input.documentationUrl ?? null,
        status: "PUBLISHED",
        publishedAt: new Date(),
      },
    });

    await auditService.log({ action: "marketplace.app_published", resource: "application", metadata: { appId: app.id, name: input.name, slug: input.slug } });
    return { id: app.id, slug: app.slug, status: "PUBLISHED" };
  }

  async getApp(id: string) {
    return db.application.findUnique({ where: { id }, include: { developer: true, reviews: true } });
  }

  async getAppBySlug(slug: string) {
    return db.application.findUnique({ where: { slug }, include: { developer: true } });
  }

  async listApps(filters?: { category?: string; status?: string }): Promise<unknown[]> {
    const where: Record<string, unknown> = { status: "PUBLISHED" };
    if (filters?.category) where.category = filters.category;
    if (filters?.status) where.status = filters.status;
    return db.application.findMany({ where, orderBy: { installCount: "desc" }, take: 50, include: { developer: { select: { name: true, isVerified: true } } } });
  }

  async reviewApp(input: { applicationId: string; reviewerId: string; reviewerName: string; rating: number; title?: string; body?: string }): Promise<{ id: string; rating: number }> {
    if (input.rating < 1 || input.rating > 5) throw new Error("Rating must be 1-5");
    const review = await db.applicationReview.create({
      data: {
        applicationId: input.applicationId,
        reviewerId: input.reviewerId,
        reviewerName: input.reviewerName,
        rating: input.rating,
        title: input.title ?? "",
        body: input.body ?? "",
      },
    });

    // Update app rating
    const reviews = await db.applicationReview.findMany({ where: { applicationId: input.applicationId } });
    const avgRating = reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length;
    await db.application.update({
      where: { id: input.applicationId },
      data: { rating: avgRating, reviewCount: reviews.length },
    });

    return { id: review.id, rating: input.rating };
  }

  async installApp(input: { applicationId: string; installerId: string; installerType: string }): Promise<{ id: string; status: string }> {
    const install = await db.applicationInstall.create({
      data: { applicationId: input.applicationId, installerId: input.installerId, installerType: input.installerType },
    });
    await db.application.update({ where: { id: input.applicationId }, data: { installCount: { increment: 1 } } });
    await auditService.log({ action: "marketplace.app_installed", resource: "application_install", metadata: { installId: install.id, appId: input.applicationId } });
    return { id: install.id, status: "ACTIVE" };
  }

  async uninstallApp(installId: string): Promise<void> {
    await db.applicationInstall.update({ where: { id: installId }, data: { status: "UNINSTALLED", uninstalledAt: new Date() } });
  }

  async getStats() {
    const totalApps = await db.application.count({ where: { status: "PUBLISHED" } });
    const totalInstalls = await db.applicationInstall.count({ where: { status: "ACTIVE" } });
    const totalReviews = await db.applicationReview.count();
    const totalDevelopers = await db.developerAccount.count();
    return { totalApps, totalInstalls, totalReviews, totalDevelopers };
  }
}

export const marketplaceService = new MarketplaceService();
