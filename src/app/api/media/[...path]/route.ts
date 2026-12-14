import { NextResponse } from "next/server"
import path from "path"
import fs from "fs/promises"
import { getSession } from "@/lib/auth"
import { isGcsConfigured, readFromGcs, validateObjectPath } from "@/lib/gcs"

export const runtime = "nodejs"

const EXT_CONTENT_TYPE: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
}

function buildMediaHeaders(contentType: string, requireAuth: boolean, etag?: string): Headers {
  const headers = new Headers()
  headers.set("Content-Type", contentType)
  headers.set(
    "Cache-Control",
    requireAuth
      ? "private, max-age=3600"
      : "public, max-age=86400, stale-while-revalidate=604800"
  )
  headers.set("X-Content-Type-Options", "nosniff")
  if (etag) {
    headers.set("ETag", etag)
  }
  if (contentType.includes("svg")) {
    headers.set("Content-Security-Policy", "default-src 'none'; sandbox")
  }
  return headers
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ path: string[] }> }
) {
  try {
    const requireAuth = process.env.GCS_MEDIA_REQUIRE_AUTH === "true"
    if (requireAuth) {
      const session = await getSession()
      if (!session) {
        return NextResponse.json(
          { success: false, error: "Autentikasi diperlukan untuk mengakses berkas media" },
          { status: 401 }
        )
      }
    }

    const { path: pathSegments } = await params
    const objectPath = validateObjectPath(pathSegments)
    if (!objectPath) {
      return NextResponse.json(
        { success: false, error: "Path berkas media tidak valid" },
        { status: 400 }
      )
    }

    if (isGcsConfigured()) {
      const file = await readFromGcs(objectPath)
      if (!file) {
        return NextResponse.json(
          { success: false, error: "Berkas media tidak ditemukan" },
          { status: 404 }
        )
      }

      const ifNoneMatch = request.headers.get("if-none-match")
      if (file.etag && ifNoneMatch && ifNoneMatch === file.etag) {
        return new NextResponse(null, {
          status: 304,
          headers: buildMediaHeaders(file.contentType, requireAuth, file.etag),
        })
      }

      return new NextResponse(new Uint8Array(file.buffer), {
        status: 200,
        headers: buildMediaHeaders(file.contentType, requireAuth, file.etag),
      })
    }

    // Fallback development lokal jika GCS_BUCKET_NAME belum dikonfigurasi
    const uploadsRoot = path.resolve(process.cwd(), "public", "uploads")
    const localPath = path.resolve(uploadsRoot, objectPath)
    if (!localPath.startsWith(uploadsRoot + path.sep)) {
      return NextResponse.json(
        { success: false, error: "Path berkas media tidak valid" },
        { status: 400 }
      )
    }

    try {
      const buffer = await fs.readFile(localPath)
      const ext = path.extname(localPath).toLowerCase()
      const contentType = EXT_CONTENT_TYPE[ext] || "application/octet-stream"
      return new NextResponse(new Uint8Array(buffer), {
        status: 200,
        headers: buildMediaHeaders(contentType, requireAuth),
      })
    } catch {
      return NextResponse.json(
        { success: false, error: "Berkas media tidak ditemukan" },
        { status: 404 }
      )
    }
  } catch (error) {
    console.error("GET /api/media/[...path] Error:", error)
    return NextResponse.json(
      { success: false, error: "Gagal mengambil berkas media dari penyimpanan" },
      { status: 500 }
    )
  }
}
