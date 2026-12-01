import { validate } from 'class-validator';
import {
  ListSuppliersQueryDto,
  SupplierType,
} from './list-suppliers-query.dto';

describe('ListSuppliersQueryDto', () => {
  it('accepts empty query', async () => {
    const dto = new ListSuppliersQueryDto();
    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
  });

  it('accepts valid type enum', async () => {
    const dto = new ListSuppliersQueryDto();
    (dto as any).type = SupplierType.PLATFORM;
    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
  });

  it('rejects invalid type', async () => {
    const dto = new ListSuppliersQueryDto();
    (dto as any).type = 'INVALID';
    const errors = await validate(dto);
    expect(errors.length).toBeGreaterThan(0);
  });
});
