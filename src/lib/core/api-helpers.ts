/**
 * API Helpers — consistent responses, error handling, validation.
 */

import { NextResponse } from "next/server";
import { z } from "zod";
import {
  ApiResponse,
  generateRequestId,
} from "../packages/shared";

// ============================================================================
// SUCCESS / ERROR RESPONSES
// ============================================================================

export function apiSuccess<T>(data: T, status = 200): NextResponse<ApiResponse<T>> {
  return NextResponse.json(
    {
      success: true,
      data,
      meta: {
        requestId: generateRequestId(),
        timestamp: new Date().toISOString(),
      },
    },
    { status }
  );
}

export function apiError(
  code: string,
  message: string,
  status = 400,
  details?: unknown
): NextResponse<ApiResponse<never>> {
  return NextResponse.json(
    {
      success: false,
      error: { code, message, details },
      meta: {
        requestId: generateRequestId(),
        timestamp: new Date().toISOString(),
      },
    },
    { status }
  );
}

// ============================================================================
// ERROR CLASSES
// ============================================================================

export class ApiError extends Error {
  constructor(
    public code: string,
    message: string,
    public statusCode: number = 400,
    public details?: unknown
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export class ValidationError extends ApiError {
  constructor(details: unknown) {
    super("VALIDATION_ERROR", "Request validation failed", 422, details);
  }
}

export class AuthenticationError extends ApiError {
  constructor(message = "Authentication required") {
    super("AUTHENTICATION_ERROR", message, 401);
  }
}

export class AuthorizationError extends ApiError {
  constructor(message = "Insufficient permissions") {
    super("AUTHORIZATION_ERROR", message, 403);
  }
}

export class NotFoundError extends ApiError {
  constructor(resource = "Resource") {
    super("NOT_FOUND", `${resource} not found`, 404);
  }
}

export class RateLimitError extends ApiError {
  constructor(message = "Rate limit exceeded") {
    super("RATE_LIMIT_EXCEEDED", message, 429);
  }
}

// ============================================================================
// VALIDATION HELPER
// ============================================================================

export function validate<T>(schema: z.ZodType<T>, data: unknown): T {
  const result = schema.safeParse(data);
  if (!result.success) {
    throw new ValidationError(result.error.flatten());
  }
  return result.data as T;
}

// ============================================================================
// ERROR HANDLER WRAPPER
// ============================================================================

export function withErrorHandler<TArgs extends unknown[]>(
  handler: (...args: TArgs) => Promise<NextResponse>
): (...args: TArgs) => Promise<NextResponse> {
  return async (...args) => {
    try {
      return await handler(...args);
    } catch (err) {
      if (err instanceof ApiError) {
        return apiError(err.code, err.message, err.statusCode, err.details);
      }
      console.error("[API] Unhandled error:", err);
      return apiError(
        "INTERNAL_ERROR",
        "An unexpected error occurred",
        500
      );
    }
  };
}
