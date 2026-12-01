import { Test, TestingModule } from '@nestjs/testing';
import { ExternalSuppliersController } from './external-suppliers.controller';
import { ExternalSuppliersService } from './external-suppliers.service';
import { ExternalSuppliersModule } from './external-suppliers.module';

describe('ExternalSuppliersModule', () => {
  let module: TestingModule;

  beforeEach(async () => {
    module = await Test.createTestingModule({
      imports: [ExternalSuppliersModule],
    })
      .overrideProvider(ExternalSuppliersService)
      .useValue({})
      .compile();
  });

  it('compiles', () => {
    expect(module.get(ExternalSuppliersController)).toBeDefined();
    // Service is overridden to avoid PrismaService dependency in module test
    expect(module.get(ExternalSuppliersService)).toBeDefined();
  });
});
