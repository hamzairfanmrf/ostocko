import { Injectable } from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { requireOrgId } from '@/common/helpers/org.helpers';
import { raise } from '@/common/errors/app-errors';
import type { AuthenticatedUser } from '@/common/types/authenticated-user.type';
import type { CreateExternalSupplierDto } from './dto/create-external-supplier.dto';
import type { UpdateExternalSupplierDto } from './dto/update-external-supplier.dto';

@Injectable()
export class ExternalSuppliersService {
  constructor(private readonly prisma: PrismaService) {}

  async create(user: AuthenticatedUser, dto: CreateExternalSupplierDto) {
    const pharmacyId = requireOrgId(user);

    const existing = await this.findDuplicate(pharmacyId, dto.name, dto.email);
    if (existing) {
      raise('EXTERNAL_SUPPLIER_ALREADY_EXISTS');
    }

    const supplier = await this.prisma.externalSupplier.create({
      data: {
        name: dto.name,
        email: dto.email ?? null,
        phone: dto.phone ?? null,
        address: dto.address ?? null,
        city: dto.city ?? null,
        municipality: dto.municipality ?? null,
        state: dto.state ?? null,
        country: dto.country ?? null,
        pinCode: dto.pinCode ?? null,
        taxId: dto.taxId ?? null,
        website: dto.website ?? null,
        contactPerson: dto.contactPerson ?? null,
        contactEmail: dto.contactEmail ?? null,
        contactPhone: dto.contactPhone ?? null,
        pharmacyId,
      },
    });

    return {
      id: supplier.id,
      name: supplier.name,
      email: supplier.email,
      phone: supplier.phone,
      city: supplier.city,
      country: supplier.country,
      pinCode: supplier.pinCode,
      taxId: supplier.taxId,
      type: 'EXTERNAL' as const,
      createdAt: supplier.createdAt,
    };
  }

  async update(
    user: AuthenticatedUser,
    id: string,
    dto: UpdateExternalSupplierDto,
  ) {
    const pharmacyId = requireOrgId(user);

    const supplier = await this.prisma.externalSupplier.findFirst({
      where: { id, pharmacyId, deletedAt: null },
    });
    if (!supplier) {
      raise('EXTERNAL_SUPPLIER_NOT_FOUND');
    }

    const updated = await this.prisma.externalSupplier.update({
      where: { id },
      data: {
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.email !== undefined && { email: dto.email ?? null }),
        ...(dto.phone !== undefined && { phone: dto.phone ?? null }),
        ...(dto.address !== undefined && { address: dto.address ?? null }),
        ...(dto.city !== undefined && { city: dto.city ?? null }),
        ...(dto.municipality !== undefined && {
          municipality: dto.municipality ?? null,
        }),
        ...(dto.state !== undefined && { state: dto.state ?? null }),
        ...(dto.country !== undefined && { country: dto.country ?? null }),
        ...(dto.pinCode !== undefined && { pinCode: dto.pinCode ?? null }),
        ...(dto.taxId !== undefined && { taxId: dto.taxId ?? null }),
        ...(dto.website !== undefined && { website: dto.website ?? null }),
        ...(dto.contactPerson !== undefined && {
          contactPerson: dto.contactPerson ?? null,
        }),
        ...(dto.contactEmail !== undefined && {
          contactEmail: dto.contactEmail ?? null,
        }),
        ...(dto.contactPhone !== undefined && {
          contactPhone: dto.contactPhone ?? null,
        }),
      },
    });

    return {
      id: updated.id,
      name: updated.name,
      email: updated.email,
      phone: updated.phone,
      city: updated.city,
      country: updated.country,
      pinCode: updated.pinCode,
      taxId: updated.taxId,
      type: 'EXTERNAL' as const,
      createdAt: updated.createdAt,
    };
  }

  async remove(user: AuthenticatedUser, id: string) {
    const pharmacyId = requireOrgId(user);

    const supplier = await this.prisma.externalSupplier.findFirst({
      where: { id, pharmacyId, deletedAt: null },
    });
    if (!supplier) {
      raise('EXTERNAL_SUPPLIER_NOT_FOUND');
    }

    await this.prisma.externalSupplier.update({
      where: { id },
      data: { deletedAt: new Date(), deletedBy: user.id },
    });

    return { message: 'External supplier deleted successfully' };
  }

  private async findDuplicate(
    pharmacyId: string,
    name: string,
    email?: string,
  ): Promise<{ id: string } | null> {
    if (email) {
      return this.prisma.externalSupplier.findFirst({
        where: { pharmacyId, name, email, deletedAt: null },
        select: { id: true },
      });
    }
    return this.prisma.externalSupplier.findFirst({
      where: { pharmacyId, name, email: null, deletedAt: null },
      select: { id: true },
    });
  }
}
