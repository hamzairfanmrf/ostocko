import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Post,
  Put,
  Query,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '@/common/decorators/roles.decorator';
import { RequirePermission } from '@/common/decorators/permission.decorator';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { ParseCuidPipe } from '@/common/pipes/parse-cuid.pipe';
import type { AuthenticatedUser } from '@/common/types/authenticated-user.type';
import { VerificationService } from './verification.service';
import { ListVerificationsQueryDto } from './dto/list-verifications-query.dto';
import { ListVerificationHistoryQueryDto } from './dto/list-verification-history-query.dto';
import { UpdateVerificationPolicyDto } from './dto/update-verification-policy.dto';
import { VerificationReasonDto } from './dto/verification-reason.dto';
import { OptionalVerificationReasonDto } from './dto/optional-verification-reason.dto';
import { UploadVerificationDocumentDto } from './dto/upload-verification-document.dto';
import { ReviewVerificationDocumentDto } from './dto/review-verification-document.dto';
import { VERIFICATION_DOCUMENT_MAX_SIZE } from './verification.constants';
import type { MulterFile } from '@/modules/uploads/storage/storage.interface';

@ApiTags('admin/verification')
@Controller('admin/verification')
@Roles('platform_admin', 'platform_owner')
@RequirePermission('verification.manage')
export class AdminVerificationController {
  constructor(private readonly service: VerificationService) {}

  @Get('organizations')
  @ApiOperation({ summary: 'List organizations with their verification state' })
  listOrganizations(@Query() query: ListVerificationsQueryDto) {
    return this.service.listOrganizations(query);
  }

  @Get('organizations/:id')
  @ApiOperation({ summary: 'Get an organization verification detail' })
  getOrganizationVerification(@Param('id', ParseCuidPipe) id: string) {
    return this.service.getOrganizationVerification(id);
  }

  @Get('organizations/:id/history')
  @ApiOperation({
    summary: 'Get the verification audit history for an organization',
  })
  getOrganizationVerificationHistory(
    @Param('id', ParseCuidPipe) id: string,
    @Query() query: ListVerificationHistoryQueryDto,
  ) {
    return this.service.getVerificationHistory(id, query);
  }

  @Put('organizations/:id/approve')
  @ApiOperation({ summary: 'Approve / verify an organization' })
  approve(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
  ) {
    return this.service.approve(user, id);
  }

  @Put('organizations/:id/request-changes')
  @ApiOperation({ summary: 'Request changes on a pending verification' })
  requestChanges(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
    @Body() dto: OptionalVerificationReasonDto,
  ) {
    return this.service.requestChanges(user, id, dto.reason);
  }

  @Put('organizations/:id/suspend')
  @ApiOperation({ summary: 'Suspend an organization with a reason' })
  suspend(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
    @Body() dto: VerificationReasonDto,
  ) {
    return this.service.suspend(user, id, dto.reason);
  }

  @Put('organizations/:id/unsuspend')
  @ApiOperation({ summary: 'Unsuspend an organization' })
  unsuspend(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
  ) {
    return this.service.unsuspend(user, id);
  }

  @Put('organizations/:id/reverify')
  @ApiOperation({
    summary: 'Move an org back to PENDING_VERIFICATION (re-verification)',
  })
  reverify(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
  ) {
    return this.service.reverify(user, id);
  }

  @Get('organizations/:id/documents/:documentId/file')
  @ApiOperation({ summary: 'Stream a verification document file (admin)' })
  @Header('Content-Disposition', 'inline')
  async getDocumentFile(
    @Param('id', ParseCuidPipe) id: string,
    @Param('documentId', ParseCuidPipe) documentId: string,
  ): Promise<StreamableFile> {
    const { data, mime } = await this.service.readDocumentFileAdmin(
      documentId,
      id,
    );
    return new StreamableFile(data, { type: mime });
  }

  @Post('organizations/:id/documents')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: VERIFICATION_DOCUMENT_MAX_SIZE },
    }),
  )
  @ApiOperation({
    summary: 'Upload a verification document on behalf of an org',
  })
  uploadDocument(
    @Param('id', ParseCuidPipe) id: string,
    @Body() dto: UploadVerificationDocumentDto,
    @UploadedFile() file?: MulterFile,
  ) {
    return this.service.uploadDocument(
      id,
      dto.documentType,
      dto.documentNumber,
      file,
    );
  }

  @Put('organizations/:id/documents/:documentId/review')
  @ApiOperation({ summary: 'Review a single verification document' })
  reviewDocument(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
    @Param('documentId', ParseCuidPipe) documentId: string,
    @Body() dto: ReviewVerificationDocumentDto,
  ) {
    return this.service.reviewDocument(
      user,
      documentId,
      dto.action,
      dto.reason,
      id,
    );
  }

  @Get('policy')
  @ApiOperation({ summary: 'Get the current verification policy' })
  getPolicy() {
    return this.service.getPolicy();
  }

  @Put('policy')
  @ApiOperation({ summary: 'Update the verification policy and requirements' })
  updatePolicy(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateVerificationPolicyDto,
  ) {
    return this.service.updatePolicy(user, dto);
  }
}
