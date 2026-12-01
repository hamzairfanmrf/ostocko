import { HttpExceptionFilter } from './http-exception.filter';
import { HttpException, HttpStatus, Logger } from '@nestjs/common';

describe('HttpExceptionFilter', () => {
  let filter: HttpExceptionFilter;
  let mockResponse: any;
  let mockRequest: any;
  let mockHost: any;

  beforeEach(() => {
    filter = new HttpExceptionFilter();
    mockRequest = { url: '/test' };
    mockResponse = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };
    mockHost = {
      switchToHttp: () => ({
        getResponse: () => mockResponse,
        getRequest: () => mockRequest,
      }),
    };
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
    jest.spyOn(Logger.prototype, 'log').mockImplementation();
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('HttpException', () => {
    it('handles HttpException with string response', () => {
      const exception = new HttpException('Not found', HttpStatus.NOT_FOUND);
      filter.catch(exception, mockHost);
      expect(mockResponse.status).toHaveBeenCalledWith(404);
      expect(mockResponse.json.mock.calls[0][0].error.message).toBe(
        'Not found',
      );
    });

    it('handles HttpException with object response', () => {
      const exception = new HttpException(
        { message: 'Bad request', error: 'Bad Request', statusCode: 400 },
        HttpStatus.BAD_REQUEST,
      );
      filter.catch(exception, mockHost);
      expect(mockResponse.status).toHaveBeenCalledWith(400);
      expect(mockResponse.json.mock.calls[0][0].error.message).toBe(
        'Bad request',
      );
      expect(mockResponse.json.mock.calls[0][0].error.error).toBe(
        'Bad Request',
      );
    });

    it('handles HttpException with object response missing message', () => {
      const exception = new HttpException(
        { error: 'Custom Error', statusCode: 422 } as any,
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
      filter.catch(exception, mockHost);
      expect(mockResponse.status).toHaveBeenCalledWith(422);
    });

    it('transforms ThrottlerException to user-friendly message', () => {
      const exception = new HttpException(
        'ThrottlerException: too many requests',
        HttpStatus.TOO_MANY_REQUESTS,
      );
      filter.catch(exception, mockHost);
      expect(mockResponse.json.mock.calls[0][0].error.message).toBe(
        'Too many requests. Please try again later.',
      );
      expect(mockResponse.json.mock.calls[0][0].error.error).toBe(
        'Too Many Requests',
      );
    });

    it('transforms ThrottlerException by name', () => {
      const exception = new HttpException(
        'Too many requests',
        HttpStatus.TOO_MANY_REQUESTS,
      );
      Object.defineProperty(exception, 'name', { value: 'ThrottlerException' });
      filter.catch(exception, mockHost);
      expect(mockResponse.json.mock.calls[0][0].error.message).toBe(
        'Too many requests. Please try again later.',
      );
    });
  });

  describe('Prisma Error Handling', () => {
    it('handles P2002 unique constraint violation', () => {
      const error = new Error('Unique constraint failed');
      (error as any).code = 'P2002';
      (error as any).meta = { target: ['email'] };
      filter.catch(error, mockHost);
      expect(mockResponse.status).toHaveBeenCalledWith(409);
      expect(mockResponse.json.mock.calls[0][0].error.message).toBe(
        'A record with this email already exists.',
      );
    });

    it('handles P2002 with no meta target', () => {
      const error = new Error('Unique constraint failed');
      (error as any).code = 'P2002';
      filter.catch(error, mockHost);
      expect(mockResponse.status).toHaveBeenCalledWith(409);
      expect(mockResponse.json.mock.calls[0][0].error.message).toBe(
        'A record with this field already exists.',
      );
    });

    it('handles P2025 record not found', () => {
      const error = new Error('Record not found');
      (error as any).code = 'P2025';
      filter.catch(error, mockHost);
      expect(mockResponse.status).toHaveBeenCalledWith(404);
      expect(mockResponse.json.mock.calls[0][0].error.message).toBe(
        'The requested record was not found.',
      );
    });

    it('handles P2003 foreign key violation', () => {
      const error = new Error('Foreign key violation');
      (error as any).code = 'P2003';
      filter.catch(error, mockHost);
      expect(mockResponse.status).toHaveBeenCalledWith(400);
    });

    it('handles P2011 required field missing', () => {
      const error = new Error('Required field missing');
      (error as any).code = 'P2011';
      filter.catch(error, mockHost);
      expect(mockResponse.status).toHaveBeenCalledWith(400);
    });

    it('handles P2006 data validation error', () => {
      const error = new Error('Data validation error');
      (error as any).code = 'P2006';
      filter.catch(error, mockHost);
      expect(mockResponse.status).toHaveBeenCalledWith(400);
    });

    it('handles P2001 record to update not found', () => {
      const error = new Error('Record to update not found');
      (error as any).code = 'P2001';
      filter.catch(error, mockHost);
      expect(mockResponse.status).toHaveBeenCalledWith(404);
    });

    it('handles P2009 immutable field', () => {
      const error = new Error('Immutable field');
      (error as any).code = 'P2009';
      filter.catch(error, mockHost);
      expect(mockResponse.status).toHaveBeenCalledWith(400);
    });

    it('handles P2014 dependent records', () => {
      const error = new Error('Dependent records');
      (error as any).code = 'P2014';
      filter.catch(error, mockHost);
      expect(mockResponse.status).toHaveBeenCalledWith(409);
    });

    it('handles P2024 database timeout', () => {
      const error = new Error('Database timeout');
      (error as any).code = 'P2024';
      filter.catch(error, mockHost);
      expect(mockResponse.status).toHaveBeenCalledWith(408);
    });

    it('handles P1001 connection error', () => {
      const error = new Error('Connection error');
      (error as any).code = 'P1001';
      filter.catch(error, mockHost);
      expect(mockResponse.status).toHaveBeenCalledWith(503);
    });

    it('handles P1002 connection error', () => {
      const error = new Error('Connection error');
      (error as any).code = 'P1002';
      filter.catch(error, mockHost);
      expect(mockResponse.status).toHaveBeenCalledWith(503);
    });

    it('handles P1008 too many connections', () => {
      const error = new Error('Too many connections');
      (error as any).code = 'P1008';
      filter.catch(error, mockHost);
      expect(mockResponse.status).toHaveBeenCalledWith(503);
    });

    it('handles unknown prisma error code', () => {
      const error = new Error('Unknown prisma error');
      (error as any).code = 'P9999';
      filter.catch(error, mockHost);
      expect(mockResponse.status).toHaveBeenCalledWith(500);
    });
  });

  describe('Prisma validation error', () => {
    it('handles PrismaClientValidationError', () => {
      const error = new Error('Invalid data provided');
      Object.defineProperty(error, 'constructor', {
        value: { name: 'PrismaClientValidationError' },
      });
      error.message = 'Invalid data';
      filter.catch(error, mockHost);
      expect(mockResponse.status).toHaveBeenCalledWith(400);
      expect(mockResponse.json.mock.calls[0][0].error.message).toBe(
        'The provided data is not valid for this request.',
      );
      expect(mockResponse.json.mock.calls[0][0].error.code).toBe(
        'PRISMA_VALIDATION_ERROR',
      );
    });

    it('handles validation error via message includes validation', () => {
      const error = new Error(
        'Invalid `prisma.user.create()` invocation: validation failed',
      );
      filter.catch(error, mockHost);
      expect(mockResponse.status).toHaveBeenCalledWith(400);
    });
  });

  describe('Prisma initialization error', () => {
    it('handles PrismaClientInitializationError', () => {
      const error = new Error('Cannot connect');
      Object.defineProperty(error, 'constructor', {
        value: { name: 'PrismaClientInitializationError' },
      });
      filter.catch(error, mockHost);
      expect(mockResponse.status).toHaveBeenCalledWith(503);
    });

    it('handles initialization error via message', () => {
      const error = new Error("Can't reach database server");
      filter.catch(error, mockHost);
      expect(mockResponse.status).toHaveBeenCalledWith(503);
    });
  });

  describe('Unknown error', () => {
    it('handles unknown error in non-production', () => {
      const originalEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'development';
      const error = new Error('Something went wrong');
      filter.catch(error, mockHost);
      expect(mockResponse.json.mock.calls[0][0].error.message).toBe(
        'Something went wrong',
      );
      process.env.NODE_ENV = originalEnv;
    });

    it('handles unknown error in production', () => {
      const originalEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'production';
      const error = new Error('Something went wrong');
      filter.catch(error, mockHost);
      expect(mockResponse.json.mock.calls[0][0].error.message).toBe(
        'An unexpected error occurred. Please try again later.',
      );
      process.env.NODE_ENV = originalEnv;
    });

    it('handles non-Error unknown exception', () => {
      const originalEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'development';
      filter.catch('string error', mockHost);
      expect(mockResponse.json.mock.calls[0][0].error.message).toBe(
        'string error',
      );
      process.env.NODE_ENV = originalEnv;
    });

    it('includes path in response', () => {
      const error = new HttpException('Not found', 404);
      filter.catch(error, mockHost);
      expect(mockResponse.json.mock.calls[0][0].error.path).toBe('/test');
    });

    it('preserves structured code and details from HttpException payloads', () => {
      const exception = new HttpException(
        {
          statusCode: 403,
          code: 'FEATURE_NOT_ALLOWED',
          message: 'Upgrade to access this feature',
          error: 'Forbidden',
          details: { feature: 'rfq', reason: 'limit_reached' },
        },
        HttpStatus.FORBIDDEN,
      );
      filter.catch(exception, mockHost);
      const payload = mockResponse.json.mock.calls[0][0];
      expect(payload.error.code).toBe('FEATURE_NOT_ALLOWED');
      expect(payload.error.details).toEqual({
        feature: 'rfq',
        reason: 'limit_reached',
      });
      expect(payload.error.message).toBe('Upgrade to access this feature');
    });

    it('joins array messages into a single human-readable string', () => {
      const exception = new HttpException(
        {
          statusCode: 400,
          message: ['name must be a string', 'email must be an email'],
          error: 'Bad Request',
        },
        HttpStatus.BAD_REQUEST,
      );
      filter.catch(exception, mockHost);
      expect(mockResponse.json.mock.calls[0][0].error.message).toBe(
        'name must be a string, email must be an email',
      );
    });

    it('does not leak raw file paths or connection secrets in development', () => {
      const originalEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'development';
      const error = new Error(
        'Internal error at C:\\src\\server.service.ts:42 postgres://admin:secret@db:5432/main',
      );
      filter.catch(error, mockHost);
      const message = mockResponse.json.mock.calls[0][0].error.message;
      expect(message).not.toContain('C:\\src');
      expect(message).not.toContain('admin:secret');
      expect(message).not.toContain('@db:5432');
      process.env.NODE_ENV = originalEnv;
    });

    it('never exposes debugMessage in production', () => {
      const originalEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'production';
      filter.catch(new Error('raw internal detail'), mockHost);
      const payload = mockResponse.json.mock.calls[0][0];
      expect(payload.error.message).toBe(
        'An unexpected error occurred. Please try again later.',
      );
      expect(payload.error.debugMessage).toBeUndefined();
      process.env.NODE_ENV = originalEnv;
    });
  });
});
