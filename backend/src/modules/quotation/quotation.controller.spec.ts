import { Test, TestingModule } from '@nestjs/testing';
import {
  QuotationController,
  QuotationRfqController,
  QuotationReviewController,
} from './quotation.controller';
import { QuotationService } from './quotation.service';

const supplierUser = {
  id: 'u1',
  organizationId: 'org1',
  organization: { type: 'SUPPLIER' },
};
const pharmacyUser = {
  id: 'u2',
  organizationId: 'org2',
  organization: { type: 'PHARMACY' },
};

describe('QuotationController', () => {
  let controller: QuotationController;
  let service: Record<string, jest.Mock>;

  beforeEach(async () => {
    service = {
      saveDraft: jest.fn(),
      updateDraft: jest.fn(),
      send: jest.fn(),
      revise: jest.fn(),
      cancel: jest.fn(),
      listOwn: jest.fn(),
      getById: jest.fn(),
      getQuotationHistory: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [QuotationController],
      providers: [{ provide: QuotationService, useValue: service }],
    }).compile();

    controller = module.get(QuotationController);
  });

  it('saveDraft', async () => {
    const dto = {
      rfqId: 'rfq1',
      items: [{ rfqItemId: 'ri1', unitPrice: 10 }],
    };
    service.saveDraft.mockResolvedValue({ id: 'q1' });
    expect(await controller.saveDraft(supplierUser as any, dto as any)).toEqual(
      { id: 'q1' },
    );
    expect(service.saveDraft).toHaveBeenCalledWith(supplierUser, dto);
  });

  it('updateDraft', async () => {
    service.updateDraft.mockResolvedValue({ id: 'q1' });
    expect(
      await controller.updateDraft(supplierUser as any, 'q1', {} as any),
    ).toEqual({ id: 'q1' });
    expect(service.updateDraft).toHaveBeenCalledWith(supplierUser, 'q1', {});
  });

  it('send', async () => {
    service.send.mockResolvedValue({ id: 'q1' });
    expect(await controller.send(supplierUser as any, 'q1')).toEqual({
      id: 'q1',
    });
  });

  it('revise', async () => {
    service.revise.mockResolvedValue({ id: 'q2' });
    expect(await controller.revise(supplierUser as any, 'q1')).toEqual({
      id: 'q2',
    });
  });

  it('cancel', async () => {
    service.cancel.mockResolvedValue({ id: 'q1' });
    expect(await controller.cancel(supplierUser as any, 'q1')).toEqual({
      id: 'q1',
    });
  });

  it('list', async () => {
    service.listOwn.mockResolvedValue({ data: [], total: 0 });
    expect(await controller.list(pharmacyUser as any, {} as any)).toEqual({
      data: [],
      total: 0,
    });
  });

  it('getById', async () => {
    service.getById.mockResolvedValue({ id: 'q1' });
    expect(await controller.getById(pharmacyUser as any, 'q1')).toEqual({
      id: 'q1',
    });
  });

  it('getHistory', async () => {
    service.getQuotationHistory.mockResolvedValue({ versions: [] });
    expect(await controller.getHistory(pharmacyUser as any, 'q1')).toEqual({
      versions: [],
    });
  });
});

describe('QuotationRfqController', () => {
  let controller: QuotationRfqController;
  let service: Record<string, jest.Mock>;

  beforeEach(async () => {
    service = { listForRfq: jest.fn(), listHistoryForRfq: jest.fn() };
    const module: TestingModule = await Test.createTestingModule({
      controllers: [QuotationRfqController],
      providers: [{ provide: QuotationService, useValue: service }],
    }).compile();
    controller = module.get(QuotationRfqController);
  });

  it('listForRfq', async () => {
    service.listForRfq.mockResolvedValue({
      data: [],
      total: 0,
      page: 1,
      limit: 20,
      totalPages: 0,
    });
    expect(
      await controller.listForRfq(pharmacyUser as any, 'rfq1', {
        page: 1,
        limit: 20,
        sortBy: 'createdAt',
        order: 'desc',
      }),
    ).toEqual({ data: [], total: 0, page: 1, limit: 20, totalPages: 0 });
  });

  it('listHistory', async () => {
    service.listHistoryForRfq.mockResolvedValue([]);
    expect(await controller.listHistory(pharmacyUser as any, 'rfq1')).toEqual(
      [],
    );
  });
});

describe('QuotationReviewController', () => {
  let controller: QuotationReviewController;
  let service: Record<string, jest.Mock>;

  beforeEach(async () => {
    service = { startReview: jest.fn(), approve: jest.fn(), reject: jest.fn() };
    const module: TestingModule = await Test.createTestingModule({
      controllers: [QuotationReviewController],
      providers: [{ provide: QuotationService, useValue: service }],
    }).compile();
    controller = module.get(QuotationReviewController);
  });

  it('startReview', async () => {
    service.startReview.mockResolvedValue({ id: 'q1' });
    expect(await controller.startReview(pharmacyUser as any, 'q1')).toEqual({
      id: 'q1',
    });
  });

  it('approve', async () => {
    service.approve.mockResolvedValue({ id: 'q1' });
    expect(await controller.approve(pharmacyUser as any, 'q1')).toEqual({
      id: 'q1',
    });
  });

  it('reject', async () => {
    service.reject.mockResolvedValue({ id: 'q1' });
    expect(await controller.reject(pharmacyUser as any, 'q1')).toEqual({
      id: 'q1',
    });
  });
});
