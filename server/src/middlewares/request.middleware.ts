import { randomUUID } from "node:crypto";
import type { RequestHandler, Response } from "express";
import type { Logger } from "pino";
import {
  recordSerialization,
  requestTrace,
  runRequestTrace,
  traceMetrics,
} from "../observability/trace.js";

function responseChunkBytes(chunk: unknown, encoding: unknown): number | undefined {
  if (typeof chunk === "string") {
    const valueEncoding =
      typeof encoding === "string" && Buffer.isEncoding(encoding)
        ? (encoding as BufferEncoding)
        : "utf8";
    return Buffer.byteLength(chunk, valueEncoding);
  }
  if (chunk instanceof Uint8Array) return chunk.byteLength;
  if (Buffer.isBuffer(chunk)) return (chunk as Buffer).byteLength;
  return chunk === undefined || chunk === null ? 0 : undefined;
}

function observeResponse(res: Response, onBytes: (bytes: number | undefined) => void) {
  const originalWrite = res.write.bind(res);
  const originalEnd = res.end.bind(res);
  Object.defineProperty(res, "write", {
    configurable: true,
    writable: true,
    value: (...args: unknown[]) => {
      onBytes(responseChunkBytes(args[0], args[1]));
      return Reflect.apply(originalWrite, res, args);
    },
  });
  Object.defineProperty(res, "end", {
    configurable: true,
    writable: true,
    value: (...args: unknown[]) => {
      onBytes(responseChunkBytes(args[0], args[1]));
      return Reflect.apply(originalEnd, res, args);
    },
  });
}

function observeJsonSerialization(res: Response) {
  const originalJson = res.json.bind(res);
  Object.defineProperty(res, "json", {
    configurable: true,
    writable: true,
    value: (...args: unknown[]) => {
      const started = performance.now();
      try {
        return Reflect.apply(originalJson, res, args);
      } finally {
        recordSerialization(performance.now() - started);
      }
    },
  });
}

function routePattern(req: Parameters<RequestHandler>[0]) {
  const candidate: unknown = req.route?.path;
  return typeof candidate === "string" && /^\/[a-zA-Z0-9_/:.-]*$/.test(candidate)
    ? candidate
    : undefined;
}

export function requestContext(logger: Logger): RequestHandler {
  return (req, res, next) => {
    const middlewareStarted = performance.now();
    const requestId = randomUUID();
    res.locals.requestId = requestId;
    res.setHeader("X-Request-Id", requestId);
    let responseBodyBytes = 0;
    let responseSizeKnown = true;
    observeResponse(res, (bytes) => {
      if (bytes === undefined) responseSizeKnown = false;
      else responseBodyBytes += bytes;
    });
    observeJsonSerialization(res);
    let completed = false;

    runRequestTrace(requestId, logger, () => {
      const trace = requestTrace();
      const logCompletion = (aborted: boolean) => {
        if (completed) return;
        completed = true;
        logger.info(
          {
            traceId: requestId,
            requestId,
            method: req.method,
            routePattern: routePattern(req),
            status: res.statusCode,
            durationMs: Math.round(performance.now() - middlewareStarted),
            requestMiddlewareMs: Math.round(trace?.requestMiddlewareMs ?? 0),
            responseBodyBytes:
              req.method === "HEAD" ? 0 : responseSizeKnown ? responseBodyBytes : undefined,
            aborted,
            ...traceMetrics(trace),
          },
          aborted ? "request closed before response completed" : "request completed",
        );
      };
      res.once("finish", () => logCompletion(false));
      res.once("close", () => {
        if (!res.writableFinished) logCompletion(true);
      });
      if (trace) trace.requestMiddlewareMs = performance.now() - middlewareStarted;
      next();
    });
  };
}
