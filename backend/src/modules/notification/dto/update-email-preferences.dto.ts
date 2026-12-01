import { Type } from 'class-transformer';
import { IsArray, IsBoolean, IsEnum, ValidateNested } from 'class-validator';
import { NotificationType } from '@db';

/** One preference toggle: whether the user wants emails for a notification type. */
export class EmailPreferenceItemDto {
  @IsEnum(NotificationType)
  type: NotificationType;

  @IsBoolean()
  enabled: boolean;
}

/** Batch update of a user's email preferences. */
export class UpdateEmailPreferencesDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => EmailPreferenceItemDto)
  preferences: EmailPreferenceItemDto[];
}
