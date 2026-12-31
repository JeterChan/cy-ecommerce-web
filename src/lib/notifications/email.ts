import nodemailer from "nodemailer";
import { logger } from "@/lib/logger";

export interface EmailPayload {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export interface SendEmailResult {
  delivered: boolean;
  mode: "smtp" | "log";
  messageId?: string;
}

export interface SendEmailOptions {
  env?: Record<string, string | undefined>;
}

export const SMTP_CONNECTION_TIMEOUT_MS = 8_000;
export const SMTP_GREETING_TIMEOUT_MS = 8_000;
export const SMTP_SOCKET_TIMEOUT_MS = 10_000;

export interface SmtpTransportOptions {
  host: string;
  port: number;
  secure: boolean;
  auth: { user: string; pass: string } | undefined;
  connectionTimeout: number;
  greetingTimeout: number;
  socketTimeout: number;
}

export function resolveSmtpTransportOptions(
  env: Record<string, string | undefined>,
): SmtpTransportOptions {
  const host = (env.SMTP_HOST ?? "").trim();
  const port = Number.parseInt(env.SMTP_PORT ?? "587", 10) || 587;
  const secure = env.SMTP_SECURE === "true" || port === 465;
  const user = (env.SMTP_USER ?? "").trim();
  const pass = (env.SMTP_PASS ?? "").trim();

  return {
    host,
    port,
    secure,
    auth: user ? { user, pass } : undefined,
    connectionTimeout: SMTP_CONNECTION_TIMEOUT_MS,
    greetingTimeout: SMTP_GREETING_TIMEOUT_MS,
    socketTimeout: SMTP_SOCKET_TIMEOUT_MS,
  };
}

export async function sendEmail(
  payload: EmailPayload,
  options: SendEmailOptions = {},
): Promise<SendEmailResult> {
  const env = options.env ?? process.env;
  const transportOptions = resolveSmtpTransportOptions(env);

  if (!transportOptions.host) {
    logger.info(
      {
        event: "notification.email_logged",
        to: payload.to,
        subject: payload.subject,
        preview: payload.text.slice(0, 300),
      },
      "SMTP_HOST not configured; email notification logged instead of sent",
    );
    return { delivered: false, mode: "log" };
  }

  const from = (env.SMTP_FROM ?? "駿英企業社 <noreply@junying.tw>").trim();

  const transporter = nodemailer.createTransport(transportOptions);

  const info = await transporter.sendMail({
    from,
    to: payload.to,
    subject: payload.subject,
    text: payload.text,
    html: payload.html,
  });

  logger.info(
    {
      event: "notification.email_sent",
      to: payload.to,
      subject: payload.subject,
      messageId: info.messageId,
    },
    "SMTP email notification sent",
  );

  return {
    delivered: true,
    mode: "smtp",
    messageId: info.messageId,
  };
}
