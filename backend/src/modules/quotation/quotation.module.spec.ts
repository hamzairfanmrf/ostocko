import { Test, TestingModule } from '@nestjs/testing';
import {
  QuotationController,
  QuotationRfqController,
  QuotationReviewController,
} from './quotation.controller';
import { QuotationService } from './quotation.service';

describe('QuotationModule', () => {
  let module: TestingModule;

  beforeEach(async () => {
    module = await Test.createTestingModule({
      controllers: [
        QuotationController,
        QuotationRfqController,
        QuotationReviewController,
      ],
      providers: [{ provide: QuotationService, useValue: {} }],
    }).compile();
  });

  it('compiles', () => {
    expect(module.get(QuotationController)).toBeDefined();
    expect(module.get(QuotationRfqController)).toBeDefined();
    expect(module.get(QuotationReviewController)).toBeDefined();
  });
});
