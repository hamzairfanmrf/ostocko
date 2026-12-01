import { Injectable } from '@nestjs/common';
import { PurchaseOrderRepository } from '@/repositories';
import { requireOrgId, assertPharmacy } from '@/common/helpers/org.helpers';
import { raise } from '@/common/errors/app-errors';
import { buildPaginationParams } from '@/common/helpers/pagination.helpers';
import { toPaginatedResult } from '@/common/types/paginated-response.type';
import type { AuthenticatedUser } from '@/common/types/authenticated-user.type';
import type { ListPurchaseOrderQueryDto } from './dto/list-purchase-order-query.dto';

const ALLOWED_SORT = new Set(['createdAt', 'updatedAt', 'poNumber', 'status']);

@Injectable()
export class PurchaseOrderService {
  constructor(private readonly poRepo: PurchaseOrderRepository) {}

  /** Paginated list of POs for the logged-in pharmacy org (across all RFQs). */
  async listAll(user: AuthenticatedUser, query: ListPurchaseOrderQueryDto) {
    assertPharmacy(user);
    const orgId = requireOrgId(user);

    const { skip, take, orderBy, page, limit } = buildPaginationParams(
      query,
      ALLOWED_SORT,
    );

    const [rows, total] = await this.poRepo.findOrgPage(
      orgId,
      {
        status: query.status,
        search: query.search,
        dateFrom: query.dateFrom,
        dateTo: query.dateTo,
        dateField: query.dateField,
      },
      { orderBy, skip, take },
    );

    return toPaginatedResult(rows, total, page, limit);
  }

  /** List all POs for a specific RFQ (scoped to the pharmacy's org). */
  async listForRfq(user: AuthenticatedUser, rfqId: string) {
    assertPharmacy(user);
    const orgId = requireOrgId(user);
    return this.poRepo.listForRfq(orgId, rfqId);
  }

  /** Get a single PO by ID (scoped to the pharmacy's org). */
  async findById(user: AuthenticatedUser, id: string) {
    assertPharmacy(user);
    const orgId = requireOrgId(user);
    const po = await this.poRepo.findById(orgId, id);
    if (!po) raise('NOT_FOUND' as never);
    return po;
  }
}
