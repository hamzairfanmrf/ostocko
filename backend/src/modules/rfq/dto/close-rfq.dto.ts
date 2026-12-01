import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';

export class CloseRfqDto {
  @IsOptional()
  @IsBoolean()
  force?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  outcomeNotes?: string;
}
