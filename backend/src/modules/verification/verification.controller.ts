import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  Post,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { RequirePermission } from '@/common/decorators/permission.decorator';
import { ParseCuidPipe } from '@/common/pipes/parse-cuid.pipe';
import { requireOrgId } from '@/common/helpers/org.helpers';
import type { AuthenticatedUser } from '@/common/types/authenticated-user.type';
import { ActivityCategory, ActivityAction } from '@db';
import { ActivityService } from '@/modules/activity/activity.service';
import { VerificationService } from './verification.service';
import { UploadVerificationDocumentDto } from './dto/upload-verification-document.dto';
import { VERIFICATION_DOCUMENT_MAX_SIZE } from './verification.constants';
import type { MulterFile } from '@/modules/uploads/storage/storage.interface';

@ApiTags('organizations/verification')
@Controller('organizations/verification')
export class VerificationController {
  constructor(
    private readonly service: VerificationService,
    private readonly activities: ActivityService,
  ) {}

  @Get()
  @RequirePermission('verification.read')
  @ApiOperation({ summary: 'Get the organization verification status' })
  getStatus(@CurrentUser() user: AuthenticatedUser) {
    return this.service.getStatus(requireOrgId(user));
  }

  @Post('submit')
  @RequirePermission('verification.update')
  @ApiOperation({ summary: 'Submit the organization for verification' })
  async submit(@CurrentUser() user: AuthenticatedUser) {
    const orgId = requireOrgId(user);
    const result = await this.service.submitForVerification(orgId);
    await this.activities.record({
      category: ActivityCategory.VERIFICATION,
      action: ActivityAction.SUBMITTED,
      title: 'Verification submitted',
      message: 'Verification documents submitted for review',
      organizationId: orgId,
      actor: user,
      data: { organizationId: orgId },
      entityType: 'organization',
      entityId: orgId,
    });
    return result;
  }

  @Post('documents')
  @RequirePermission('verification.update')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: VERIFICATION_DOCUMENT_MAX_SIZE },
    }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload a verification document' })
  uploadDocument(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UploadVerificationDocumentDto,
    @UploadedFile() file?: MulterFile,
  ) {
    return this.service.uploadDocument(
      requireOrgId(user),
      dto.documentType,
      dto.documentNumber,
      file,
    );
  }

  @Delete('documents/:id')
  @RequirePermission('verification.update')
  @ApiOperation({ summary: 'Remove an uploaded verification document' })
  removeDocument(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
  ) {
    return this.service.removeDocument(requireOrgId(user), id);
  }

  @Get('documents/:id/file')
  @RequirePermission('verification.read')
  @Header('Content-Disposition', 'inline')
  @ApiOperation({ summary: 'Download an uploaded verification document' })
  async getDocumentFile(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
  ): Promise<StreamableFile> {
    const { data, mime } = await this.service.readDocumentFile(
      requireOrgId(user),
      id,
    );
    return new StreamableFile(data, { type: mime });
  }
}
