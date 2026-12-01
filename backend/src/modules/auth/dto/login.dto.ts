import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsNotEmpty,
  IsString,
  IsOptional,
  IsIn,
  MaxLength,
} from 'class-validator';

export class LoginDto {
  @ApiProperty()
  @IsEmail()
  email: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  password: string;

  @ApiPropertyOptional({ enum: ['PLATFORM', 'ORGANIZATION'] })
  @IsOptional()
  @IsIn(['PLATFORM', 'ORGANIZATION'])
  userType?: 'PLATFORM' | 'ORGANIZATION';

  @ApiPropertyOptional({
    description:
      'Two-step login: 6-digit authenticator code, or a recovery code',
  })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  totpCode?: string;
}
