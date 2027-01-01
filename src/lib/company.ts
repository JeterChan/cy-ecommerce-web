export const COMPANY_INFO = {
  name: "駿英企業社",
  catalogTitle: "駿英企業社商品目錄",
  phones: ["04-7624868", "04-7639856"] as const,
  fax: "04-7623685",
  address: "彰化市崙平南路139-3號",
  lineOfficialId: process.env.NEXT_PUBLIC_LINE_OA_ID || "@066bmnnh",
  lineOfficialUrl: process.env.NEXT_PUBLIC_LINE_OA_URL || "https://line.me/R/ti/p/%40066bmnnh",
} as const;
