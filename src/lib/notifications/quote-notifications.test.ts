import { afterEach, describe, expect, it, vi } from "vitest";
import { sendEmail, type EmailPayload } from "@/lib/notifications/email";
import { sendOwnerLinePush } from "@/lib/notifications/line";
import {
  notifyQuoteAccepted,
  notifyQuoteQuoted,
  notifyQuoteSubmitted,
  type QuoteNotificationSnapshot,
} from "@/lib/notifications/quote-notifications";

const SAMPLE_QUOTE: QuoteNotificationSnapshot = {
  id: "11111111-2222-3333-4444-555555555555",
  quoteNumber: "QT-20261217-ABCDEF",
  shareToken: "share-token-xyz-123456",
  status: "submitted",
  companyName: "彰化測試股份有限公司",
  contactName: "王小明",
  phone: "0912-345-678",
  email: "buyer@example.com",
  itemCount: 3,
  totalAmount: 25600,
  validUntil: "2027-01-15",
  hasUnpricedItems: false,
};

describe("SMTP email & LINE owner notifications", () => {
  it("falls back to log mode when SMTP_HOST is not configured", async () => {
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

  it("skips LINE push when credentials are missing and sends proper payload when configured", async () => {
    const skipped = await sendOwnerLinePush("測試提醒", { env: {} });
    expect(skipped).toEqual({ delivered: false, mode: "skipped" });

    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => "{}",
    });

    const pushed = await sendOwnerLinePush("有新詢價單", {
      env: {
        LINE_CHANNEL_ACCESS_TOKEN: "line-secret-token",
        LINE_OWNER_USER_ID: "U1234567890abcdef",
      },
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    expect(pushed).toEqual({ delivered: true, mode: "line" });
    expect(mockFetch).toHaveBeenCalledWith(
      "https://api.line.me/v2/bot/message/push",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          Authorization: "Bearer line-secret-token",
          "Content-Type": "application/json",
        }),
      }),
    );
    const sentBody = JSON.parse(mockFetch.mock.calls[0][1].body as string);
    expect(sentBody).toEqual({
      to: "U1234567890abcdef",
      messages: [{ type: "text", text: "有新詢價單" }],
    });
  });

  it("dispatches customer receipt email, owner email, and owner LINE push on quote submitted", async () => {
    const sentEmails: EmailPayload[] = [];
    const sentLineMsgs: string[] = [];

    await notifyQuoteSubmitted(SAMPLE_QUOTE, {
      baseUrl: "https://shop.junying.tw",
      ownerEmail: "owner@junying.tw",
      sendEmailImpl: async (payload) => {
        sentEmails.push(payload);
        return { delivered: true, mode: "smtp" };
      },
      sendLineImpl: async (text) => {
        sentLineMsgs.push(text);
        return { delivered: true, mode: "line" };
      },
    });

    expect(sentEmails).toHaveLength(2);
    const customerMail = sentEmails.find((m) => m.to === "buyer@example.com");
    const ownerMail = sentEmails.find((m) => m.to === "owner@junying.tw");

    expect(customerMail?.subject).toContain("QT-20261217-ABCDEF");
    expect(customerMail?.text).toContain("https://shop.junying.tw/quotes/share-token-xyz-123456");
    expect(customerMail?.text).toContain("04-7624868");

    expect(ownerMail?.subject).toContain("新詢價單");
    expect(ownerMail?.text).toContain(
      "https://shop.junying.tw/admin/quotes/11111111-2222-3333-4444-555555555555",
    );

    expect(sentLineMsgs).toHaveLength(1);
    expect(sentLineMsgs[0]).toContain("QT-20261217-ABCDEF");
    expect(sentLineMsgs[0]).toContain("彰化測試股份有限公司");
  });

  it("dispatches formal quote email to customer when status becomes quoted", async () => {
    const sentEmails: EmailPayload[] = [];

    await notifyQuoteQuoted(
      { ...SAMPLE_QUOTE, status: "quoted" },
      {
        baseUrl: "https://shop.junying.tw",
        sendEmailImpl: async (payload) => {
          sentEmails.push(payload);
          return { delivered: true, mode: "smtp" };
        },
      },
    );

    expect(sentEmails).toHaveLength(1);
    expect(sentEmails[0].to).toBe("buyer@example.com");
    expect(sentEmails[0].subject).toContain("正式報價單");
    expect(sentEmails[0].text).toContain("25,600");
    expect(sentEmails[0].text).toContain("2027-01-15");
    expect(sentEmails[0].text).toContain("https://shop.junying.tw/quotes/share-token-xyz-123456");
  });

  it("dispatches customer order confirmation email and owner email + LINE push on accepted", async () => {
    const sentEmails: EmailPayload[] = [];
    const sentLineMsgs: string[] = [];

    await notifyQuoteAccepted(
      { ...SAMPLE_QUOTE, status: "accepted" },
      {
        baseUrl: "https://shop.junying.tw",
        ownerEmail: "owner@junying.tw",
        sendEmailImpl: async (payload) => {
          sentEmails.push(payload);
          return { delivered: true, mode: "smtp" };
        },
        sendLineImpl: async (text) => {
          sentLineMsgs.push(text);
          return { delivered: true, mode: "line" };
        },
      },
    );

    expect(sentEmails).toHaveLength(2);
    const customerMail = sentEmails.find((m) => m.to === "buyer@example.com");
    const ownerMail = sentEmails.find((m) => m.to === "owner@junying.tw");

    expect(customerMail?.subject).toContain("訂購單");
    expect(customerMail?.text).toContain("已確認成立");
    expect(ownerMail?.subject).toContain("客戶已確認");
    expect(sentLineMsgs).toHaveLength(1);
    expect(sentLineMsgs[0]).toContain("客戶已確認報價單");
  });

  it("sends only customer email when includeOwnerNotifications is false on accepted", async () => {
    const sentEmails: EmailPayload[] = [];
    const sentLineMsgs: string[] = [];

    await notifyQuoteAccepted(
      { ...SAMPLE_QUOTE, status: "accepted" },
      {
        baseUrl: "https://shop.junying.tw",
        ownerEmail: "owner@junying.tw",
        includeOwnerNotifications: false,
        sendEmailImpl: async (payload) => {
          sentEmails.push(payload);
          return { delivered: true, mode: "smtp" };
        },
        sendLineImpl: async (text) => {
          sentLineMsgs.push(text);
          return { delivered: true, mode: "line" };
        },
      },
    );

    expect(sentEmails).toHaveLength(1);
    expect(sentEmails[0].to).toBe("buyer@example.com");
    expect(sentEmails[0].subject).toContain("訂購單");
    expect(sentLineMsgs).toHaveLength(0);
  });

  it("never throws even when both email and LINE transports fail", async () => {
    const failingEmail = async () => {
      throw new Error("SMTP connection timeout");
    };
    const failingLine = async () => {
      throw new Error("LINE API 500");
    };

    await expect(
      notifyQuoteSubmitted(SAMPLE_QUOTE, {
        baseUrl: "https://shop.junying.tw",
        ownerEmail: "owner@junying.tw",
        sendEmailImpl: failingEmail,
        sendLineImpl: failingLine,
      }),
    ).resolves.toBeUndefined();

    await expect(
      notifyQuoteQuoted(
        { ...SAMPLE_QUOTE, status: "quoted" },
        {
          baseUrl: "https://shop.junying.tw",
          sendEmailImpl: failingEmail,
        },
      ),
    ).resolves.toBeUndefined();

    await expect(
      notifyQuoteAccepted(
        { ...SAMPLE_QUOTE, status: "accepted" },
        {
          baseUrl: "https://shop.junying.tw",
          ownerEmail: "owner@junying.tw",
          sendEmailImpl: failingEmail,
          sendLineImpl: failingLine,
        },
      ),
    ).resolves.toBeUndefined();
  });

  it("handles LINE API non-2xx responses, partial credentials, blank emails, and baseUrl trailing slashes", async () => {
    // Partial LINE credentials should skip
    const partialSkipped = await sendOwnerLinePush("test", {
      env: { LINE_CHANNEL_ACCESS_TOKEN: "token-only" },
    });
    expect(partialSkipped).toEqual({ delivered: false, mode: "skipped" });

    // Non-2xx LINE API response throws informative error
    const errorFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 400,
      text: async () => '{"message":"Invalid userId"}',
    });
    await expect(
      sendOwnerLinePush("test", {
        env: {
          LINE_CHANNEL_ACCESS_TOKEN: "token",
          LINE_OWNER_USER_ID: "U-bad",
        },
        fetchImpl: errorFetch as unknown as typeof fetch,
      }),
    ).rejects.toThrow("LINE Messaging API push failed (400)");

    // Blank SMTP_HOST whitespace falls back to log mode
    const blankSmtp = await sendEmail(
      { to: "a@b.com", subject: "s", text: "t" },
      { env: { SMTP_HOST: "   " } },
    );
    expect(blankSmtp).toEqual({ delivered: false, mode: "log" });

    // notifyQuoteQuoted skips when customer email is blank
    const sentEmails: EmailPayload[] = [];
    await notifyQuoteQuoted(
      { ...SAMPLE_QUOTE, status: "quoted", email: "   " },
      {
        baseUrl: "https://shop.junying.tw///",
        sendEmailImpl: async (payload) => {
          sentEmails.push(payload);
          return { delivered: true, mode: "smtp" };
        },
      },
    );
    expect(sentEmails).toHaveLength(0);

    // Trailing slash normalized & unpriced notice included when company/phone omitted
    const sentLineMsgs: string[] = [];
    await notifyQuoteSubmitted(
      {
        ...SAMPLE_QUOTE,
        companyName: "",
        phone: "",
        email: "",
        hasUnpricedItems: true,
      },
      {
        baseUrl: "https://shop.junying.tw///",
        ownerEmail: "owner@junying.tw",
        sendEmailImpl: async (payload) => {
          sentEmails.push(payload);
          return { delivered: true, mode: "smtp" };
        },
        sendLineImpl: async (text) => {
          sentLineMsgs.push(text);
          return { delivered: true, mode: "line" };
        },
      },
    );
    expect(sentEmails).toHaveLength(1);
    expect(sentEmails[0].text).toContain("含待補價品項");
    expect(sentEmails[0].text).toContain(
      "https://shop.junying.tw/admin/quotes/11111111-2222-3333-4444-555555555555",
    );
    expect(sentLineMsgs[0]).toContain("客戶：王小明\n");
  });

  describe("dynamic LINE official ID in email footer", () => {
    const originalLineOaId = process.env.NEXT_PUBLIC_LINE_OA_ID;

    afterEach(() => {
      if (originalLineOaId === undefined) {
        delete process.env.NEXT_PUBLIC_LINE_OA_ID;
      } else {
        process.env.NEXT_PUBLIC_LINE_OA_ID = originalLineOaId;
      }
    });

    it("uses NEXT_PUBLIC_LINE_OA_ID across submitted, quoted, and accepted customer emails", async () => {
      process.env.NEXT_PUBLIC_LINE_OA_ID = "@staging_test";
      const sentEmails: EmailPayload[] = [];
      const sendEmailImpl = async (payload: EmailPayload) => {
        sentEmails.push(payload);
        return { delivered: true, mode: "smtp" as const };
      };
      const sendLineImpl = async () => ({ delivered: false, mode: "skipped" as const });

      await notifyQuoteSubmitted(SAMPLE_QUOTE, {
        baseUrl: "https://staging.junying.tw",
        sendEmailImpl,
        sendLineImpl,
      });
      await notifyQuoteQuoted(
        { ...SAMPLE_QUOTE, status: "quoted" },
        {
          baseUrl: "https://staging.junying.tw",
          sendEmailImpl,
        },
      );
      await notifyQuoteAccepted(
        { ...SAMPLE_QUOTE, status: "accepted" },
        {
          baseUrl: "https://staging.junying.tw",
          sendEmailImpl,
          sendLineImpl,
        },
      );

      expect(sentEmails).toHaveLength(3);
      for (const mail of sentEmails) {
        expect(mail.text).toContain("LINE 官方帳號：@staging_test");
      }
    });

    it("falls back to @066bmnnh when NEXT_PUBLIC_LINE_OA_ID is unset or whitespace only", async () => {
      delete process.env.NEXT_PUBLIC_LINE_OA_ID;
      const sentEmails: EmailPayload[] = [];
      const sendEmailImpl = async (payload: EmailPayload) => {
        sentEmails.push(payload);
        return { delivered: true, mode: "smtp" as const };
      };
      const sendLineImpl = async () => ({ delivered: false, mode: "skipped" as const });

      await notifyQuoteSubmitted(SAMPLE_QUOTE, {
        baseUrl: "https://shop.junying.tw",
        sendEmailImpl,
        sendLineImpl,
      });

      process.env.NEXT_PUBLIC_LINE_OA_ID = "   ";
      await notifyQuoteQuoted(
        { ...SAMPLE_QUOTE, status: "quoted" },
        {
          baseUrl: "https://shop.junying.tw",
          sendEmailImpl,
        },
      );
      await notifyQuoteAccepted(
        { ...SAMPLE_QUOTE, status: "accepted" },
        {
          baseUrl: "https://shop.junying.tw",
          sendEmailImpl,
          sendLineImpl,
        },
      );

      expect(sentEmails).toHaveLength(3);
      for (const mail of sentEmails) {
        expect(mail.text).toContain("LINE 官方帳號：@066bmnnh");
      }
    });
  });
});
