import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  Matches,
} from 'class-validator';

export class CreateAdminUserDto {
  @ApiProperty()
  @IsEmail()
  email: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  firstName: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  lastName: string;

  @ApiProperty({ minLength: 8 })
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(/^c[a-z0-9]{24}$/, { message: 'roleId must be a valid CUID' })
  roleId?: string;

  @ApiPropertyOptional({
    description: 'Assign to org (omit for platform user)',
  })
  @IsOptional()
  @IsString()
  @Matches(/^c[a-z0-9]{24}$/, {
    message: 'organizationId must be a valid CUID',
  })
  organizationId?: string;

  @ApiPropertyOptional({
    description:
      'If true, mark email as verified immediately and skip verification email',
  })
  @IsOptional()
  @IsBoolean()
  emailVerified?: boolean;
}
