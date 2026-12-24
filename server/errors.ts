import type { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';
import type { ErrorBody, ErrorDetails } from '../shared/api';

/** An error with an HTTP answer. Thrown inside a transaction, it also rolls the transaction back. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details: ErrorDetails = {},
  ) {
    super(message);
  }
}

export const handleError: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) return next(error);
  const { status, code, message, details } = toApiError(error);
  const body: ErrorBody = { error: { code, message, ...details } };
  res.status(status).json(body);
};

function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;

  if (error instanceof ZodError) {
    const fields = Object.fromEntries(
      error.issues.map((issue) => [issue.path.join('.') || 'body', issue.message]),
    );
    return new ApiError(400, 'validation', 'Some fields are not valid', { fields });
  }

  // express.json() rejects broken or too large bodies with a 4xx status of its own.
  if (error instanceof Error && 'status' in error && typeof error.status === 'number') {
    if (error.status < 500) return new ApiError(error.status, 'bad_request', error.message);
  }

  console.error(error);
  return new ApiError(500, 'internal', 'Something went wrong on our side');
}
