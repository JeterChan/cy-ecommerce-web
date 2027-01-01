import { afterEach, describe, expect, it } from "vitest";
import { generateMetadata } from "@/app/layout";

const ORIGINAL_ROBOTS = process.env.ROBOTS_DISALLOW_ALL;

afterEach(() => {
  if (ORIGINAL_ROBOTS === undefined) {
    delete process.env.ROBOTS_DISALLOW_ALL;
  } else {
    process.env.ROBOTS_DISALLOW_ALL = ORIGINAL_ROBOTS;
  }
});

describe("RootLayout generateMetadata", () => {
  it("returns the updated catalog title, clean description, and text-scale opt-in", () => {
    delete process.env.ROBOTS_DISALLOW_ALL;
    const meta = generateMetadata();

    expect(meta.title).toBe("駿英企業社商品目錄");
    expect(meta.description).not.toContain("聖誕節");
    expect(meta.description).not.toContain("B2B");
    expect(meta.other).toEqual({ "text-scale": "scale" });
    expect(meta.robots).toBeUndefined();
  });

  it("disallows indexing when ROBOTS_DISALLOW_ALL is true", () => {
    process.env.ROBOTS_DISALLOW_ALL = "true";
    const meta = generateMetadata();

    expect(meta.robots).toEqual({ index: false, follow: false });
    expect(meta.other).toEqual({ "text-scale": "scale" });
  });
});
