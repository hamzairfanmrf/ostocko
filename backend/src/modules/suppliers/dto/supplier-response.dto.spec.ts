import { SupplierResponseDto } from './supplier-response.dto';
import { plainToInstance } from 'class-transformer';

describe('SupplierResponseDto', () => {
  it('transforms plain object', () => {
    const raw = {
      id: 's1',
      name: 'Supplier',
      email: 'a@b.com',
      phone: null,
      address: null,
      city: 'NY',
      country: 'US',
      type: 'PLATFORM',
      taxId: null,
      contactPerson: null,
      contactEmail: null,
      contactPhone: null,
      createdAt: new Date(),
    };
    const dto = plainToInstance(SupplierResponseDto, raw);
    expect(dto).toBeInstanceOf(SupplierResponseDto);
    expect(dto.name).toBe('Supplier');
  });
});
