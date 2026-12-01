import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ActivityAction, ActivityCategory, CatalogStatus } from '@db';
import { PrismaService } from '@/prisma/prisma.service';
import { NotificationService } from '@/modules/notification/notification.service';
import { ActivityService } from '@/modules/activity/activity.service';

/**
 * Recovers catalogs stuck in transient states.
 *
 * - FILE flow: PENDING -> OCR_PROCESSING -> CLASSIFYING -> REVIEW_REQUIRED
 * - TEXT flow: PENDING -> CLASSIFYING -> REVIEW_REQUIRED
 *
 * If the OCR webhook never arrives or the AI `fetch` hangs (now bounded by
 * AbortController timeouts), the catalog will still eventually flip to FAILED
 * here so the pharmacy sees a retryable error instead of "stuck for 1 day".
 *
 * Thresholds are deliberately generous to avoid racing a legitimate long job:
 *   OCR_PROCESSING / PENDING -> 30 min
 *   CLASSIFYING            -> 15 min
 */
@Injectable()
export class CatalogImportScheduler {
  private readonly logger = new Logger(CatalogImportScheduler.name);
  private readonly pendingTimeoutMs: number;
  private readonly ocrStuckTimeoutMs: number;
  private readonly classifyingTimeoutMs: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationService,
    private readonly activities: ActivityService,
    config: ConfigService,
  ) {
    // Env-configurable stuck thresholds — defaults keep previous behaviour.
    // Supports both _MS and legacy *_MINUTES for convenience.
    const pendingMs = config.get<string>('CATALOG_PENDING_TIMEOUT_MS');
    const pendingMin = config.get<string>('CATALOG_PENDING_TIMEOUT_MINUTES');
    const ocrMs = config.get<string>('CATALOG_OCR_STUCK_TIMEOUT_MS');
    const ocrMin = config.get<string>('CATALOG_OCR_TIMEOUT_MINUTES');
    const classifyingMs = config.get<string>('CATALOG_CLASSIFYING_TIMEOUT_MS');
    const classifyingMin = config.get<string>(
      'CATALOG_CLASSIFYING_TIMEOUT_MINUTES',
    );

    const parse = (
      ms: string | undefined,
      min: string | undefined,
      def: number,
    ) => {
      if (ms != null && ms !== '') {
        const v = Number(ms);
        if (Number.isFinite(v) && v > 0) return v;
      }
      if (min != null && min !== '') {
        const v = Number(min);
        if (Number.isFinite(v) && v > 0) return v * 60_000;
      }
      return def;
    };

    this.pendingTimeoutMs = parse(pendingMs, pendingMin, 30 * 60_000);
    this.ocrStuckTimeoutMs = parse(ocrMs, ocrMin, 30 * 60_000);
    this.classifyingTimeoutMs = parse(
      classifyingMs,
      classifyingMin,
      15 * 60_000,
    );
  }

  @Cron(CronExpression.EVERY_10_MINUTES, { name: 'catalog-stuck-scan' })
  async handleStuckCatalogs(): Promise<void> {
    const now = Date.now();
    const pendingCutoff = new Date(now - this.pendingTimeoutMs);
    const ocrCutoff = new Date(now - this.ocrStuckTimeoutMs);
    const classifyingCutoff = new Date(now - this.classifyingTimeoutMs);

    // ---- pharmacy catalogs (catalogs table) ----
    const stuckPharmacy = await this.prisma.catalog.findMany({
      where: {
        deletedAt: null,
        OR: [
          { status: CatalogStatus.PENDING, updatedAt: { lt: pendingCutoff } },
          {
            status: CatalogStatus.OCR_PROCESSING,
            updatedAt: { lt: ocrCutoff },
          },
          // fallback: queuedAt is set on OCR submission; if missing, use updatedAt
          {
            status: CatalogStatus.OCR_PROCESSING,
            queuedAt: { lt: ocrCutoff },
          },
          {
            status: CatalogStatus.CLASSIFYING,
            updatedAt: { lt: classifyingCutoff },
          },
        ],
      },
      select: { id: true, name: true, pharmacyId: true, status: true },
    });

    for (const cat of stuckPharmacy) {
      const reason =
        cat.status === CatalogStatus.OCR_PROCESSING
          ? `OCR processing timed out (no webhook received for ${Math.round(this.ocrStuckTimeoutMs / 60_000)} min)`
          : cat.status === CatalogStatus.CLASSIFYING
            ? `AI classification timed out (no result for ${Math.round(this.classifyingTimeoutMs / 60_000)} min)`
            : `Import stalled at submission (${Math.round(this.pendingTimeoutMs / 60_000)} min without progress)`;
      await this.failPharmacyCatalog(cat.id, cat.name, cat.pharmacyId, reason);
    }

    // ---- supplier catalogs (supplier_catalogs table) ----
    const stuckSupplier = await this.prisma.supplierCatalog.findMany({
      where: {
        deletedAt: null,
        OR: [
          { status: CatalogStatus.PENDING, updatedAt: { lt: pendingCutoff } },
          {
            status: CatalogStatus.OCR_PROCESSING,
            updatedAt: { lt: ocrCutoff },
          },
          {
            status: CatalogStatus.OCR_PROCESSING,
            queuedAt: { lt: ocrCutoff },
          },
          {
            status: CatalogStatus.CLASSIFYING,
            updatedAt: { lt: classifyingCutoff },
          },
        ],
      },
      select: { id: true, name: true, organizationId: true, status: true },
    });

    for (const cat of stuckSupplier) {
      const reason =
        cat.status === CatalogStatus.OCR_PROCESSING
          ? `OCR processing timed out (no webhook received for ${Math.round(this.ocrStuckTimeoutMs / 60_000)} min)`
          : cat.status === CatalogStatus.CLASSIFYING
            ? `AI classification timed out (no result for ${Math.round(this.classifyingTimeoutMs / 60_000)} min)`
            : `Import stalled at submission (${Math.round(this.pendingTimeoutMs / 60_000)} min without progress)`;
      await this.failSupplierCatalog(
        cat.id,
        cat.name,
        cat.organizationId,
        reason,
      );
    }

    const total = stuckPharmacy.length + stuckSupplier.length;
    if (total > 0) {
      this.logger.warn(
        `Catalog stuck scan: marked ${stuckPharmacy.length} pharmacy + ${stuckSupplier.length} supplier catalog(s) as FAILED (timeout)`,
      );
    }
  }

  private async failPharmacyCatalog(
    id: string,
    name: string,
    pharmacyId: string,
    reason: string,
  ): Promise<void> {
    try {
      await this.prisma.catalog.update({
        where: { id },
        data: {
          status: CatalogStatus.FAILED,
          processedAt: new Date(),
          errorMessage: `${reason}. Please retry — if it persists, try a smaller file or plain text paste.`,
        },
      });
      await this.notifications.notifyCatalogFailed(pharmacyId, {
        rfqTitle: name,
        rfqNumber: reason,
      });
      await this.activities.record({
        category: ActivityCategory.CATALOG,
        action: ActivityAction.FAILED,
        title: `Catalog import timed out: ${name}`,
        message: reason,
        organizationId: pharmacyId,
        actorName: 'System',
        data: { catalogId: id, catalogName: name, reason: 'stuck_timeout' },
        entityType: 'catalog',
        entityId: id,
      });
      this.logger.warn(
        `Marked pharmacy catalog ${id} (${name}) as FAILED: ${reason}`,
      );
    } catch (e) {
      this.logger.error(
        `Failed to mark pharmacy catalog ${id} as FAILED`,
        e as Error,
      );
    }
  }

  private async failSupplierCatalog(
    id: string,
    name: string,
    organizationId: string,
    reason: string,
  ): Promise<void> {
    try {
      await this.prisma.supplierCatalog.update({
        where: { id },
        data: {
          status: CatalogStatus.FAILED,
          processedAt: new Date(),
          errorMessage: `${reason}. Please retry — if it persists, try a smaller file or plain text paste.`,
        },
      });
      await this.notifications.notifyCatalogFailed(organizationId, {
        rfqTitle: name,
        rfqNumber: reason,
      });
      await this.activities.record({
        category: ActivityCategory.CATALOG,
        action: ActivityAction.FAILED,
        title: `Supplier catalog import timed out: ${name}`,
        message: reason,
        organizationId,
        actorName: 'System',
        data: { catalogId: id, catalogName: name, reason: 'stuck_timeout' },
        entityType: 'catalog',
        entityId: id,
      });
      this.logger.warn(
        `Marked supplier catalog ${id} (${name}) as FAILED: ${reason}`,
      );
    } catch (e) {
      this.logger.error(
        `Failed to mark supplier catalog ${id} as FAILED`,
        e as Error,
      );
    }
  }
}
