import { beforeEach, describe, expect, it, vi } from "vitest";

const { startMock, nodeSdkConstructorMock, otlpExporterConstructorMock } = vi.hoisted(() => {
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

import { parseOtlpHeaders, registerNodeInstrumentation } from "./instrumentation.node";

describe("parseOtlpHeaders", () => {
  it("returns undefined for unset or whitespace-only values", () => {
    expect(parseOtlpHeaders(undefined)).toBeUndefined();
    expect(parseOtlpHeaders("")).toBeUndefined();
    expect(parseOtlpHeaders("   \t  ")).toBeUndefined();
  });

  it("decodes percent-encoded Basic Auth values and preserves trailing Base64 padding", () => {
    expect(parseOtlpHeaders("Authorization=Basic%20dXNlcjpwYXNz==")).toEqual({
      Authorization: "Basic dXNlcjpwYXNz==",
    });
  });

  it("parses multiple comma-separated headers and trims keys and values", () => {
    expect(parseOtlpHeaders(" Authorization = Basic abc , X-Scope-OrgID = tenant-1 ")).toEqual({
      Authorization: "Basic abc",
      "X-Scope-OrgID": "tenant-1",
    });
  });

  it("skips malformed entries without '=' or with empty keys", () => {
    expect(parseOtlpHeaders("invalid,=empty-key,   =blank-key,X-Valid=ok,")).toEqual({
      "X-Valid": "ok",
    });
  });

  it("returns undefined when all entries are malformed", () => {
    expect(parseOtlpHeaders("no-equals,=missing-key, ,")).toBeUndefined();
  });

  it("falls back to raw value when percent-decoding fails", () => {
    expect(parseOtlpHeaders("X-Bad=%E0%A4%A")).toEqual({
      "X-Bad": "%E0%A4%A",
    });
  });
});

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

  it("forwards decoded Basic Auth and multiple headers to OTLPTraceExporter", () => {
    registerNodeInstrumentation({
      OTEL_EXPORTER_OTLP_ENDPOINT: "https://otlp-gateway.grafana.net/otlp",
      OTEL_EXPORTER_OTLP_HEADERS:
        "Authorization=Basic%20dXNlcjpwYXNz==,X-Scope-OrgID=tenant-1,malformed",
    });

    expect(otlpExporterConstructorMock).toHaveBeenCalledWith({
      url: "https://otlp-gateway.grafana.net/otlp/v1/traces",
      headers: {
        Authorization: "Basic dXNlcjpwYXNz==",
        "X-Scope-OrgID": "tenant-1",
      },
    });
    expect(nodeSdkConstructorMock).toHaveBeenCalledTimes(1);
    expect(startMock).toHaveBeenCalledTimes(1);
  });

  it("omits headers option when OTEL_EXPORTER_OTLP_HEADERS is blank or has no valid entries", () => {
    registerNodeInstrumentation({
      OTEL_EXPORTER_OTLP_ENDPOINT: "https://otel.example.com",
      OTEL_EXPORTER_OTLP_HEADERS: "   ",
    });

    expect(otlpExporterConstructorMock).toHaveBeenLastCalledWith({
      url: "https://otel.example.com/v1/traces",
    });
    expect(otlpExporterConstructorMock.mock.lastCall?.[0]).not.toHaveProperty("headers");

    registerNodeInstrumentation({
      OTEL_EXPORTER_OTLP_ENDPOINT: "https://otel.example.com",
      OTEL_EXPORTER_OTLP_HEADERS: "invalid,=empty",
    });

    expect(otlpExporterConstructorMock).toHaveBeenLastCalledWith({
      url: "https://otel.example.com/v1/traces",
    });
    expect(otlpExporterConstructorMock.mock.lastCall?.[0]).not.toHaveProperty("headers");
  });
});
