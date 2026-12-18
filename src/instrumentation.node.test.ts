import { beforeEach, describe, expect, it, vi } from "vitest";

const { startMock, nodeSdkConstructorMock, otlpExporterConstructorMock } =
  vi.hoisted(() => {
    const start = vi.fn();
    return {
      startMock: start,
      nodeSdkConstructorMock: vi.fn(() => ({ start })),
      otlpExporterConstructorMock: vi.fn(),
    };
  });

vi.mock("@opentelemetry/sdk-node", () => ({
  NodeSDK: nodeSdkConstructorMock,
}));

vi.mock("@opentelemetry/exporter-trace-otlp-http", () => ({
  OTLPTraceExporter: otlpExporterConstructorMock,
}));

vi.mock("@opentelemetry/instrumentation-http", () => ({
  HttpInstrumentation: vi.fn(),
}));

vi.mock("@opentelemetry/instrumentation-pg", () => ({
  PgInstrumentation: vi.fn(),
}));

import { registerNodeInstrumentation } from "./instrumentation.node";

describe("registerNodeInstrumentation (OTel silent fallback)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("silently skips NodeSDK startup when OTEL_EXPORTER_OTLP_ENDPOINT is unset", () => {
    registerNodeInstrumentation({});

    expect(otlpExporterConstructorMock).not.toHaveBeenCalled();
    expect(nodeSdkConstructorMock).not.toHaveBeenCalled();
    expect(startMock).not.toHaveBeenCalled();
  });

  it("silently skips NodeSDK startup when OTEL_EXPORTER_OTLP_ENDPOINT is blank", () => {
    registerNodeInstrumentation({ OTEL_EXPORTER_OTLP_ENDPOINT: "   " });

    expect(otlpExporterConstructorMock).not.toHaveBeenCalled();
    expect(nodeSdkConstructorMock).not.toHaveBeenCalled();
    expect(startMock).not.toHaveBeenCalled();
  });

  it("disables NodeSDK startup when OTEL_SDK_DISABLED is true even if endpoint is set", () => {
    registerNodeInstrumentation({
      OTEL_SDK_DISABLED: "true",
      OTEL_EXPORTER_OTLP_ENDPOINT: "http://localhost:4318",
    });

    expect(otlpExporterConstructorMock).not.toHaveBeenCalled();
    expect(nodeSdkConstructorMock).not.toHaveBeenCalled();
    expect(startMock).not.toHaveBeenCalled();
  });

  it("starts NodeSDK and appends /v1/traces when OTEL_EXPORTER_OTLP_ENDPOINT is configured", () => {
    registerNodeInstrumentation({
      OTEL_EXPORTER_OTLP_ENDPOINT: "http://localhost:4318/",
      OTEL_SERVICE_NAME: "cy-ecommerce-web-test",
    });

    expect(otlpExporterConstructorMock).toHaveBeenCalledWith({
      url: "http://localhost:4318/v1/traces",
    });
    expect(nodeSdkConstructorMock).toHaveBeenCalledTimes(1);
    expect(startMock).toHaveBeenCalledTimes(1);
  });

  it("keeps traces URL as-is when endpoint already ends with /v1/traces", () => {
    registerNodeInstrumentation({
      OTEL_EXPORTER_OTLP_ENDPOINT: "https://otel.example.com/v1/traces",
    });

    expect(otlpExporterConstructorMock).toHaveBeenCalledWith({
      url: "https://otel.example.com/v1/traces",
    });
    expect(nodeSdkConstructorMock).toHaveBeenCalledTimes(1);
    expect(startMock).toHaveBeenCalledTimes(1);
  });
});
