import { describe, expect, it } from "vitest";
import {
  resolveSmtpTransportOptions,
  sendEmail,
  SMTP_CONNECTION_TIMEOUT_MS,
  SMTP_GREETING_TIMEOUT_MS,
  SMTP_SOCKET_TIMEOUT_MS,
} from "@/lib/notifications/email";

describe("resolveSmtpTransportOptions", () => {
  it("parses SMTP env vars and applies default timeouts", () => {
    const options = resolveSmtpTransportOptions({
      SMTP_HOST: "  smtp.gmail.com  ",
      SMTP_PORT: "587",
      SMTP_SECURE: "false",
      SMTP_USER: "  noreply@junying.tw ",
      SMTP_PASS: " secret-app-pass ",
    });

    expect(options).toEqual({
      host: "smtp.gmail.com",
      port: 587,
      secure: false,
      auth: { user: "noreply@junying.tw", pass: "secret-app-pass" },
      connectionTimeout: SMTP_CONNECTION_TIMEOUT_MS,
      greetingTimeout: SMTP_GREETING_TIMEOUT_MS,
      socketTimeout: SMTP_SOCKET_TIMEOUT_MS,
    });
    expect(SMTP_CONNECTION_TIMEOUT_MS).toBe(8_000);
    expect(SMTP_GREETING_TIMEOUT_MS).toBe(8_000);
    expect(SMTP_SOCKET_TIMEOUT_MS).toBe(10_000);
  });

  it("enables secure automatically for port 465 and omits auth when user is empty", () => {
    const options = resolveSmtpTransportOptions({
      SMTP_HOST: "smtp.example.com",
      SMTP_PORT: "465",
      SMTP_SECURE: "false",
      SMTP_USER: "   ",
      SMTP_PASS: "ignored",
    });

    expect(options).toEqual({
      host: "smtp.example.com",
      port: 465,
      secure: true,
      auth: undefined,
      connectionTimeout: 8_000,
      greetingTimeout: 8_000,
      socketTimeout: 10_000,
    });
  });

  it("respects explicit SMTP_SECURE=true on non-465 ports and defaults invalid port to 587", () => {
    const options = resolveSmtpTransportOptions({
      SMTP_HOST: "smtp.example.com",
      SMTP_PORT: "invalid",
      SMTP_SECURE: "true",
    });

    expect(options.port).toBe(587);
    expect(options.secure).toBe(true);
    expect(options.auth).toBeUndefined();
    expect(options.connectionTimeout).toBe(8_000);
    expect(options.greetingTimeout).toBe(8_000);
    expect(options.socketTimeout).toBe(10_000);
  });
});

describe("sendEmail", () => {
  it("silently degrades to log mode when SMTP_HOST is not configured", async () => {
    const result = await sendEmail(
      {
        to: "buyer@example.com",
        subject: "測試主旨",
        text: "測試內容",
      },
      { env: {} },
    );
    expect(result).toEqual({ delivered: false, mode: "log" });
  });
});
