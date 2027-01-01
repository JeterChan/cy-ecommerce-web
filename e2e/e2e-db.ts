export const E2E_DATABASE_URL =
  process.env.E2E_DATABASE_URL ??
  "postgresql://cy_admin:cy_dev_password@localhost:5432/cy_ecommerce_e2e";

export const E2E_STAFF = {
  email: "owner@junying.tw",
  password: "junying-dev-pass",
  name: "駿英 E2E 店長",
} as const;

export const E2E_FIXTURES = {
  multiVariantProduct: {
    slug: "e2e-multi-variant-lantern",
    name: "E2E 豪華宮燈組",
    smallSku: "E2E-LNT-S",
    smallPrice: 500,
    smallMoq: 5,
    largeSku: "E2E-LNT-L",
    largePrice: 1200,
    largeMoq: 2,
  },
  unpricedProduct: {
    slug: "e2e-unpriced-trophy",
    name: "E2E 客製水晶獎盃",
    sku: "E2E-UNP-01",
  },
  generalCatalogProduct: {
    slug: "e2e-office-display-stand",
    name: "E2E 展示架辦公組",
    sku: "E2E-OFF-01",
    price: 850,
  },
  adminManagedProduct: {
    slug: "e2e-admin-managed-gift",
    name: "E2E 後台管理測試禮盒",
    sku: "E2E-ADM-01",
    initialPrice: 600,
  },
  expiredQuoteToken: "e2e-expired-quote-token-0001",
  cancelledQuoteToken: "e2e-cancelled-quote-token-0002",
} as const;
