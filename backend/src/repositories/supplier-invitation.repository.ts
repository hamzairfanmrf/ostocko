import { Injectable } from '@nestjs/common';
import { SupplierInvitationStatus } from '@db';
import { PrismaService } from '@/prisma/prisma.service';
import type { Tx } from './types';

const INVITATION_WITH_SUPPLIER_INCLUDE = {
  supplierOrg: { select: { id: true, name: true, email: true, type: true } },
} as const;

@Injectable()
export class SupplierInvitationRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Create one INVITED row per supplier org for an RFQ. */
  async createForRfq(
    rfqId: string,
    supplierOrgIds: string[],
    tx?: Tx,
  ): Promise<void> {
    const client = tx ?? this.prisma;
    await client.supplierInvitation.createMany({
      data: supplierOrgIds.map((supplierOrgId) => ({ rfqId, supplierOrgId })),
      skipDuplicates: true,
    });
  }

  /** All invitations for an RFQ, with supplier projection (pharmacy view). */
  async findForRfq(rfqId: string) {
    return this.prisma.supplierInvitation.findMany({
      where: { rfqId },
      include: INVITATION_WITH_SUPPLIER_INCLUDE,
      orderBy: { invitedAt: 'asc' },
    });
  }

  /** A single supplier's invitation to a given RFQ, or null. */
  async findForRfqAndSupplier(rfqId: string, supplierOrgId: string) {
    return (
      (await this.prisma.supplierInvitation.findUnique({
        where: { rfqId_supplierOrgId: { rfqId, supplierOrgId } },
      })) ?? null
    );
  }

  /**
   * Mark VIEWED the first time a supplier opens an RFQ. Idempotent: only
   * transitions from INVITED so later states (STARTED/SUBMITTED) are preserved.
   */
  async markViewed(id: string, tx?: Tx): Promise<void> {
    const client = tx ?? this.prisma;
    await client.supplierInvitation.updateMany({
      where: { id, status: SupplierInvitationStatus.INVITED },
      data: { status: SupplierInvitationStatus.VIEWED, viewedAt: new Date() },
    });
  }

  /** Mark an invitation SUBMITTED once the supplier files a quotation. */
  async markSubmitted(id: string, tx?: Tx): Promise<void> {
    const client = tx ?? this.prisma;
    await client.supplierInvitation.updateMany({
      where: { id, status: { not: SupplierInvitationStatus.DECLINED } },
      data: {
        status: SupplierInvitationStatus.SUBMITTED,
        submittedAt: new Date(),
      },
    });
  }

  /** Mark an invitation DECLINED. */
  async markDeclined(id: string, tx?: Tx) {
    const client = tx ?? this.prisma;
    return client.supplierInvitation.update({
      where: { id },
      data: {
        status: SupplierInvitationStatus.DECLINED,
        declinedAt: new Date(),
      },
    });
  }
}
