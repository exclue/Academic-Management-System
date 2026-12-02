import { NextResponse } from "next/server";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { put } from "@vercel/blob";
import { getApiSession } from "@/lib/session";
import { checkRateLimit } from "@/lib/rate-limit";

const MAX_FILE_SIZE = 15 * 1024 * 1024; // 15 MB

const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);

const ALLOWED_EXTENSIONS = new Set([
  "pdf",
  "doc",
  "docx",
  "xls",
  "xlsx",
  "ppt",
  "pptx",
  "jpg",
  "jpeg",
  "png",
  "webp",
]);

export async function POST(request: Request) {
  const session = await getApiSession();
  if (!session.user) {
    return NextResponse.json({ error: session.error }, { status: session.status });
  }

  const limit = checkRateLimit(`upload:${session.user.id}`, 30, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        error: `Terlalu banyak unggahan. Coba lagi dalam ${limit.retryAfterSeconds} detik.`,
      },
      { status: 429 }
    );
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "File tidak ditemukan" }, { status: 400 });
    }

    if (file.size === 0) {
      return NextResponse.json({ error: "File kosong" }, { status: 400 });
    }

    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { error: "Ukuran file melebihi batas maksimal 15 MB" },
        { status: 400 }
      );
    }

    const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      return NextResponse.json(
        {
          error:
            "Format file tidak didukung. Gunakan PDF, DOC, DOCX, XLS, XLSX, PPT, PPTX, JPG, JPEG, atau PNG.",
        },
        { status: 400 }
      );
    }

    if (
      file.type &&
      file.type !== "application/octet-stream" &&
      !ALLOWED_MIME_TYPES.has(file.type)
    ) {
      return NextResponse.json(
        {
          error:
            "Tipe MIME file tidak diizinkan. Gunakan PDF, dokumen Office, atau gambar JPG/PNG.",
        },
        { status: 400 }
      );
    }

    const sanitized = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const relativeKey = `${session.user.role.toLowerCase()}/${session.user.id}/${Date.now()}-${sanitized}`;

    // 1. Production Object Storage (Vercel Blob)
    if (process.env.BLOB_READ_WRITE_TOKEN) {
      const blob = await put(`ams/${relativeKey}`, file, {access: "private",});
      return NextResponse.json({
        url: blob.url,
        fileName: file.name,
        mimeType: file.type || `application/${ext}`,
        fileSize: file.size,
      });
    }

    // 2. Local Development Storage Fallback (disabled on Vercel serverless)
    if (process.env.VERCEL === "1") {
      return NextResponse.json(
        {
          error:
            "Object storage belum dikonfigurasi pada Vercel (tambahkan BLOB_READ_WRITE_TOKEN di Environment Variables).",
        },
        { status: 501 }
      );
    }

    const uploadsRoot = path.resolve(process.cwd(), ".uploads");
    const targetPath = path.resolve(uploadsRoot, relativeKey);
    if (!targetPath.startsWith(uploadsRoot + path.sep)) {
      return NextResponse.json({ error: "Invalid file path" }, { status: 400 });
    }

    await mkdir(path.dirname(targetPath), { recursive: true });
    const arrayBuffer = await file.arrayBuffer();
    await writeFile(targetPath, Buffer.from(arrayBuffer));

    return NextResponse.json({
      url: `/api/files/${relativeKey}`,
      fileName: file.name,
      mimeType: file.type || `application/${ext}`,
      fileSize: file.size,
    });
  } catch (error) {
    console.error("[AMS Upload Error]", error);
    return NextResponse.json(
      { error: "Gagal mengunggah file" },
      { status: 500 }
    );
  }
}
