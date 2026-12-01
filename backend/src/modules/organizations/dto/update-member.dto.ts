import { IsBoolean, IsOptional, IsString, Matches } from 'class-validator';

export class UpdateMemberDto {
  @IsOptional()
  @IsString()
  @Matches(/^c[a-z0-9]{24}$/, { message: 'roleId must be a valid CUID' })
  roleId?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
