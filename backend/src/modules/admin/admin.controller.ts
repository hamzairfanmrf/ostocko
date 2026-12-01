import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '@/common/decorators/roles.decorator';
import { RequirePermission } from '@/common/decorators/permission.decorator';
import { Public } from '@/common/decorators/public.decorator';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { ParseCuidPipe } from '@/common/pipes/parse-cuid.pipe';
import { PaginationQueryDto } from '@/common/dto/pagination.dto';
import type { AuthenticatedUser } from '@/common/types/authenticated-user.type';
import { AdminService } from './admin.service';
import { AiGatewayService } from './ai-gateway.service';
import { CreateOrgDto } from './dto/create-org.dto';
import { UpdateOrgDto } from './dto/update-org.dto';
import { CreateAdminUserDto } from './dto/create-admin-user.dto';
import { UpdateAdminUserDto } from './dto/update-admin-user.dto';
import { UpdateSettingsDto } from './dto/update-settings.dto';
import { ListAdminRfqQueryDto } from './dto/list-admin-rfq-query.dto';
import { UpdateClassificationDto } from './dto/update-classification.dto';
import { ResetUserPasswordDto } from '../users/dto/reset-user-password.dto';

@ApiTags('admin')
@Controller('admin')
@Roles('platform_admin', 'platform_owner')
export class AdminController {
  constructor(
    private readonly adminService: AdminService,
    private readonly aiGateway: AiGatewayService,
  ) {}

  // ── Organizations ──────────────────────────────────────────────────

  @Get('dashboard')
  @RequirePermission('organizations.read')
  @ApiOperation({ summary: 'Get platform dashboard stats' })
  getPlatformStats() {
    return this.adminService.getPlatformStats();
  }

  @Get('organizations')
  @RequirePermission('organizations.read')
  @ApiOperation({ summary: 'List organizations' })
  listOrganizations(
    @Query() query: PaginationQueryDto,
    @Query('type') type?: string,
    @Query('status') status?: string,
  ) {
    return this.adminService.listOrganizations({ ...query, type, status });
  }

  @Get('organizations/:id')
  @RequirePermission('organizations.read')
  @ApiOperation({ summary: 'Get organization' })
  getOrganization(@Param('id', ParseCuidPipe) id: string) {
    return this.adminService.getOrganization(id);
  }

  @Post('organizations')
  @RequirePermission('organizations.create')
  @ApiOperation({ summary: 'Create organization' })
  createOrganization(@Body() dto: CreateOrgDto) {
    return this.adminService.createOrganization(dto);
  }

  @Patch('organizations/:id')
  @RequirePermission('organizations.update')
  @ApiOperation({ summary: 'Update organization' })
  updateOrganization(
    @Param('id', ParseCuidPipe) id: string,
    @Body() dto: UpdateOrgDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.adminService.updateOrganization(id, dto, user);
  }

  // ── Users ──────────────────────────────────────────────────────────

  @Get('users')
  @RequirePermission('users.read')
  @ApiOperation({ summary: 'List users' })
  listUsers(
    @Query() query: PaginationQueryDto,
    @Query('userType') userType?: string,
    @Query('isActive') isActive?: string,
  ) {
    return this.adminService.listUsers({ ...query, userType, isActive });
  }

  @Get('users/:id')
  @RequirePermission('users.read')
  @ApiOperation({ summary: 'Get user' })
  getUser(@Param('id', ParseCuidPipe) id: string) {
    return this.adminService.getUser(id);
  }

  @Post('users')
  @RequirePermission('users.create')
  @ApiOperation({ summary: 'Create user' })
  createUser(@Body() dto: CreateAdminUserDto) {
    return this.adminService.createUser(dto);
  }

  @Patch('users/:id')
  @RequirePermission('users.update')
  @ApiOperation({ summary: 'Update user' })
  updateUser(
    @Param('id', ParseCuidPipe) id: string,
    @Body() dto: UpdateAdminUserDto,
  ) {
    return this.adminService.updateUser(id, dto);
  }

  @Post('users/:id/reset-password')
  @RequirePermission('users.update')
  @ApiOperation({ summary: 'Reset user password' })
  resetUserPassword(
    @Param('id', ParseCuidPipe) id: string,
    @Body() dto: ResetUserPasswordDto,
  ) {
    return this.adminService.resetUserPassword(id, dto.newPassword);
  }

  @Post('users/:id/reset-two-factor')
  @Roles('platform_owner')
  @RequirePermission('users.update')
  @ApiOperation({
    summary:
      "Reset a user's two-step login (lost phone). They set it up again on next sign-in.",
  })
  resetUserTwoFactor(@Param('id', ParseCuidPipe) id: string) {
    return this.adminService.resetUserTwoFactor(id);
  }

  // ── RFQs ───────────────────────────────────────────────────────────

  @Get('rfqs')
  @RequirePermission('rfq.read')
  @ApiOperation({ summary: 'List all RFQs (platform view)' })
  listRfqs(@Query() query: ListAdminRfqQueryDto) {
    return this.adminService.listRfqs(query);
  }

  @Get('rfqs/:id')
  @RequirePermission('rfq.read')
  @ApiOperation({ summary: 'Get RFQ (platform view)' })
  getRfq(@Param('id', ParseCuidPipe) id: string) {
    return this.adminService.getRfq(id);
  }

  // ── Roles & Settings ───────────────────────────────────────────────

  @Get('roles')
  @RequirePermission('roles.read')
  @ApiOperation({ summary: 'List roles' })
  listRoles() {
    return this.adminService.listRoles();
  }

  @Get('settings')
  @RequirePermission('settings.read')
  @ApiOperation({ summary: 'Get settings' })
  getSettings() {
    return this.adminService.getSettings();
  }

  @Public()
  @Get('settings/branding')
  @Header('Cache-Control', 'public, max-age=60, stale-while-revalidate=300')
  @ApiOperation({ summary: 'Get public branding settings (no auth)' })
  getPublicBranding() {
    return this.adminService.getPublicBranding();
  }

  @Post('settings')
  @RequirePermission('settings.update')
  @ApiOperation({ summary: 'Update settings' })
  updateSettings(@Body() dto: UpdateSettingsDto) {
    return this.adminService.updateSettings(dto);
  }

  // ── Subscriptions ──────────────────────────────────────────────────

  @Get('subscriptions')
  @RequirePermission('subscriptions.read')
  @ApiOperation({ summary: 'List all subscriptions' })
  listSubscriptions(
    @Query() query: PaginationQueryDto,
    @Query('status') status?: string,
    @Query('organizationType') organizationType?: string,
  ) {
    return this.adminService.listSubscriptions({
      ...query,
      status,
      organizationType,
    });
  }

  @Get('subscriptions/:id')
  @RequirePermission('subscriptions.read')
  @ApiOperation({ summary: 'Get subscription details' })
  getSubscription(@Param('id', ParseCuidPipe) id: string) {
    return this.adminService.getSubscription(id);
  }

  // ── Classification Instructions (managed via AI Gateway) ────────────

  @Get('classification')
  @RequirePermission('classification.read')
  @ApiOperation({ summary: 'Get classification instructions for the AI' })
  getClassification() {
    return this.aiGateway.getClassification();
  }

  @Put('classification')
  @RequirePermission('classification.update')
  @ApiOperation({ summary: 'Create or update classification instructions' })
  updateClassification(@Body() dto: UpdateClassificationDto) {
    return this.aiGateway.upsertClassification(dto.content);
  }
}
