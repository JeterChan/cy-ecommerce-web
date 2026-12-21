import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GET } from "@/app/api/media/[...path]/route";

describe("Media Asset serving route (seam: GET /api/media/[...path])", () => {
  let tmpRoot: string;
  const origMediaRoot = process.env.MEDIA_LOCAL_ROOT;

  beforeAll(async () => {
    tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), "cy-media-test-"));
    const subDir = path.join(tmpRoot, "2026_春節", "cropped_images");
    await fs.mkdir(subDir, { recursive: true });
    await fs.writeFile(path.join(subDir, "01_A-04.jpg"), Buffer.from([0xff, 0xd8, 0xff, 0xd9]));
    process.env.MEDIA_LOCAL_ROOT = tmpRoot;
  });

  afterAll(async () => {
    process.env.MEDIA_LOCAL_ROOT = origMediaRoot;
    await fs.rm(tmpRoot, { recursive: true, force: true });
  });

  it("serves an existing cropped JPEG image with image/jpeg content-type", async () => {
    const res = await GET(
      new Request("http://localhost/api/media/2026_春節/cropped_images/01_A-04.jpg"),
      {
        params: Promise.resolve({ path: ["2026_春節", "cropped_images", "01_A-04.jpg"] }),
      },
    );

    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/jpeg");
    const bytes = new Uint8Array(await res.arrayBuffer());
    expect(Array.from(bytes)).toEqual([0xff, 0xd8, 0xff, 0xd9]);
  });

  it("returns 404 when the requested media file does not exist", async () => {
    const res = await GET(new Request("http://localhost/api/media/missing.jpg"), {
      params: Promise.resolve({ path: ["missing.jpg"] }),
    });

    expect(res.status).toBe(404);
  });

  it("rejects path traversal attempts with 400", async () => {
    const res = await GET(new Request("http://localhost/api/media/../secret.txt"), {
      params: Promise.resolve({ path: ["..", "secret.txt"] }),
    });

    expect(res.status).toBe(400);
  });
});
