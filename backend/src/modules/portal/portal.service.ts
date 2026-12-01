import { Injectable, Logger } from '@nestjs/common';
import { RfqStatus, QuotationStatus } from '@db';
import { raise } from '@/common/errors/app-errors';
import { deriveAvailability } from '@/common/helpers/availability.helpers';
import { QuotationRepository, RfqRepository } from '@/repositories';

/** Prisma Decimal duck-type — satisfies toNumber() / valueOf() without importing the runtime path. */
type Decimal = { toNumber(): number; valueOf(): string };
import { PrismaService } from '@/prisma/prisma.service';
import type { CreateQuotationDto } from '@/modules/quotation/dto/create-quotation.dto';
import type { UpdateQuotationDto } from '@/modules/quotation/dto/update-quotation.dto';

const SUPPLIER_VISIBLE_STATUSES: RfqStatus[] = [
  RfqStatus.SENT,
  RfqStatus.IN_REVIEW,
];

/** Maximum submitted versions allowed per supplier per RFQ to prevent spam revisions. */
const MAX_SUBMITTED_VERSIONS = 5;

@Injectable()
export class PortalService {
  private readonly logger = new Logger(PortalService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly quotationRepo: QuotationRepository,
    private readonly rfqRepo: RfqRepository,
  ) {}

  // ---------------------------------------------------------------------------
  // Change-detection helpers
  // ---------------------------------------------------------------------------

  /** Normalise a decimal/string/number price to a rounded 2-dp number for comparison. */
  private toNum(v: Decimal | number | string | null | undefined): number {
    if (v == null) return 0;
    return Math.round(Number(v) * 100) / 100;
  }

  private toDateStr(d: Date | string | null | undefined): string {
    if (!d) return '';
    return new Date(d).toISOString().slice(0, 10);
  }

  /**
   * Returns true when the incoming DTO payload is identical to the stored
   * quotation snapshot (items + header fields). Used to block no-op saves and
   * prevent creating empty revision history.
   */
  private isDraftUnchanged(
    existing: {
      notes: string | null;
      deliveryDate: Date | null;
      validUntil: Date | null;
      items: {
        rfqItemId: string;
        unitPrice: Decimal | number;
        currency?: string | null;
        discountPercent: Decimal | number | null;
        freeQuantity: number | null;
        availableQuantity: number | null;
        expiryDate: Date | null;
        promoQuantity: number | null;
        manufacturer: string | null;
        leadTimeDays: number | null;
        moq: number | null;
        notes: string | null;
      }[];
    },
    dto: {
      notes?: string | null;
      deliveryDate?: string | Date | null;
      validUntil?: string | Date | null;
      items?: {
        rfqItemId: string;
        unitPrice: Decimal | number;
        currency?: string | null;
        discountPercent?: Decimal | number | null;
        freeQuantity?: number | null;
        availableQuantity?: number | null;
        expiryDate?: Date | string | null;
        promoQuantity?: number | null;
        manufacturer?: string | null;
        leadTimeDays?: number | null;
        moq?: number | null;
        notes?: string | null;
      }[];
    },
  ): boolean {
    if ((dto.notes ?? '') !== (existing.notes ?? '')) return false;
    if (
      this.toDateStr(dto.deliveryDate) !== this.toDateStr(existing.deliveryDate)
    )
      return false;
    if (this.toDateStr(dto.validUntil) !== this.toDateStr(existing.validUntil))
      return false;

    if (!dto.items || dto.items.length !== existing.items.length) return false;

    // Sort both by rfqItemId for stable comparison
    const dtoItems = [...dto.items].sort((a, b) =>
      a.rfqItemId.localeCompare(b.rfqItemId),
    );
    const exItems = [...existing.items].sort((a, b) =>
      a.rfqItemId.localeCompare(b.rfqItemId),
    );

    for (let i = 0; i < dtoItems.length; i++) {
      const d = dtoItems[i];
      const e = exItems[i];
      if (d.rfqItemId !== e.rfqItemId) return false;
      if ((d.currency ?? '') !== (e.currency ?? '')) return false;
      if (this.toNum(d.unitPrice) !== this.toNum(e.unitPrice)) return false;
      if (this.toNum(d.discountPercent) !== this.toNum(e.discountPercent))
        return false;
      if ((d.freeQuantity ?? 0) !== (e.freeQuantity ?? 0)) return false;
      if ((d.availableQuantity ?? 0) !== (e.availableQuantity ?? 0))
        return false;
      if (this.toDateStr(d.expiryDate) !== this.toDateStr(e.expiryDate))
        return false;
      if ((d.promoQuantity ?? 0) !== (e.promoQuantity ?? 0)) return false;
      if ((d.manufacturer ?? '') !== (e.manufacturer ?? '')) return false;
      if ((d.leadTimeDays ?? 0) !== (e.leadTimeDays ?? 0)) return false;
      if ((d.moq ?? 0) !== (e.moq ?? 0)) return false;
      if ((d.notes ?? '') !== (e.notes ?? '')) return false;
    }
    return true;
  }

  private async validateToken(token: string) {
    const invitation = await this.prisma.externalSupplierInvitation.findUnique({
      where: { token },
      include: {
        externalSupplier: {
          select: {
            id: true,
            name: true,
            email: true,
            city: true,
            country: true,
            contactPerson: true,
            contactEmail: true,
            contactPhone: true,
          },
        },
        rfq: {
          select: {
            id: true,
            rfqNumber: true,
            title: true,
            description: true,
            status: true,
            deadline: true,
            requiredDeliveryDate: true,
            type: true,
            maxQuotations: true,
            organizationId: true,
            organization: { select: { id: true, name: true } },
            items: {
              select: {
                id: true,
                productName: true,
                quantity: true,
                specifications: true,
                notes: true,
                productImageUrl: true,
              },
            },
          },
        },
      },
    });

    if (!invitation) raise('INVALID_PORTAL_TOKEN');
    if (invitation.status === 'DECLINED' || invitation.status === 'EXPIRED') {
      raise('INVITATION_ALREADY_RESPONDED');
    }
    if (!SUPPLIER_VISIBLE_STATUSES.includes(invitation.rfq.status)) {
      raise('RFQ_NOT_FOUND');
    }
    if (invitation.rfq.deadline && new Date() > invitation.rfq.deadline) {
      raise('QUOTATION_DEADLINE_PASSED');
    }

    // Mark invitation as VIEWED on first access
    if (invitation.status === 'INVITED') {
      await this.prisma.externalSupplierInvitation.update({
        where: { id: invitation.id },
        data: { status: 'VIEWED', viewedAt: new Date() },
      });
    }

    return invitation;
  }

  /**
   * URGENT orders accept full-availability responses only: no partial
   * quantities, no unavailable items, no MOQ. Mirrors the platform-supplier
   * guard in QuotationService.
   */
  private assertUrgentItemRules(
    rfq: { type?: string | null; items: { id: string; quantity: number }[] },
    items: Array<{
      rfqItemId: string;
      availableQuantity?: number | null;
      moq?: number | null;
    }>,
  ): void {
    if (rfq.type !== 'URGENT') return;
    const qtyById = new Map(rfq.items.map((i) => [i.id, i.quantity]));
    for (const item of items) {
      if ((item.moq ?? 0) > 0) raise('QUOTATION_URGENT_MOQ_NOT_ALLOWED');
      if (item.availableQuantity != null) {
        const requested = qtyById.get(item.rfqItemId) ?? 0;
        if (deriveAvailability(item.availableQuantity, requested) !== 'FULL') {
          raise('QUOTATION_URGENT_FULL_AVAILABILITY_REQUIRED');
        }
      }
    }
  }

  /**
   * Enforce the URGENT maxQuotations cap for external suppliers. Suppliers
   * who already responded may still revise their own quotation.
   */
  private async assertUrgentQuotationCapacity(
    rfqId: string,
    rfq: { type?: string | null; maxQuotations?: number | null },
    extSupplierId: string,
  ): Promise<void> {
    if (rfq.type !== 'URGENT' || rfq.maxQuotations == null) return;
    const responding = await this.quotationRepo.countRespondingSuppliersForRfq(
      rfqId,
      { externalSupplierId: extSupplierId },
    );
    if (responding >= rfq.maxQuotations) {
      raise('QUOTATION_LIMIT_REACHED');
    }
  }

  async getPortalData(token: string) {
    const invitation = await this.validateToken(token);

    // Get existing quotation if any
    const quotation = await this.prisma.quotation.findFirst({
      where: {
        rfqId: invitation.rfq.id,
        externalSupplierId: invitation.externalSupplier.id,
        deletedAt: null,
      },
      select: {
        id: true,
        status: true,
        version: true,
        notes: true,
        deliveryDate: true,
        validUntil: true,
        submittedAt: true,
        items: {
          select: {
            id: true,
            rfqItemId: true,
            unitPrice: true,
            currency: true,
            discountPercent: true,
            freeQuantity: true,
            availableQuantity: true,
            expiryDate: true,
            promoQuantity: true,
            manufacturer: true,
            leadTimeDays: true,
          },
        },
      },
      orderBy: { version: 'desc' },
    });

    // Count submitted versions for this supplier+RFQ (for UI display)
    const submittedVersionCount = await this.prisma.quotation.count({
      where: {
        rfqId: invitation.rfq.id,
        externalSupplierId: invitation.externalSupplier.id,
        deletedAt: null,
        status: QuotationStatus.SUBMITTED,
      },
    });

    // Get catalog mappings if they exist
    const catalogMappings = await this.prisma.rfqCatalogMappingItem.findMany({
      where: { externalInvitationId: invitation.id },
      select: {
        id: true,
        rfqItemId: true,
        catalogProductId: true,
        productName: true,
        unitPrice: true,
        currency: true,
        discountPercent: true,
        quantity: true,
        promoQuantity: true,
        freeQuantity: true,
        manufacturer: true,
      },
    });

    return {
      invitation: {
        id: invitation.id,
        status: invitation.status,
        token: invitation.token,
        invitedAt: invitation.invitedAt,
      },
      supplier: invitation.externalSupplier,
      rfq: invitation.rfq,
      quotation: quotation ?? null,
      catalogMappings: catalogMappings.length > 0 ? catalogMappings : null,
      submittedVersionCount,
    };
  }

  /** Quoted lines must reference items of the invitation's own RFQ. */
  private assertItemsBelongToRfq(
    rfq: { items: Array<{ id: string }> },
    items: Array<{ rfqItemId: string }>,
  ): void {
    const valid = new Set(rfq.items.map((i) => i.id));
    if (items.some((i) => !valid.has(i.rfqItemId))) {
      raise('QUOTATION_INVALID_ITEM');
    }
  }

  async saveDraft(token: string, dto: CreateQuotationDto) {
    const invitation = await this.validateToken(token);
    const extSupplierId = invitation.externalSupplier.id;
    const rfqId = invitation.rfq.id;

    // Verify dto.rfqId matches
    if (dto.rfqId !== rfqId) raise('RFQ_NOT_FOUND');

    this.assertItemsBelongToRfq(invitation.rfq, dto.items);
    this.assertUrgentItemRules(invitation.rfq, dto.items);
    await this.assertUrgentQuotationCapacity(
      rfqId,
      invitation.rfq,
      extSupplierId,
    );

    // Refuse to create a new draft if one already exists — caller should PATCH instead
    const existingDraft = await this.prisma.quotation.findFirst({
      where: {
        rfqId,
        externalSupplierId: extSupplierId,
        status: QuotationStatus.DRAFT,
        deletedAt: null,
      },
      select: { id: true },
    });
    if (existingDraft) raise('QUOTATION_DRAFT_EXISTS');

    // If a submitted version exists, block saving if nothing changed vs the last submission
    const lastSubmitted = await this.prisma.quotation.findFirst({
      where: {
        rfqId,
        externalSupplierId: extSupplierId,
        status: QuotationStatus.SUBMITTED,
        deletedAt: null,
      },
      include: { items: true },
      orderBy: { version: 'desc' },
    });
    if (lastSubmitted && this.isDraftUnchanged(lastSubmitted, dto)) {
      raise('QUOTATION_NO_CHANGES');
    }

    // Get latest version
    const latest = await this.prisma.quotation.findFirst({
      where: { rfqId, externalSupplierId: extSupplierId, deletedAt: null },
      select: { version: true },
      orderBy: { version: 'desc' },
    });
    const version = (latest?.version ?? 0) + 1;

    const quotation = await this.prisma.$transaction(async (tx) => {
      const q = await tx.quotation.create({
        data: {
          rfqId,
          externalSupplierId: extSupplierId,
          submittedByToken: token,
          status: QuotationStatus.DRAFT,
          version,
          notes: dto.notes ?? null,
          deliveryDate: dto.deliveryDate ? new Date(dto.deliveryDate) : null,
          validUntil: dto.validUntil ? new Date(dto.validUntil) : null,
          items: {
            create: dto.items.map((i) => ({
              rfqItemId: i.rfqItemId,
              unitPrice: i.unitPrice,
              currency: i.currency ?? null,
              discountPercent: i.discountPercent ?? null,
              freeQuantity: i.freeQuantity ?? null,
              availableQuantity: i.availableQuantity ?? null,
              expiryDate: i.expiryDate ? new Date(i.expiryDate) : null,
              promoQuantity: i.promoQuantity ?? null,
              manufacturer: i.manufacturer ?? null,
              leadTimeDays: i.leadTimeDays ?? null,
              moq: i.moq ?? null,
              notes: i.notes ?? null,
            })),
          },
        },
        include: { items: true },
      });

      // Mark invitation as STARTED
      await tx.externalSupplierInvitation.update({
        where: { id: invitation.id },
        data: { status: 'STARTED', startedAt: new Date() },
      });

      return q;
    });

    this.logger.log(
      `Portal quotation draft saved: rfq=${rfqId} extSupplier=${extSupplierId} v=${version}`,
    );
    return quotation;
  }

  async updateDraft(
    token: string,
    quotationId: string,
    dto: UpdateQuotationDto,
  ) {
    const invitation = await this.validateToken(token);
    const extSupplierId = invitation.externalSupplier.id;

    const existing = await this.prisma.quotation.findFirst({
      where: {
        id: quotationId,
        externalSupplierId: extSupplierId,
        // A token is for one RFQ: it must not reach drafts on another.
        rfqId: invitation.rfq.id,
        deletedAt: null,
      },
      include: { items: true },
    });
    if (!existing) raise('QUOTATION_NOT_FOUND');
    if (existing.status !== QuotationStatus.DRAFT)
      raise('QUOTATION_NOT_EDITABLE');

    // Block no-op updates
    if (this.isDraftUnchanged(existing, dto)) {
      raise('QUOTATION_NO_CHANGES');
    }

    if (dto.items) {
      this.assertItemsBelongToRfq(invitation.rfq, dto.items);
      this.assertUrgentItemRules(invitation.rfq, dto.items);
    }

    const updated = await this.prisma.quotation.update({
      where: { id: quotationId },
      data: {
        notes: dto.notes ?? existing.notes,
        deliveryDate: dto.deliveryDate
          ? new Date(dto.deliveryDate)
          : existing.deliveryDate,
        validUntil: dto.validUntil
          ? new Date(dto.validUntil)
          : existing.validUntil,
        items: dto.items
          ? {
              deleteMany: {},
              create: dto.items.map((i) => ({
                rfqItemId: i.rfqItemId,
                unitPrice: i.unitPrice,
                currency: i.currency ?? null,
                discountPercent: i.discountPercent ?? null,
                freeQuantity: i.freeQuantity ?? null,
                availableQuantity: i.availableQuantity ?? null,
                expiryDate: i.expiryDate ? new Date(i.expiryDate) : null,
                promoQuantity: i.promoQuantity ?? null,
                manufacturer: i.manufacturer ?? null,
                leadTimeDays: i.leadTimeDays ?? null,
                moq: i.moq ?? null,
                notes: i.notes ?? null,
              })),
            }
          : undefined,
      },
      include: { items: true },
    });

    this.logger.log(`Portal quotation draft updated: ${quotationId}`);
    return updated;
  }

  async submit(token: string, quotationId: string) {
    const invitation = await this.validateToken(token);
    const extSupplierId = invitation.externalSupplier.id;

    const existing = await this.prisma.quotation.findFirst({
      where: {
        id: quotationId,
        externalSupplierId: extSupplierId,
        // A token is for one RFQ: it must not reach drafts on another.
        rfqId: invitation.rfq.id,
        deletedAt: null,
      },
      include: { items: true },
    });
    if (!existing) raise('QUOTATION_NOT_FOUND');
    if (existing.status !== QuotationStatus.DRAFT)
      raise('QUOTATION_NOT_EDITABLE');

    this.assertUrgentItemRules(
      invitation.rfq,
      existing.items.map((item) => ({
        rfqItemId: item.rfqItemId,
        availableQuantity: item.availableQuantity,
        moq: item.moq,
      })),
    );
    await this.assertUrgentQuotationCapacity(
      existing.rfqId,
      invitation.rfq,
      extSupplierId,
    );

    // Block submitting a draft that is identical to the previous submitted version
    const lastSubmitted = await this.prisma.quotation.findFirst({
      where: {
        rfqId: existing.rfqId,
        externalSupplierId: extSupplierId,
        status: QuotationStatus.SUBMITTED,
        deletedAt: null,
      },
      include: { items: true },
      orderBy: { version: 'desc' },
    });
    if (lastSubmitted && this.isDraftUnchanged(lastSubmitted, existing)) {
      raise('QUOTATION_NO_CHANGES');
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const q = await tx.quotation.update({
        where: { id: quotationId },
        data: { status: QuotationStatus.SUBMITTED, submittedAt: new Date() },
        include: { items: true },
      });

      await tx.externalSupplierInvitation.update({
        where: { id: invitation.id },
        data: { status: 'SUBMITTED', submittedAt: new Date() },
      });

      return q;
    });

    this.logger.log(`Portal quotation submitted: ${quotationId}`);
    return result;
  }

  async revise(token: string, quotationId: string) {
    const invitation = await this.validateToken(token);
    const extSupplierId = invitation.externalSupplier.id;
    const rfqId = invitation.rfq.id;

    // Find the submitted quotation to revise
    const existing = await this.prisma.quotation.findFirst({
      where: {
        id: quotationId,
        externalSupplierId: extSupplierId,
        // A token is for one RFQ: it must not reach drafts on another.
        rfqId: invitation.rfq.id,
        deletedAt: null,
      },
      include: { items: true },
    });
    if (!existing) raise('QUOTATION_NOT_FOUND');
    if (existing.status !== QuotationStatus.SUBMITTED) {
      raise('QUOTATION_NOT_REVISABLE');
    }

    // Spam protection: count total submitted versions for this supplier+RFQ
    const submittedCount = await this.prisma.quotation.count({
      where: {
        rfqId,
        externalSupplierId: extSupplierId,
        deletedAt: null,
        status: QuotationStatus.SUBMITTED,
      },
    });
    if (submittedCount >= MAX_SUBMITTED_VERSIONS) {
      this.logger.warn(
        `Revision blocked: supplier ${extSupplierId} reached max versions (${MAX_SUBMITTED_VERSIONS}) for RFQ ${rfqId}`,
      );
      raise('QUOTATION_REVISION_LIMIT_REACHED');
    }

    await this.assertUrgentQuotationCapacity(
      rfqId,
      invitation.rfq,
      extSupplierId,
    );

    // Get next version number
    const latest = await this.prisma.quotation.findFirst({
      where: { rfqId, externalSupplierId: extSupplierId, deletedAt: null },
      select: { version: true },
      orderBy: { version: 'desc' },
    });
    const newVersion = (latest?.version ?? 0) + 1;

    // Create new draft from the existing submitted quotation's data
    const created = await this.prisma.$transaction(async (tx) => {
      // Mark the current version as superseded so list queries only show the new one.
      await tx.quotation.update({
        where: { id: existing.id },
        data: { isLatestVersion: false },
      });

      const q = await tx.quotation.create({
        data: {
          rfqId,
          externalSupplierId: extSupplierId,
          submittedByToken: token,
          status: QuotationStatus.DRAFT,
          version: newVersion,
          notes: existing.notes,
          deliveryDate: existing.deliveryDate,
          validUntil: existing.validUntil,
          items: {
            create: existing.items.map((item) => ({
              rfqItemId: item.rfqItemId,
              unitPrice: item.unitPrice,
              currency: item.currency,
              discountPercent: item.discountPercent,
              freeQuantity: item.freeQuantity,
              availableQuantity: item.availableQuantity,
              expiryDate: item.expiryDate,
              promoQuantity: item.promoQuantity,
              manufacturer: item.manufacturer,
              leadTimeDays: item.leadTimeDays,
              moq: item.moq,
              notes: item.notes,
            })),
          },
        },
        include: { items: true },
      });

      // Mark invitation as STARTED again since they're working on a revision
      await tx.externalSupplierInvitation.update({
        where: { id: invitation.id },
        data: { status: 'STARTED', startedAt: new Date() },
      });

      return q;
    });

    this.logger.log(
      `Portal quotation revised: rfq=${rfqId} extSupplier=${extSupplierId} v${existing.version} → v${newVersion}`,
    );
    return created;
  }

  async getMyQuotation(token: string) {
    const invitation = await this.validateToken(token);

    const quotation = await this.prisma.quotation.findFirst({
      where: {
        rfqId: invitation.rfq.id,
        externalSupplierId: invitation.externalSupplier.id,
        deletedAt: null,
      },
      include: {
        items: true,
      },
      orderBy: { version: 'desc' },
    });

    return quotation ?? null;
  }

  async decline(token: string, reason?: string) {
    // Use a lightweight token lookup (bypass status guards — supplier may be VIEWED/STARTED)
    const invitation = await this.prisma.externalSupplierInvitation.findUnique({
      where: { token },
      select: { id: true, status: true },
    });

    if (!invitation) raise('INVALID_PORTAL_TOKEN');
    if (invitation.status === 'DECLINED' || invitation.status === 'EXPIRED') {
      raise('INVITATION_ALREADY_RESPONDED');
    }

    await this.prisma.externalSupplierInvitation.update({
      where: { id: invitation.id },
      data: {
        status: 'DECLINED',
        declinedAt: new Date(),
        ...(reason ? ({ notes: reason } as Record<string, unknown>) : {}),
      },
    });

    this.logger.log(`Portal invitation declined: ${invitation.id}`);
    return { declined: true };
  }
}
