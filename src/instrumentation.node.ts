import { NodeSDK } from "@opentelemetry/sdk-node";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
import { HttpInstrumentation } from "@opentelemetry/instrumentation-http";
import { PgInstrumentation } from "@opentelemetry/instrumentation-pg";
import { resourceFromAttributes } from "@opentelemetry/resources";
import { ATTR_SERVICE_NAME } from "@opentelemetry/semantic-conventions";

export function registerNodeInstrumentation(
  env: Record<string, string | undefined> = process.env,
) {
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

  const sdk = new NodeSDK({
    resource: resourceFromAttributes({
      [ATTR_SERVICE_NAME]: serviceName,
    }),
    traceExporter: new OTLPTraceExporter({
      url: tracesUrl,
    }),
    instrumentations: [
      new HttpInstrumentation(),
      new PgInstrumentation({
        enhancedDatabaseReporting: true,
      }),
    ],
  });

  sdk.start();
}
