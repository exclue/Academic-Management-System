import { NextResponse } from "next/server";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { get } from "@vercel/blob";
import { getApiSession } from "@/lib/session";

const MIME_BY_EXT: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

function sanitizeFileName(raw: string): string {
  return raw.replace(/[\r\n"\\]/g, "_").trim() || "lampiran";
}

function buildContentDisposition(filename: string, asAttachment: boolean): string {
  const clean = sanitizeFileName(filename);
  const asciiFallback = clean.replace(/[^\x20-\x7E]/g, "_");
  const mode = asAttachment ? "attachment" : "inline";
  return `${mode}; filename="${asciiFallback}"; filename*=UTF-8''${encodeURIComponent(clean)}`;
}

export async function GET(request: Request) {
  const session = await getApiSession();
  if (!session.user) {
    return NextResponse.json({ error: session.error }, { status: session.status });
  }

  const { searchParams } = new URL(request.url);
  const rawUrl = searchParams.get("url")?.trim() ?? "";
  const asAttachment = searchParams.get("download") === "1";
  const requestedName = searchParams.get("name")?.trim();

  if (!rawUrl) {
    return NextResponse.json({ error: "Parameter url wajib diisi" }, { status: 400 });
  }

  // 1. File lokal di .uploads (`/api/files/...`)
  if (rawUrl.startsWith("/api/files/")) {
    const keyParts = rawUrl
      .slice("/api/files/".length)
      .split("/")
      .map((s) => decodeURIComponent(s))
      .filter(Boolean);

    if (keyParts.length === 0) {
      return NextResponse.json({ error: "File not found" }, { status: 404 });
    }

    const uploadsRoot = path.resolve(process.cwd(), ".uploads");
    const targetPath = path.resolve(uploadsRoot, ...keyParts);
    if (!targetPath.startsWith(uploadsRoot + path.sep)) {
      return NextResponse.json({ error: "Forbidden path" }, { status: 403 });
    }

    try {
      const data = await readFile(targetPath);
      const fallbackName = path.basename(targetPath);
      const filename = requestedName || fallbackName;
      const ext = fallbackName.split(".").pop()?.toLowerCase() ?? "";
      const contentType = MIME_BY_EXT[ext] ?? "application/octet-stream";

      return new NextResponse(data, {
        status: 200,
        headers: {
          "Content-Type": contentType,
          "Content-Disposition": buildContentDisposition(filename, asAttachment),
          "Cache-Control": "private, max-age=3600",
        },
      });
    } catch {
      return NextResponse.json({ error: "File not found" }, { status: 404 });
    }
  }

  // 2. Private/Public Vercel Blob URL (`https://*.blob.vercel-storage.com/...`)
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(rawUrl);
  } catch {
    return NextResponse.json({ error: "URL tidak valid" }, { status: 400 });
  }

  const isVercelBlob =
    parsedUrl.protocol === "https:" &&
    parsedUrl.hostname.endsWith(".blob.vercel-storage.com");

  if (!isVercelBlob) {
    return NextResponse.json({ error: "Sumber file tidak diizinkan" }, { status: 403 });
  }

  const fallbackName =
    decodeURIComponent(parsedUrl.pathname.split("/").pop() || "lampiran");
  const filename = requestedName || fallbackName;

  try {
    if (process.env.BLOB_READ_WRITE_TOKEN) {
      // Coba akses private store via SDK Vercel Blob, fallback ke public bila blob lama bersifat public
      const blobRes =
        (await get(rawUrl, { access: "private" }).catch(() => null)) ??
        (await get(rawUrl, { access: "public" }).catch(() => null));

      if (blobRes && blobRes.statusCode === 200 && blobRes.stream) {
        const ext = filename.split(".").pop()?.toLowerCase() ?? "";
        const contentType =
          blobRes.blob.contentType ||
          MIME_BY_EXT[ext] ||
          "application/octet-stream";

        return new NextResponse(blobRes.stream, {
          status: 200,
          headers: {
            "Content-Type": contentType,
            "Content-Disposition": buildContentDisposition(filename, asAttachment),
            "Cache-Control": "private, max-age=3600",
          },
        });
      }
    }

    // Fallback fetch biasa jika URL blob bersifat public
    const upstream = await fetch(rawUrl);
    if (!upstream.ok || !upstream.body) {
      return NextResponse.json(
        { error: "File tidak dapat diakses dari storage" },
        { status: upstream.status === 403 ? 403 : 404 }
      );
    }

    const ext = filename.split(".").pop()?.toLowerCase() ?? "";
    const contentType =
      upstream.headers.get("content-type") ||
      MIME_BY_EXT[ext] ||
      "application/octet-stream";

    return new NextResponse(upstream.body, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": buildContentDisposition(filename, asAttachment),
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch (error) {
    console.error("[AMS Download Error]", error);
    return NextResponse.json({ error: "Gagal mengunduh file" }, { status: 500 });
  }
}
