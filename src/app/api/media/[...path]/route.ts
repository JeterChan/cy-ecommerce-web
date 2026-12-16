import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";

const MIME_BY_EXT: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".pdf": "application/pdf",
};

export async function GET(
  _request: Request,
  context: { params: Promise<{ path: string[] }> },
) {
  const { path: segments } = await context.params;
  if (!segments || segments.length === 0) {
    return NextResponse.json({ error: "Missing media path" }, { status: 400 });
  }

  for (const seg of segments) {
    if (seg === ".." || seg === "." || seg.includes("/") || seg.includes("\\")) {
      return NextResponse.json({ error: "Invalid media path" }, { status: 400 });
    }
  }

  const root = path.resolve(
    process.env.MEDIA_LOCAL_ROOT ?? "/Users/jeterchan/Desktop/駿英EDM",
  );
  const resolved = path.resolve(root, ...segments);

  if (!resolved.startsWith(root + path.sep)) {
    return NextResponse.json({ error: "Invalid media path" }, { status: 400 });
  }

  try {
    const data = await fs.readFile(resolved);
    const ext = path.extname(resolved).toLowerCase();
    const contentType = MIME_BY_EXT[ext] ?? "application/octet-stream";

    return new NextResponse(data, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=86400",
      },
    });
  } catch {
    return NextResponse.json({ error: "Media not found" }, { status: 404 });
  }
}
