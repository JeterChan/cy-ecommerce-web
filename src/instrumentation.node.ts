import { NodeSDK } from "@opentelemetry/sdk-node";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
import { HttpInstrumentation } from "@opentelemetry/instrumentation-http";
import { PgInstrumentation } from "@opentelemetry/instrumentation-pg";
import { resourceFromAttributes } from "@opentelemetry/resources";
import { ATTR_SERVICE_NAME } from "@opentelemetry/semantic-conventions";

export function parseOtlpHeaders(raw?: string): Record<string, string> | undefined {
  if (!raw?.trim()) {
    return undefined;
  }

  const headers: Record<string, string> = {};
  for (const entry of raw.split(",")) {
    const eqIndex = entry.indexOf("=");
    if (eqIndex <= 0) {
      continue;
    }

    const key = entry.slice(0, eqIndex).trim();
    if (!key) {
      continue;
    }

    const rawValue = entry.slice(eqIndex + 1).trim();
    let value: string;
    try {
      value = decodeURIComponent(rawValue);
    } catch {
      value = rawValue;
    }

    headers[key] = value;
  }

  return Object.keys(headers).length > 0 ? headers : undefined;
}

export function registerNodeInstrumentation(env: Record<string, string | undefined> = process.env) {
  if (env.OTEL_SDK_DISABLED === "true") {
    return;
  }

  const baseEndpoint = env.OTEL_EXPORTER_OTLP_ENDPOINT?.trim();
  if (!baseEndpoint) {
    return;
  }

  const serviceName = env.OTEL_SERVICE_NAME || "cy-ecommerce-web";
  const tracesUrl = baseEndpoint.endsWith("/v1/traces")
    ? baseEndpoint
    : `${baseEndpoint.replace(/\/$/, "")}/v1/traces`;
  const headers = parseOtlpHeaders(env.OTEL_EXPORTER_OTLP_HEADERS);

  const sdk = new NodeSDK({
    resource: resourceFromAttributes({
      [ATTR_SERVICE_NAME]: serviceName,
    }),
    traceExporter: new OTLPTraceExporter(
      headers ? { url: tracesUrl, headers } : { url: tracesUrl },
    ),
    instrumentations: [
      new HttpInstrumentation(),
      new PgInstrumentation({
        enhancedDatabaseReporting: true,
      }),
    ],
  });

  sdk.start();
}
