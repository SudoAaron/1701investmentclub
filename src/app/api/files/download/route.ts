import { NextRequest, NextResponse } from "next/server";
import { getDownloadUrl, getPreviewUrl } from "@/lib/s3";

export async function GET(req: NextRequest) {
  const key = req.nextUrl.searchParams.get("key");
  const preview = req.nextUrl.searchParams.get("preview") === "1";
  if (!key) {
    return NextResponse.json({ error: "Missing key" }, { status: 400 });
  }
  const url = preview ? await getPreviewUrl(key) : await getDownloadUrl(key);
  return NextResponse.json({ url });
}
