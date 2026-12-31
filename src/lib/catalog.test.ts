import { describe, expect, it } from "vitest";
import { resolveMediaUrl } from "@/lib/catalog";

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
