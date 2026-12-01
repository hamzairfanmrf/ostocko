import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsNotEmpty,
  IsString,
  IsOptional,
  IsIn,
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
}
