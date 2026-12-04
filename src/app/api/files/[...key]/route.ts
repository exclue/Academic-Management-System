import { NextResponse } from "next/server";
import { readFile } from "node:fs/promises";
import path from "node:path";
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

export async function GET(
  request: Request,
  context: { params: Promise<{ key: string[] }> }
) {
  const session = await getApiSession();
  if (!session.user) {
    return NextResponse.json({ error: session.error }, { status: session.status });
  }

  const asAttachment = new URL(request.url).searchParams.get("download") === "1";

  const { key } = await context.params;
  if (!key || key.length === 0) {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }

  const uploadsRoot = path.resolve(process.cwd(), ".uploads");
  const targetPath = path.resolve(uploadsRoot, ...key);

  if (!targetPath.startsWith(uploadsRoot + path.sep)) {
    return NextResponse.json({ error: "Forbidden path" }, { status: 403 });
  }

  try {
    const data = await readFile(targetPath);
    const filename = path.basename(targetPath);
    const ext = filename.split(".").pop()?.toLowerCase() ?? "";
    const contentType = MIME_BY_EXT[ext] ?? "application/octet-stream";

    return new NextResponse(data, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `${asAttachment ? "attachment" : "inline"}; filename="${filename}"`,
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }
}
