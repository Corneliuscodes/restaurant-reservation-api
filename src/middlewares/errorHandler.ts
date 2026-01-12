import { Request, Response, NextFunction } from 'express';
import { Prisma } from '@prisma/client';

export interface AppError extends Error {
  code?: string;
  statusCode?: number;
}

/**
 * Error code to HTTP status code mapping
 */
const ERROR_CODE_STATUS_MAP: Record<string, number> = {
  // Validation errors (400)
  MISSING_FIELDS: 400,
  INVALID_PARTY_SIZE: 400,
  INVALID_DURATION: 400,
  INVALID_START_TIME: 400,
  INVALID_DATE: 400,
  INVALID_TIME_RANGE: 400,
  INVALID_DATE_FORMAT: 400,
  INVALID_TABLE_NUMBER: 400,
  INVALID_CAPACITY: 400,
  OUTSIDE_OPENING_HOURS: 400,
  CANNOT_MODIFY_CANCELLED: 400,
  ALREADY_CANCELLED: 400,
  INVALID_TIME_RANGE_RESTAURANT: 400,

  // Not found errors (404)
  RESTAURANT_NOT_FOUND: 404,
  RESERVATION_NOT_FOUND: 404,

  // Conflict errors (409)
  NO_AVAILABLE_TABLES: 409,
  NO_SUITABLE_TABLE: 409,
  TABLE_NUMBER_CONFLICT: 409,
};

/**
 * Handle Prisma errors and convert them to application errors
 */
function handlePrismaError(error: Prisma.PrismaClientKnownRequestError): AppError {
  const appError: AppError = new Error();

  switch (error.code) {
    case 'P2002':
      // Unique constraint violation
      appError.message = 'A record with this value already exists';
      appError.code = 'UNIQUE_CONSTRAINT_VIOLATION';
      appError.statusCode = 409;
      break;
    case 'P2025':
      // Record not found
      appError.message = 'Record not found';
      appError.code = 'RECORD_NOT_FOUND';
      appError.statusCode = 404;
      break;
    case 'P2003':
      // Foreign key constraint violation
      appError.message = 'Invalid reference to related record';
      appError.code = 'FOREIGN_KEY_VIOLATION';
      appError.statusCode = 400;
      break;
    default:
      appError.message = 'Database operation failed';
      appError.code = 'DATABASE_ERROR';
      appError.statusCode = 500;
  }

  return appError;
}

/**
 * Centralized error handler middleware
 */
export function errorHandler(
  error: Error | AppError,
  req: Request,
  res: Response,
  next: NextFunction,
) {
  let statusCode = 500;
  let message = 'Internal server error';

  // Handle Prisma errors
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    const appError = handlePrismaError(error);
    statusCode = appError.statusCode || 500;
    message = appError.message;
  } else if (error instanceof Prisma.PrismaClientValidationError) {
    statusCode = 400;
    message = 'Invalid input data';
  } else {
    // Handle application errors with code property
    const appError = error as AppError;
    
    if (appError.code && ERROR_CODE_STATUS_MAP[appError.code]) {
      statusCode = ERROR_CODE_STATUS_MAP[appError.code];
      message = appError.message || message;
    } else if (appError.statusCode) {
      statusCode = appError.statusCode;
      message = appError.message || message;
    } else if (appError.message) {
      message = appError.message;
    }
  }

  // Log error for debugging (in production, you might want to use a proper logger)
  if (statusCode >= 500) {
    console.error('Server error:', error);
  }

  return res.status(statusCode).json({ error: message });
}

/**
 * Async handler wrapper to catch errors in async route handlers
 */
export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<any>,
) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}
