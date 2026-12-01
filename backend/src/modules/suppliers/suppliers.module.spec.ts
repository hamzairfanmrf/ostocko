import { Test } from '@nestjs/testing';
import { MockRepositoriesModule } from '@/test/mock-repositories.module';
import { SuppliersModule } from './suppliers.module';
import { SuppliersService } from './suppliers.service';

describe('SuppliersModule', () => {
  it('compiles', async () => {
    const mod = await Test.createTestingModule({
      imports: [MockRepositoriesModule, SuppliersModule],
    }).compile();
    expect(mod.get(SuppliersService)).toBeDefined();
  });
});
