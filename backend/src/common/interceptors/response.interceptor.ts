import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  StreamableFile,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

export interface WrappedResponse<T> {
  success: boolean;
  data: T;
  meta?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  entitlement?: {
    paginationLocked: boolean;
    feature: string | null;
    reason: string | null;
    usage: number | null;
    limit: number | null;
    hiddenCount: number;
    planName: string | null;
  };
}
@Injectable()
export class ResponseInterceptor<T> implements NestInterceptor<
  T,
  WrappedResponse<T | T[]>
> {
  intercept(
    _context: ExecutionContext,
    next: CallHandler,
  ): Observable<WrappedResponse<T | T[]>> {
    return next.handle().pipe(
      map((response) => {
        // Binary/streamed responses must bypass the JSON envelope.
        if (response instanceof StreamableFile) {
          return response as unknown as WrappedResponse<T | T[]>;
        }

        if (
          response &&
          typeof response === 'object' &&
          'data' in response &&
          'total' in response &&
          'page' in response &&
          'limit' in response &&
          'totalPages' in response
        ) {
          const paginated = response as {
            data: T[];
            total: number;
            page: number;
            limit: number;
            totalPages: number;
            entitlement?: {
              paginationLocked: boolean;
              feature: string | null;
              reason: string | null;
              usage: number | null;
              limit: number | null;
              hiddenCount: number;
              planName: string | null;
            };
          };
          return {
            success: true,
            data: paginated.data,
            meta: {
              page: paginated.page,
              limit: paginated.limit,
              total: paginated.total,
              totalPages: paginated.totalPages,
            },
            ...(paginated.entitlement && {
              entitlement: paginated.entitlement,
            }),
          };
        }

        return { success: true, data: response as T };
      }),
    );
  }
}
