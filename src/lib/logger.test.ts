import { Writable } from "node:stream";
import { context, trace, TraceFlags } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createLogger } from "@/lib/logger";

describe("pino structured logger with OpenTelemetry trace_id", () => {
  const contextManager = new AsyncLocalStorageContextManager();

  beforeAll(() => {
    contextManager.enable();
    context.setGlobalContextManager(contextManager);
  });

  afterAll(() => {
    context.disable();
    contextManager.disable();
  });

  it("injects trace_id and span_id when an active OpenTelemetry span exists", () => {
    const lines: string[] = [];
    const destination = new Writable({
      write(chunk, _encoding, callback) {
        lines.push(chunk.toString("utf8"));
        callback();
      },
    });

    const log = createLogger({ destination });
    const fakeSpanContext = {
      traceId: "4bf92f3577b34da6a3ce929d0e0e4736",
      spanId: "00f067aa0ba902b7",
      traceFlags: TraceFlags.SAMPLED,
    };

    const spanCtx = trace.setSpanContext(context.active(), fakeSpanContext);
    context.with(spanCtx, () => {
      log.info(
        { event: "quote.created", quoteNumber: "QT-TEST-01" },
        "Quote submitted",
      );
    });

    expect(lines).toHaveLength(1);
    const parsed = JSON.parse(lines[0]) as Record<string, unknown>;
    expect(parsed.service).toBe("cy-ecommerce-web");
    expect(parsed.event).toBe("quote.created");
    expect(parsed.trace_id).toBe(fakeSpanContext.traceId);
    expect(parsed.span_id).toBe(fakeSpanContext.spanId);
  });

  it("emits valid JSON without trace_id when no active span exists", () => {
    const lines: string[] = [];
    const destination = new Writable({
      write(chunk, _encoding, callback) {
        lines.push(chunk.toString("utf8"));
        callback();
      },
    });

    const log = createLogger({ destination });
    log.info({ event: "health.ok" }, "Server ready");

    expect(lines).toHaveLength(1);
    const parsed = JSON.parse(lines[0]) as Record<string, unknown>;
    expect(parsed.service).toBe("cy-ecommerce-web");
    expect(parsed.trace_id).toBeUndefined();
  });
});
