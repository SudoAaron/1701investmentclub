import { NextRequest, NextResponse } from "next/server";
import { listFiles, getUploadUrl, deleteFile, deleteFolder } from "@/lib/s3";

export async function GET(req: NextRequest) {
  const prefix = req.nextUrl.searchParams.get("prefix") ?? "";
  const data = await listFiles(prefix);
  return NextResponse.json(data);
}

export async function POST(req: NextRequest) {
  const { filename, contentType } = await req.json();
  if (!filename || !contentType) {
    return NextResponse.json({ error: "Missing filename or contentType" }, { status: 400 });
  }
  const url = await getUploadUrl(filename, contentType);
  return NextResponse.json({ url });
}

export async function DELETE(req: NextRequest) {
  const { key, folder } = await req.json();
  if (folder) {
    await deleteFolder(folder);
    return NextResponse.json({ ok: true });
  }
  if (!key) {
    return NextResponse.json({ error: "Missing key" }, { status: 400 });
  }
  await deleteFile(key);
  return NextResponse.json({ ok: true });
}
