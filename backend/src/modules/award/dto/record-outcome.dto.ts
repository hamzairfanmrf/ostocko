import {
  IsBoolean,
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export class RecordOutcomeDto {
  @IsInt()
  @Min(0)
  deliveredQuantity: number;

  @IsOptional()
  @IsDateString()
  actualDeliveryDate?: string;

  @IsOptional()
  @IsDateString()
  expectedDeliveryDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  outcomeNotes?: string;

  @IsOptional()
  @IsBoolean()
  close?: boolean;
}
