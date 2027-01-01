import { describe, expect, it } from "vitest";
import { formatCatalogCardTitle, resolveMediaUrl } from "@/lib/catalog";

describe("resolveMediaUrl", () => {
  it("encodes non-ASCII path segments for absolute HTTP(S) base URLs and normalizes slashes", () => {
    expect(
      resolveMediaUrl(
        "駿英-202701/cropped_images/01_A-01.jpg",
        "https://fallback.example.com/a.jpg",
        "https://pub-test.r2.dev",
      ),
    ).toBe("https://pub-test.r2.dev/%E9%A7%BF%E8%8B%B1-202701/cropped_images/01_A-01.jpg");

    expect(
      resolveMediaUrl(
        "///駿英-202701/cropped_images/01_A-01.jpg",
        "https://fallback.example.com/a.jpg",
        "https://pub-test.r2.dev///",
      ),
    ).toBe("https://pub-test.r2.dev/%E9%A7%BF%E8%8B%B1-202701/cropped_images/01_A-01.jpg");
  });

  it("keeps relative base URL paths unencoded", () => {
    expect(
      resolveMediaUrl(
        "駿英-202701/cropped_images/01_A-01.jpg",
        "https://fallback.example.com/a.jpg",
        "/api/media",
      ),
    ).toBe("/api/media/駿英-202701/cropped_images/01_A-01.jpg");
  });

  it("falls back to fallbackUrl when localPath is empty", () => {
    expect(
      resolveMediaUrl("", "https://fallback.example.com/a.jpg", "https://pub-test.r2.dev"),
    ).toBe("https://fallback.example.com/a.jpg");
  });
});

describe("formatCatalogCardTitle", () => {
  it("appends variantName separated by a middle dot when it differs from productName", () => {
    expect(formatCatalogCardTitle("彩繪燈", "8吋-白")).toBe("彩繪燈 · 8吋-白");
  });

  it("returns only productName when variantName matches productName", () => {
    expect(formatCatalogCardTitle("小型音樂花燈(不挑款)", "小型音樂花燈(不挑款)")).toBe(
      "小型音樂花燈(不挑款)",
    );
  });

  it("returns only productName when variantName is empty or whitespace", () => {
    expect(formatCatalogCardTitle("手提式DIY花型燈籠", "")).toBe("手提式DIY花型燈籠");
    expect(formatCatalogCardTitle("手提式DIY花型燈籠", "   ")).toBe("手提式DIY花型燈籠");
  });
});
