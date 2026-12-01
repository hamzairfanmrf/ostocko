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
import { Throttle } from '@nestjs/throttler';
import type { User } from '@db';
import { Public } from '@/common/decorators/public.decorator';
import { RequirePermission } from '@/common/decorators/permission.decorator';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { ParseCuidPipe } from '@/common/pipes/parse-cuid.pipe';
import { PaginationQueryDto } from '@/common/dto/pagination.dto';
import { requireOrgId } from '@/common/helpers/org.helpers';
import { OrganizationsService } from './organizations.service';
import type { AuthenticatedUser } from '@/common/types/authenticated-user.type';
import { UpdateOrganizationDto } from './dto/update-organization.dto';
import { InviteUserDto } from './dto/invite-user.dto';
import { InviteOrganizationDto } from './dto/invite-organization.dto';
import { AcceptInviteDto } from './dto/accept-invite.dto';
import { UpdateMemberDto } from './dto/update-member.dto';
import { ListOrganizationInviteQueryDto } from './dto/list-organization-invite-query.dto';

@ApiTags('organizations')
@Controller('organizations')
export class OrganizationsController {
  constructor(private readonly orgsService: OrganizationsService) {}

  @Get('current')
  @RequirePermission('settings.read')
  @ApiOperation({ summary: 'Get current organization' })
  getCurrent(@CurrentUser() user: User) {
    return this.orgsService.findById(requireOrgId(user));
  }

  @Get('current/profile')
  @ApiOperation({
    summary:
      'Get current organization public-style profile (available to all org members)',
  })
  getCurrentPublicProfile(@CurrentUser() user: User) {
    return this.orgsService.getPublicProfile(requireOrgId(user));
  }

  @Get('current/stats')
  @RequirePermission('settings.read')
  @ApiOperation({ summary: 'Get current organization order statistics' })
  getCurrentStats(@CurrentUser() user: User) {
    return this.orgsService.getCurrentStats(requireOrgId(user));
  }

  @Get(':id/public-profile')
  @ApiOperation({ summary: 'Get a public organization profile (cross-tenant)' })
  getPublicProfile(
    @CurrentUser() user: User,
    @Param('id', ParseCuidPipe) orgId: string,
  ) {
    return this.orgsService.getPublicProfile(orgId, {
      organizationId: user.organizationId,
      userType: user.userType,
    });
  }

  @Get('suppliers')
  @RequirePermission('rfq.read')
  @ApiOperation({
    summary: 'List active supplier organizations for RFQ targeting',
  })
  getSuppliers(@CurrentUser() user: User) {
    return this.orgsService.listSuppliers(requireOrgId(user));
  }

  @Get('roles')
  @RequirePermission('users.read')
  @ApiOperation({ summary: 'List roles' })
  getRoles() {
    return this.orgsService.getOrganizationRoles();
  }

  @Patch('current')
  @RequirePermission('settings.update')
  @ApiOperation({ summary: 'Update current organization' })
  updateCurrent(@CurrentUser() user: User, @Body() dto: UpdateOrganizationDto) {
    return this.orgsService.update(requireOrgId(user), dto);
  }

  @Post('invite')
  @RequirePermission('users.create')
  @ApiOperation({ summary: 'Invite member' })
  invite(@CurrentUser() user: AuthenticatedUser, @Body() dto: InviteUserDto) {
    return this.orgsService.invite(user, dto.email, dto.roleId);
  }

  @Public()
  @Get('validate-invite')
  @Throttle({ default: { ttl: 60000, limit: 10 } })
  // Token is transported in the query string because it originates from an
  // email link. Risk is mitigated by short token lifetime (48 h), high entropy
  // (256-bit random), HTTPS enforcement, and the throttle above.
  @ApiOperation({ summary: 'Validate invite' })
  validateInvite(@Query('token') token: string) {
    return this.orgsService.validateInviteToken(token);
  }

  @Public()
  @Post('accept-invite')
  @ApiOperation({ summary: 'Accept invite' })
  acceptInvite(@Body() dto: AcceptInviteDto) {
    return this.orgsService.acceptInvite(
      dto.token,
      dto.firstName,
      dto.lastName,
      dto.password,
    );
  }

  @Get('invites')
  @RequirePermission('users.read')
  @ApiOperation({ summary: 'List invites' })
  getInvites(@CurrentUser() user: User, @Query() query: PaginationQueryDto) {
    return this.orgsService.getInvites(requireOrgId(user), query);
  }

  @Delete('invites/:id')
  @RequirePermission('users.delete')
  @ApiOperation({ summary: 'Cancel invite' })
  cancelInvite(
    @CurrentUser() user: User,
    @Param('id', ParseCuidPipe) inviteId: string,
  ) {
    return this.orgsService.cancelInvite(requireOrgId(user), inviteId);
  }

  @Post('invites/:id/resend')
  @RequirePermission('users.create')
  @ApiOperation({ summary: 'Resend invite' })
  resendInvite(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) inviteId: string,
  ) {
    return this.orgsService.resendInvite(user, inviteId);
  }

  @Post('invite-organization')
  @RequirePermission('users.create')
  @ApiOperation({
    summary: 'Invite an external organization to join the platform',
  })
  inviteOrganization(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: InviteOrganizationDto,
  ) {
    return this.orgsService.inviteOrganization(user, dto);
  }

  @Public()
  @Get('validate-organization-invite')
  @Throttle({ default: { ttl: 60000, limit: 10 } })
  // Token travels in the query string because it originates from an email link.
  // Risk is mitigated by short lifetime (48 h), high entropy (256-bit random),
  // HTTPS enforcement, and the throttle above.
  @ApiOperation({ summary: 'Validate organization invitation token' })
  validateOrganizationInvite(@Query('token') token: string) {
    return this.orgsService.validateOrganizationInvite(token);
  }

  @Get('organization-invites')
  @RequirePermission('users.read')
  @ApiOperation({ summary: 'List organization invitations sent by this org' })
  getOrganizationInvites(
    @CurrentUser() user: User,
    @Query() query: ListOrganizationInviteQueryDto,
  ) {
    return this.orgsService.getOrganizationInvites(requireOrgId(user), query);
  }

  @Delete('organization-invites/:id')
  @RequirePermission('users.delete')
  @ApiOperation({ summary: 'Revoke an organization invitation' })
  revokeOrganizationInvite(
    @CurrentUser() user: User,
    @Param('id', ParseCuidPipe) inviteId: string,
  ) {
    return this.orgsService.revokeOrganizationInvite(
      requireOrgId(user),
      inviteId,
    );
  }

  @Post('organization-invites/:id/resend')
  @RequirePermission('users.create')
  @ApiOperation({ summary: 'Resend an organization invitation' })
  resendOrganizationInvite(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) inviteId: string,
  ) {
    return this.orgsService.resendOrganizationInvite(user, inviteId);
  }

  @Get('members')
  @RequirePermission('users.read')
  @ApiOperation({ summary: 'List members' })
  getMembers(@CurrentUser() user: User, @Query() query: PaginationQueryDto) {
    return this.orgsService.getMembers(requireOrgId(user), query);
  }

  @Patch('members/:id')
  @RequirePermission('users.update')
  @ApiOperation({ summary: 'Update member' })
  updateMemberRole(
    @CurrentUser() user: User,
    @Param('id', ParseCuidPipe) memberId: string,
    @Body() dto: UpdateMemberDto,
  ) {
    return this.orgsService.updateMemberRole(requireOrgId(user), memberId, dto);
  }

  @Delete('members/:id')
  @RequirePermission('users.delete')
  @ApiOperation({ summary: 'Remove member' })
  removeMember(
    @CurrentUser() user: User,
    @Param('id', ParseCuidPipe) memberId: string,
  ) {
    return this.orgsService.removeMember(requireOrgId(user), memberId);
  }
}
