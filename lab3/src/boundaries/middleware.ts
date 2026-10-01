import { randomUUID } from "node:crypto";
import type { ErrorRequestHandler, RequestHandler } from "express";
import { ZodError } from "zod";
import { AppError } from "../domain/errors.js";

/** Correlates safe error responses; public APIs never expose SQL/provider payloads. */
export const requestContext: RequestHandler = (_req, res, next) => {
  res.locals.requestId = randomUUID();
  res.setHeader("X-Request-Id", res.locals.requestId as string);
  res.setHeader("Cache-Control", "no-store");
  next();
};
export function cors(allowedOrigins: string[]): RequestHandler {
  return (req, res, next) => {
    const origin = req.headers.origin;
    if (origin) {
      if (
        origin !== `${req.protocol}://${req.get("host")}` &&
        !allowedOrigins.includes(origin)
      ) {
        next(new AppError(403, "ORIGIN_DENIED", "Origin is not allowed"));
        return;
      }
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.vary("Origin");
      res.setHeader(
        "Access-Control-Allow-Headers",
        "Authorization, Content-Type",
      );
      res.setHeader(
        "Access-Control-Allow-Methods",
        "GET, POST, PUT, PATCH, DELETE, OPTIONS",
      );
    }
    if (req.method === "OPTIONS") {
      res.sendStatus(204);
      return;
    }
    next();
  };
}
/** Bounded per-process limiter for the single-process lab deployment. */
export function rateLimit(max = 120): RequestHandler {
  const entries = new Map<string, { count: number; until: number }>();
  return (req, res, next) => {
    const now = Date.now();
    const key = req.ip ?? req.socket.remoteAddress ?? "unknown";
    if (entries.size >= 10000)
      for (const [id, value] of entries)
        if (value.until <= now) entries.delete(id);
    if (!entries.has(key) && entries.size >= 10000) {
      next(new AppError(429, "RATE_LIMITED", "Retry later"));
      return;
    }
    let entry = entries.get(key);
    if (!entry || entry.until <= now) {
      entry = { count: 0, until: now + 60000 };
      entries.set(key, entry);
    }
    if (++entry.count > max) {
      res.setHeader(
        "Retry-After",
        String(Math.ceil((entry.until - now) / 1000)),
      );
      next(new AppError(429, "RATE_LIMITED", "Too many requests; retry later"));
      return;
    }
    next();
  };
}
export const errorHandler: ErrorRequestHandler = (
  error: unknown,
  _req,
  res,
  _next,
) => {
  if (error instanceof ZodError) {
    res.status(400).json({
      error: {
        code: "VALIDATION_FAILED",
        message: "Correct the invalid fields",
        fields: error.issues.map((i) => ({
          path: i.path.join("."),
          message: i.message,
        })),
      },
      requestId: res.locals.requestId,
    });
    return;
  }
  if (error instanceof AppError) {
    res.status(error.status).json({
      error: {
        code: error.code,
        message: error.message,
        ...(error.details === undefined ? {} : { details: error.details }),
      },
      requestId: res.locals.requestId,
    });
    return;
  }
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? String(error.code)
      : "";
  if (
    code === "23505" ||
    code === "23514" ||
    code === "23503" ||
    code === "22P02" ||
    code === "23P01"
  ) {
    res.status(code === "23505" || code === "23503" ? 409 : 400).json({
      error: {
        code: "DATABASE_CONSTRAINT",
        message: "The change conflicts with stored data or domain constraints",
      },
      requestId: res.locals.requestId,
    });
    return;
  }
  if (code === "40P01" || code === "40001") {
    res.status(409).json({
      error: {
        code: "RETRY_TRANSACTION",
        message: "Concurrent change; retry the request",
      },
      requestId: res.locals.requestId,
    });
    return;
  }
  const status =
    typeof error === "object" && error !== null && "status" in error
      ? Number(error.status)
      : 500;
  res.status(status === 400 || status === 413 ? status : 500).json({
    error: {
      code:
        status === 400
          ? "INVALID_JSON"
          : status === 413
            ? "BODY_TOO_LARGE"
            : "INTERNAL_ERROR",
      message:
        status === 400
          ? "Malformed JSON body"
          : status === 413
            ? "Request body is too large"
            : "Request failed; retry or contact the project team",
    },
    requestId: res.locals.requestId,
  });
};
