/**
 * Production-ready logger utility
 * - Development: Outputs to console
 * - Production: Silent or sends to error tracking service
 */

type LogLevel = 'debug' | 'info' | 'warn' | 'error';

interface LogContext {
  [key: string]: unknown;
}

class Logger {
  private isDev = process.env.NODE_ENV === 'development';

  private log(level: LogLevel, message: string, context?: LogContext) {
    // Production: Send to error tracking service (Sentry, LogRocket, etc.)
    if (!this.isDev && level === 'error') {
      // TODO: Integrate with error tracking service
      // Example: Sentry.captureException(new Error(message), { extra: context });
    }

    // Development: Console output with formatting
    if (this.isDev) {
      const timestamp = new Date().toISOString();
      const prefix = `[${timestamp}] [${level.toUpperCase()}]`;
      
      if (context && Object.keys(context).length > 0) {
        console[level](prefix, message, context);
      } else {
        console[level](prefix, message);
      }
    }
  }

  debug(message: string, context?: LogContext) {
    this.log('debug', message, context);
  }

  info(message: string, context?: LogContext) {
    this.log('info', message, context);
  }

  warn(message: string, context?: LogContext) {
    this.log('warn', message, context);
  }

  error(message: string, context?: LogContext) {
    this.log('error', message, context);
  }
}

export const logger = new Logger();
