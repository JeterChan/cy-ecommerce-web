import { COMPANY_INFO } from "@/lib/company";
import { logger } from "@/lib/logger";
import { sendEmail, type EmailPayload, type SendEmailResult } from "@/lib/notifications/email";
import { sendOwnerLinePush, type LinePushResult } from "@/lib/notifications/line";
import type { QuoteStatus } from "@/lib/quotes";

export interface QuoteNotificationSnapshot {
  id: string;
  quoteNumber: string;
  shareToken: string;
  status: QuoteStatus;
  companyName: string;
  contactName: string;
  phone: string;
  email: string;
  itemCount: number;
  totalAmount: number;
  validUntil: string | null;
  hasUnpricedItems: boolean;
}

export interface QuoteNotificationOptions {
  baseUrl?: string;
  ownerEmail?: string;
  includeOwnerNotifications?: boolean;
  sendEmailImpl?: (payload: EmailPayload) => Promise<SendEmailResult>;
  sendLineImpl?: (text: string) => Promise<LinePushResult>;
}

function buildCompanyFooter(): string {
  const lineOfficialId = (process.env.NEXT_PUBLIC_LINE_OA_ID ?? "").trim() || "@066bmnnh";
  return [
    "---",
    COMPANY_INFO.name,
    `TEL：${COMPANY_INFO.phones.join("、")}｜FAX：${COMPANY_INFO.fax}`,
    `地址：${COMPANY_INFO.address}`,
    `LINE 官方帳號：${lineOfficialId}`,
  ].join("\n");
}

function resolveBaseUrl(override?: string): string {
  const raw = (override ?? process.env.APP_BASE_URL ?? "http://localhost:3000").trim();
  return raw.replace(/\/+$/, "");
}

function resolveOwnerEmail(override?: string): string {
  return (override ?? process.env.OWNER_NOTIFY_EMAIL ?? "").trim();
}

function customerLabel(quote: QuoteNotificationSnapshot): string {
  return quote.companyName ? `${quote.companyName}（${quote.contactName}）` : quote.contactName;
}

async function safeEmail(
  fn: (payload: EmailPayload) => Promise<SendEmailResult>,
  payload: EmailPayload,
  event: string,
  quoteNumber: string,
): Promise<void> {
  try {
    await fn(payload);
  } catch (err) {
    logger.error(
      { err, event, quoteNumber, to: payload.to },
      "Email notification failed (non-blocking)",
    );
  }
}

async function safeLine(
  fn: (text: string) => Promise<LinePushResult>,
  text: string,
  event: string,
  quoteNumber: string,
): Promise<void> {
  try {
    await fn(text);
  } catch (err) {
    logger.error({ err, event, quoteNumber }, "LINE owner push notification failed (non-blocking)");
  }
}

export async function notifyQuoteSubmitted(
  quote: QuoteNotificationSnapshot,
  options: QuoteNotificationOptions = {},
): Promise<void> {
  const baseUrl = resolveBaseUrl(options.baseUrl);
  const ownerEmail = resolveOwnerEmail(options.ownerEmail);
  const emailFn = options.sendEmailImpl ?? ((p) => sendEmail(p));
  const lineFn = options.sendLineImpl ?? ((t) => sendOwnerLinePush(t));

  const publicUrl = `${baseUrl}/quotes/${quote.shareToken}`;
  const adminUrl = `${baseUrl}/admin/quotes/${quote.id}`;
  const amountText = `NT$ ${quote.totalAmount.toLocaleString()}${
    quote.hasUnpricedItems ? "（含待補價品項，以正式報價為準）" : ""
  }`;

  const tasks: Promise<void>[] = [];

  if (quote.email.trim()) {
    tasks.push(
      safeEmail(
        emailFn,
        {
          to: quote.email.trim(),
          subject: `【駿英企業社】已收到您的詢價單 ${quote.quoteNumber}`,
          text: [
            `${quote.contactName} 您好：`,
            "",
            `我們已收到您的詢價單（單號：${quote.quoteNumber}），共 ${quote.itemCount} 項商品，預估金額 ${amountText}。`,
            "業主確認庫存、未標價品項與運費後，將寄發正式報價單通知您。",
            "",
            "您隨時可透過以下專屬連結查看最新進度、列印或另存 PDF：",
            publicUrl,
            "",
            buildCompanyFooter(),
          ].join("\n"),
        },
        "notification.quote_submitted_customer_failed",
        quote.quoteNumber,
      ),
    );
  }

  if (ownerEmail) {
    tasks.push(
      safeEmail(
        emailFn,
        {
          to: ownerEmail,
          subject: `【新詢價單提醒】${quote.quoteNumber} - ${customerLabel(quote)}`,
          text: [
            `收到新的客戶詢價單：`,
            `單號：${quote.quoteNumber}`,
            `客戶：${customerLabel(quote)}`,
            `聯絡電話：${quote.phone || "（見後台市話欄位）"}`,
            `E-mail：${quote.email || "—"}`,
            `品項數：${quote.itemCount} 項`,
            `預估金額：${amountText}`,
            "",
            `前往後台報價：${adminUrl}`,
          ].join("\n"),
        },
        "notification.quote_submitted_owner_failed",
        quote.quoteNumber,
      ),
    );
  }

  tasks.push(
    safeLine(
      lineFn,
      [
        `【新詢價單】${quote.quoteNumber}`,
        `客戶：${customerLabel(quote)}`,
        `品項：${quote.itemCount} 項｜預估 ${amountText}`,
        `後台處理：${adminUrl}`,
      ].join("\n"),
      "notification.quote_submitted_line_failed",
      quote.quoteNumber,
    ),
  );

  await Promise.all(tasks);
}

export async function notifyQuoteQuoted(
  quote: QuoteNotificationSnapshot,
  options: QuoteNotificationOptions = {},
): Promise<void> {
  if (!quote.email.trim()) return;

  const baseUrl = resolveBaseUrl(options.baseUrl);
  const emailFn = options.sendEmailImpl ?? ((p) => sendEmail(p));
  const publicUrl = `${baseUrl}/quotes/${quote.shareToken}`;

  await safeEmail(
    emailFn,
    {
      to: quote.email.trim(),
      subject: `【駿英企業社】正式報價單已出爐 ${quote.quoteNumber}`,
      text: [
        `${quote.contactName} 您好：`,
        "",
        `您的詢價單（單號：${quote.quoteNumber}）已完成正式報價。`,
        `正式報價總計：NT$ ${quote.totalAmount.toLocaleString()}`,
        quote.validUntil ? `報價有效期限：${quote.validUntil}` : "",
        "",
        "請點擊以下連結核對明細、列印／另存 PDF，確認無誤後即可直接點選「確認此報價單」：",
        publicUrl,
        "",
        buildCompanyFooter(),
      ]
        .filter((line) => line !== undefined)
        .join("\n"),
    },
    "notification.quote_quoted_customer_failed",
    quote.quoteNumber,
  );
}

export async function notifyQuoteAccepted(
  quote: QuoteNotificationSnapshot,
  options: QuoteNotificationOptions = {},
): Promise<void> {
  const baseUrl = resolveBaseUrl(options.baseUrl);
  const ownerEmail = resolveOwnerEmail(options.ownerEmail);
  const includeOwnerNotifications = options.includeOwnerNotifications !== false;
  const emailFn = options.sendEmailImpl ?? ((p) => sendEmail(p));
  const lineFn = options.sendLineImpl ?? ((t) => sendOwnerLinePush(t));

  const publicUrl = `${baseUrl}/quotes/${quote.shareToken}`;
  const adminUrl = `${baseUrl}/admin/quotes/${quote.id}`;

  const tasks: Promise<void>[] = [];

  if (quote.email.trim()) {
    tasks.push(
      safeEmail(
        emailFn,
        {
          to: quote.email.trim(),
          subject: `【駿英企業社】訂購單 ${quote.quoteNumber} 已確認成立`,
          text: [
            `${quote.contactName} 您好：`,
            "",
            `您的駿英企業社訂購單（單號：${quote.quoteNumber}）已確認成立，總金額 NT$ ${quote.totalAmount.toLocaleString()}。`,
            "我們將盡速為您安排備貨、訂製與出貨。",
            "",
            "您可隨時開啟以下連結列印或另存正式訂購單 PDF 留存：",
            publicUrl,
            "",
            buildCompanyFooter(),
          ].join("\n"),
        },
        "notification.quote_accepted_customer_failed",
        quote.quoteNumber,
      ),
    );
  }

  if (includeOwnerNotifications && ownerEmail) {
    tasks.push(
      safeEmail(
        emailFn,
        {
          to: ownerEmail,
          subject: `【客戶已確認報價單】${quote.quoteNumber} - ${customerLabel(quote)}`,
          text: [
            `客戶已完成報價單確認，請安排出貨或製作：`,
            `單號：${quote.quoteNumber}`,
            `客戶：${customerLabel(quote)}`,
            `確認金額：NT$ ${quote.totalAmount.toLocaleString()}`,
            "",
            `檢視後台單據：${adminUrl}`,
          ].join("\n"),
        },
        "notification.quote_accepted_owner_failed",
        quote.quoteNumber,
      ),
    );
  }

  if (includeOwnerNotifications) {
    tasks.push(
      safeLine(
        lineFn,
        [
          `【客戶已確認報價單】${quote.quoteNumber}`,
          `客戶：${customerLabel(quote)}`,
          `金額：NT$ ${quote.totalAmount.toLocaleString()}`,
          `請安排備貨／製作：${adminUrl}`,
        ].join("\n"),
        "notification.quote_accepted_line_failed",
        quote.quoteNumber,
      ),
    );
  }

  await Promise.all(tasks);
}
