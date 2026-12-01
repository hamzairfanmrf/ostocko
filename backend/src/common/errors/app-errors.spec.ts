import {
  BadRequestException,
  BadGatewayException,
  ConflictException,
  ForbiddenException,
  InternalServerErrorException,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { raise, TooManyRequestsException } from './app-errors';

describe('raise', () => {
  it('throws UnauthorizedException for INVALID_CREDENTIALS', () => {
    expect(() => raise('INVALID_CREDENTIALS')).toThrow(UnauthorizedException);
  });

  it('throws ConflictException for EMAIL_ALREADY_EXISTS', () => {
    expect(() => raise('EMAIL_ALREADY_EXISTS')).toThrow(ConflictException);
  });

  it('throws NotFoundException for USER_NOT_FOUND', () => {
    expect(() => raise('USER_NOT_FOUND')).toThrow(NotFoundException);
  });

  it('throws ForbiddenException for ORG_SUSPENDED', () => {
    expect(() => raise('ORG_SUSPENDED')).toThrow(ForbiddenException);
  });

  it('throws BadRequestException for INVALID_VERIFICATION_TOKEN', () => {
    expect(() => raise('INVALID_VERIFICATION_TOKEN')).toThrow(
      BadRequestException,
    );
  });

  it('throws ServiceUnavailableException for EMAIL_SEND_FAILED', () => {
    expect(() => raise('EMAIL_SEND_FAILED')).toThrow(
      ServiceUnavailableException,
    );
  });

  it('throws InternalServerErrorException for ROLE_CONFIG_MISSING', () => {
    expect(() => raise('ROLE_CONFIG_MISSING')).toThrow(
      InternalServerErrorException,
    );
  });

  it('includes correct message in the exception', () => {
    try {
      raise('USER_NOT_FOUND');
    } catch (e: any) {
      expect(e.message).toBe('User not found');
    }
  });

  it('throws ForbiddenException for NO_AUTHENTICATED_USER', () => {
    expect(() => raise('NO_AUTHENTICATED_USER')).toThrow(ForbiddenException);
  });

  it('throws NotFoundException for INVITE_NOT_FOUND', () => {
    expect(() => raise('INVITE_NOT_FOUND')).toThrow(NotFoundException);
  });

  it('throws BadRequestException for CANNOT_REMOVE_OWNER', () => {
    expect(() => raise('CANNOT_REMOVE_OWNER')).toThrow(BadRequestException);
  });

  it('throws TooManyRequestsException for 429 codes', () => {
    expect(() => raise('RFQ_INVITE_COOLDOWN')).toThrow(
      TooManyRequestsException,
    );
  });

  it('throws BadGatewayException for 502 codes', () => {
    expect(() => raise('OCR_SERVICE_ERROR')).toThrow(BadGatewayException);
  });

  it('carries the machine-readable code in the response', () => {
    try {
      raise('USER_NOT_FOUND');
    } catch (e: any) {
      expect(e.getResponse()).toEqual(
        expect.objectContaining({
          statusCode: 404,
          code: 'USER_NOT_FOUND',
          message: 'User not found',
          error: 'Not Found',
        }),
      );
    }
  });

  it('forwards curated details', () => {
    try {
      raise('VERIFICATION_REQUIREMENTS_INCOMPLETE', {
        details: { missingDocuments: ['TAX_ID'] },
      });
    } catch (e: any) {
      expect(e.getResponse().details).toEqual({
        missingDocuments: ['TAX_ID'],
      });
    }
  });

  it('supports a message override', () => {
    try {
      raise('RFQ_INVITE_COOLDOWN', {
        message: 'Please wait 2 hours before resending.',
      });
    } catch (e: any) {
      expect(e.getResponse().message).toBe(
        'Please wait 2 hours before resending.',
      );
      expect(e.getResponse().code).toBe('RFQ_INVITE_COOLDOWN');
    }
  });
});
