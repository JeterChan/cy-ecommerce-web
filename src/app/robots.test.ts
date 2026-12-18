import { afterEach, describe, expect, it } from "vitest";
import robots from "./robots";
import { generateMetadata } from "./layout";

describe("ROBOTS_DISALLOW_ALL toggle (seams: robots() and RootLayout generateMetadata())", () => {
  const originalValue = process.env.ROBOTS_DISALLOW_ALL;

  afterEach(() => {
    if (originalValue === undefined) {
      delete process.env.ROBOTS_DISALLOW_ALL;
    } else {
      process.env.ROBOTS_DISALLOW_ALL = originalValue;
    }
  });

  it("blocks all crawlers and sets noindex/nofollow when ROBOTS_DISALLOW_ALL=true", () => {
    process.env.ROBOTS_DISALLOW_ALL = "true";

    expect(robots()).toEqual({
      rules: {
        userAgent: "*",
        disallow: "/",
      },
    });

    const metadata = generateMetadata();
    expect(metadata.robots).toEqual({
      index: false,
      follow: false,
    });
  });

  it("allows storefront indexing while disallowing /admin and /api when unset or false", () => {
    delete process.env.ROBOTS_DISALLOW_ALL;

    expect(robots()).toEqual({
      rules: {
        userAgent: "*",
        allow: "/",
        disallow: ["/admin", "/api"],
      },
    });
    expect(generateMetadata().robots).toBeUndefined();

    process.env.ROBOTS_DISALLOW_ALL = "false";
    expect(robots()).toEqual({
      rules: {
        userAgent: "*",
        allow: "/",
        disallow: ["/admin", "/api"],
      },
    });
    expect(generateMetadata().robots).toBeUndefined();
  });
});
