import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsEnum } from 'class-validator';
import { OrganizationType } from '@db';

export const INVITABLE_ORG_TYPES = [
  OrganizationType.PHARMACY,
  OrganizationType.SUPPLIER,
] as const;

export class InviteOrganizationDto {
  @ApiProperty()
  @IsEmail()
  email: string;

  @ApiProperty({ enum: INVITABLE_ORG_TYPES })
  @IsEnum(INVITABLE_ORG_TYPES)
  organizationType: (typeof INVITABLE_ORG_TYPES)[number];
}
