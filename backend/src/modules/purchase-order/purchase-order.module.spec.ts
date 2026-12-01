import { Test } from '@nestjs/testing';
import { MockRepositoriesModule } from '@/test/mock-repositories.module';
import { PurchaseOrderRepository } from '@/repositories';
import { PurchaseOrderModule } from './purchase-order.module';
import { PurchaseOrderService } from './purchase-order.service';

describe('PurchaseOrderModule', () => {
  it('compiles', async () => {
    const mod = await Test.createTestingModule({
      imports: [MockRepositoriesModule, PurchaseOrderModule],
      providers: [{ provide: PurchaseOrderRepository, useValue: {} }],
    }).compile();
    expect(mod.get(PurchaseOrderService)).toBeDefined();
  });
});
