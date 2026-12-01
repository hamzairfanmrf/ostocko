import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { User } from '@db';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { RequirePermission } from '@/common/decorators/permission.decorator';
import { ParseCuidPipe } from '@/common/pipes/parse-cuid.pipe';
import { PaginationQueryDto } from '@/common/dto/pagination.dto';
import { requireOrgId } from '@/common/helpers/org.helpers';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { ResetUserPasswordDto } from './dto/reset-user-password.dto';
import { UsersService } from './users.service';

@ApiTags('users')
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @RequirePermission('users.read')
  @ApiOperation({ summary: 'List users' })
  findAll(@CurrentUser() user: User, @Query() query: PaginationQueryDto) {
    return this.usersService.findAll(requireOrgId(user), query);
  }

  @Get(':id')
  @RequirePermission('users.read')
  @ApiOperation({ summary: 'Get user' })
  findOne(@CurrentUser() user: User, @Param('id', ParseCuidPipe) id: string) {
    return this.usersService.findOne(requireOrgId(user), id);
  }

  @Post()
  @RequirePermission('users.create')
  @ApiOperation({ summary: 'Create user' })
  create(@CurrentUser() user: User, @Body() dto: CreateUserDto) {
    return this.usersService.create(requireOrgId(user), dto);
  }

  @Patch(':id')
  @RequirePermission('users.update')
  @ApiOperation({ summary: 'Update user' })
  update(
    @CurrentUser() user: User,
    @Param('id', ParseCuidPipe) id: string,
    @Body() dto: UpdateUserDto,
  ) {
    return this.usersService.update(requireOrgId(user), id, dto);
  }

  @Delete(':id')
  @RequirePermission('users.delete')
  @ApiOperation({ summary: 'Delete user' })
  remove(@CurrentUser() user: User, @Param('id', ParseCuidPipe) id: string) {
    return this.usersService.remove(requireOrgId(user), id);
  }

  @Post(':id/reset-password')
  @RequirePermission('users.update')
  @ApiOperation({ summary: 'Reset password' })
  resetPassword(
    @CurrentUser() user: User,
    @Param('id', ParseCuidPipe) id: string,
    @Body() dto: ResetUserPasswordDto,
  ) {
    return this.usersService.resetPassword(
      requireOrgId(user),
      id,
      dto.newPassword,
    );
  }
}
