import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { products, productVariants } from "@/db/schema";
import * as quoteNotifications from "@/lib/notifications/quote-notifications";
import { createSubmittedQuote } from "@/lib/quotes";
import { GET, PATCH } from "@/app/api/admin/quotes/[id]/route";
import {
  createAdminSessionCookieHeader,
  createJsonRequest,
  getTestDb,
  resetAllTestTables,
} from "@/test-utils/integration-db";

const MISSING_UUID = "00000000-0000-0000-0000-000000000000";

describe("GET & PATCH /api/admin/quotes/[id]", () => {
  const db = getTestDb();

  beforeEach(async () => {
    await resetAllTestTables(db);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns 401 for unauthenticated GET and PATCH requests", async () => {
    const getRes = await GET(
      createJsonRequest(`http://localhost:3000/api/admin/quotes/${MISSING_UUID}`),
      { params: Promise.resolve({ id: MISSING_UUID }) },
    );
    expect(getRes.status).toBe(401);

    const patchRes = await PATCH(
      createJsonRequest(`http://localhost:3000/api/admin/quotes/${MISSING_UUID}`, {
        method: "PATCH",
        body: { internalNotes: "unauthorized" },
      }),
      { params: Promise.resolve({ id: MISSING_UUID }) },
    );
    expect(patchRes.status).toBe(401);
  });

  it("retrieves quote detail with internalNotes, triggers notifyQuoteQuoted only when quoting, and maps 400/404/409 errors", async () => {
    const notifySpy = vi
      .spyOn(quoteNotifications, "notifyQuoteQuoted")
      .mockResolvedValue(undefined);

    const [prod] = await db
      .insert(products)
      .values({ slug: "adm-q-detail", name: "客製琉璃獎盃", isActive: true })
      .returning();
    const [vUnpriced] = await db
      .insert(productVariants)
      .values({
        productId: prod.id,
        skuCode: "ADMQ-UNP",
        salePrice: null,
        isDiscountEligible: true,
        status: "active",
      })
      .returning();

    const created = await createSubmittedQuote(db, {
      customerType: "company",
      companyName: "卓越科技",
      contactName: "鄭總",
      phone: "0912-555-666",
      email: "cheng@excel.tw",
      shippingAddress: "新竹市東區測試路 88 號",
      items: [{ variantId: vUnpriced.id, quantity: 5 }],
    });

    const cookie = createAdminSessionCookieHeader();

    // GET missing -> 404
    const missingGet = await GET(
      createJsonRequest(`http://localhost:3000/api/admin/quotes/${MISSING_UUID}`, { cookie }),
      { params: Promise.resolve({ id: MISSING_UUID }) },
    );
    expect(missingGet.status).toBe(404);

    // GET existing -> 200 with internalNotes
    const detailRes = await GET(
      createJsonRequest(`http://localhost:3000/api/admin/quotes/${created.id}`, { cookie }),
      { params: Promise.resolve({ id: created.id }) },
    );
    expect(detailRes.status).toBe(200);
    const detail = await detailRes.json();
    expect(detail.id).toBe(created.id);
    expect("internalNotes" in detail).toBe(true);
    const itemId = detail.items[0].id as string;

    // PATCH invalid JSON -> 400
    const badJson = await PATCH(
      createJsonRequest(`http://localhost:3000/api/admin/quotes/${created.id}`, {
        method: "PATCH",
        cookie,
        rawBody: "{bad",
      }),
      { params: Promise.resolve({ id: created.id }) },
    );
    expect(badJson.status).toBe(400);

    // PATCH missing ID -> 404
    const missingPatch = await PATCH(
      createJsonRequest(`http://localhost:3000/api/admin/quotes/${MISSING_UUID}`, {
        method: "PATCH",
        cookie,
        body: { internalNotes: "test" },
      }),
      { params: Promise.resolve({ id: MISSING_UUID }) },
    );
    expect(missingPatch.status).toBe(404);

    // PATCH draft/notes save without status='quoted' -> 200, NO notification sent
    const draftRes = await PATCH(
      createJsonRequest(`http://localhost:3000/api/admin/quotes/${created.id}`, {
        method: "PATCH",
        cookie,
        body: { internalNotes: "等待工廠確認刻字成本" },
      }),
      { params: Promise.resolve({ id: created.id }) },
    );
    expect(draftRes.status).toBe(200);
    expect(notifySpy).not.toHaveBeenCalled();

    // PATCH status='quoted' while still unpriced -> 400
    const unpricedQuoteRes = await PATCH(
      createJsonRequest(`http://localhost:3000/api/admin/quotes/${created.id}`, {
        method: "PATCH",
        cookie,
        body: { status: "quoted" },
      }),
      { params: Promise.resolve({ id: created.id }) },
    );
    expect(unpricedQuoteRes.status).toBe(400);
    expect(notifySpy).not.toHaveBeenCalled();

    // PATCH fill unitPrice + status='quoted' -> 200, triggers notifyQuoteQuoted once
    const quotedRes = await PATCH(
      createJsonRequest(`http://localhost:3000/api/admin/quotes/${created.id}`, {
        method: "PATCH",
        cookie,
        body: {
          status: "quoted",
          shippingFee: 200,
          items: [{ id: itemId, unitPrice: 1200, addonFee: 100 }],
        },
      }),
      { params: Promise.resolve({ id: created.id }) },
    );
    expect(quotedRes.status).toBe(200);
    const quoted = await quotedRes.json();
    expect(quoted.status).toBe("quoted");
    expect(quoted.totalAmount).toBe(6300); // 5*1200 + 100 + 200
    expect(notifySpy).toHaveBeenCalledTimes(1);

    // Transition to accepted, then attempt invalid revert to submitted -> 409
    const acceptedRes = await PATCH(
      createJsonRequest(`http://localhost:3000/api/admin/quotes/${created.id}`, {
        method: "PATCH",
        cookie,
        body: { status: "accepted" },
      }),
      { params: Promise.resolve({ id: created.id }) },
    );
    expect(acceptedRes.status).toBe(200);

    const conflictRes = await PATCH(
      createJsonRequest(`http://localhost:3000/api/admin/quotes/${created.id}`, {
        method: "PATCH",
        cookie,
        body: { status: "submitted" },
      }),
      { params: Promise.resolve({ id: created.id }) },
    );
    expect(conflictRes.status).toBe(409);
  });

  it("preserves manual discountRateOverride on partial PATCH, sends quoted email only on first quote or explicit resend, and notifies only customer on staff-accepted transition", async () => {
    const quotedNotifySpy = vi
      .spyOn(quoteNotifications, "notifyQuoteQuoted")
      .mockResolvedValue(undefined);
    const acceptedNotifySpy = vi
      .spyOn(quoteNotifications, "notifyQuoteAccepted")
      .mockResolvedValue(undefined);

    const [prod] = await db
      .insert(products)
      .values({ slug: "adm-q-notify-rules", name: "通知規則測試商品", isActive: true })
      .returning();
    const [variant] = await db
      .insert(productVariants)
      .values({
        productId: prod.id,
        skuCode: "ADMQ-NTF-01",
        salePrice: "5000.00",
        isDiscountEligible: true,
        status: "active",
      })
      .returning();

    const created = await createSubmittedQuote(db, {
      customerType: "company",
      companyName: "誠信企業",
      contactName: "林經理",
      phone: "0988-111-222",
      email: "lin@chengxin.tw",
      shippingAddress: "台中市西區公益路 100 號",
      items: [{ variantId: variant.id, quantity: 2 }],
    });

    const cookie = createAdminSessionCookieHeader();

    // First transition submitted -> quoted with manual discountRateOverride 0.85
    const firstQuotedRes = await PATCH(
      createJsonRequest(`http://localhost:3000/api/admin/quotes/${created.id}`, {
        method: "PATCH",
        cookie,
        body: {
          status: "quoted",
          discountRateOverride: 0.85,
          shippingFee: 250,
          extraFee: 50,
        },
      }),
      { params: Promise.resolve({ id: created.id }) },
    );
    expect(firstQuotedRes.status).toBe(200);
    const firstQuoted = await firstQuotedRes.json();
    expect(firstQuoted.discountRateOverride).toBe(0.85);
    expect(firstQuoted.discountRate).toBe(0.85);
    expect(firstQuoted.discountAmount).toBe(1500);
    expect(firstQuoted.totalAmount).toBe(8800);
    expect(quotedNotifySpy).toHaveBeenCalledTimes(1);

    // Already quoted, routine save without sendQuoteNotification: true -> NO email
    const routineRes = await PATCH(
      createJsonRequest(`http://localhost:3000/api/admin/quotes/${created.id}`, {
        method: "PATCH",
        cookie,
        body: { status: "quoted", internalNotes: "只改內部備註" },
      }),
      { params: Promise.resolve({ id: created.id }) },
    );
    expect(routineRes.status).toBe(200);
    const routine = await routineRes.json();
    expect(routine.discountRateOverride).toBe(0.85);
    expect(routine.discountAmount).toBe(1500);
    expect(routine.totalAmount).toBe(8800);
    expect(quotedNotifySpy).toHaveBeenCalledTimes(1);

    // Partial PATCH with only internalNotes -> preserves override and does NOT send email
    const partialRes = await PATCH(
      createJsonRequest(`http://localhost:3000/api/admin/quotes/${created.id}`, {
        method: "PATCH",
        cookie,
        body: { internalNotes: "再次局部修改備註" },
      }),
      { params: Promise.resolve({ id: created.id }) },
    );
    expect(partialRes.status).toBe(200);
    const partial = await partialRes.json();
    expect(partial.discountRateOverride).toBe(0.85);
    expect(partial.discountRate).toBe(0.85);
    expect(partial.discountAmount).toBe(1500);
    expect(partial.totalAmount).toBe(8800);
    expect(quotedNotifySpy).toHaveBeenCalledTimes(1);

    // Already quoted with explicit sendQuoteNotification: true -> DOES send email
    const resendRes = await PATCH(
      createJsonRequest(`http://localhost:3000/api/admin/quotes/${created.id}`, {
        method: "PATCH",
        cookie,
        body: { status: "quoted", sendQuoteNotification: true },
      }),
      { params: Promise.resolve({ id: created.id }) },
    );
    expect(resendRes.status).toBe(200);
    expect(quotedNotifySpy).toHaveBeenCalledTimes(2);

    // Transition quoted -> accepted -> calls notifyQuoteAccepted with includeOwnerNotifications: false
    const acceptedRes = await PATCH(
      createJsonRequest(`http://localhost:3000/api/admin/quotes/${created.id}`, {
        method: "PATCH",
        cookie,
        body: { status: "accepted" },
      }),
      { params: Promise.resolve({ id: created.id }) },
    );
    expect(acceptedRes.status).toBe(200);
    expect(acceptedNotifySpy).toHaveBeenCalledTimes(1);
    expect(acceptedNotifySpy).toHaveBeenCalledWith(
      expect.objectContaining({
        id: created.id,
        status: "accepted",
      }),
      expect.objectContaining({
        includeOwnerNotifications: false,
      }),
    );

    // Updating internalNotes on already-accepted quote -> does NOT call notifyQuoteAccepted again
    const acceptedNotesRes = await PATCH(
      createJsonRequest(`http://localhost:3000/api/admin/quotes/${created.id}`, {
        method: "PATCH",
        cookie,
        body: { internalNotes: "已排程出貨" },
      }),
      { params: Promise.resolve({ id: created.id }) },
    );
    expect(acceptedNotesRes.status).toBe(200);
    expect(acceptedNotifySpy).toHaveBeenCalledTimes(1);
  });
});
