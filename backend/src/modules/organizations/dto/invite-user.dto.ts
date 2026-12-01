import { IsEmail } from 'class-validator';
import { IsCuid } from '@/common/decorators/is-cuid.decorator';

export class InviteUserDto {
  @IsEmail()
  email: string;

  @IsCuid()
  roleId: string;
}
