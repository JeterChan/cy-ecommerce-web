import { trace } from "@opentelemetry/api";
import pino, { type DestinationStream, type Logger } from "pino";

export function createLogger(options?: {
  level?: string;
  destination?: DestinationStream;
}): Logger {
  const serviceName = process.env.OTEL_SERVICE_NAME || "cy-ecommerce-web";
  const pinoOptions: pino.LoggerOptions = {
    level: options?.level ?? process.env.LOG_LEVEL ?? "info",
    base: { service: serviceName },
    mixin() {
      const span = trace.getActiveSpan();
      if (!span) return {};
      const ctx = span.spanContext();
      if (!ctx?.traceId) return {};
      return {
        trace_id: ctx.traceId,
        span_id: ctx.spanId,
      };
    },
  };

  return options?.destination
    ? pino(pinoOptions, options.destination)
    : pino(pinoOptions);
}

export const logger = createLogger();
