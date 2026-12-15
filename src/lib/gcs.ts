import { Storage } from "@google-cloud/storage"
import crypto from "crypto"
import fs from "fs/promises"
import path from "path"
import { query } from "@/lib/db"

export const MEDIA_PROXY_PREFIX = "/api/media/"

let storageClient: Storage | null = null

export function isGcsConfigured(): boolean {
  return Boolean(process.env.GCS_BUCKET_NAME?.trim())
}

function getStorageClient(): Storage {
  if (storageClient) return storageClient

  const projectId = process.env.GCS_PROJECT_ID?.trim() || undefined
  const clientEmail = process.env.GCS_CLIENT_EMAIL?.trim()
  const privateKey = process.env.GCS_PRIVATE_KEY?.trim()
  const credentialsJson = process.env.GCS_CREDENTIALS_JSON?.trim()

  if (clientEmail && privateKey) {
    storageClient = new Storage({
      projectId,
      credentials: {
        client_email: clientEmail,
        private_key: privateKey.replace(/\\n/g, "\n"),
      },
    })
  } else if (credentialsJson) {
    const parsed = JSON.parse(credentialsJson) as {
      project_id?: string
      client_email?: string
      private_key?: string
    }
    storageClient = new Storage({
      projectId: projectId || parsed.project_id,
      credentials: parsed,
    })
  } else {
    // Fallback ke Application Default Credentials (GOOGLE_APPLICATION_CREDENTIALS / Cloud Run / GCE)
    storageClient = new Storage({ projectId })
  }

  return storageClient
}

export function getGcsBucket() {
  const bucketName = process.env.GCS_BUCKET_NAME?.trim()
  if (!bucketName) {
    throw new Error("GCS_BUCKET_NAME belum dikonfigurasi")
  }
  return getStorageClient().bucket(bucketName)
}

export function sanitizeFolderName(folder: string | null | undefined): string {
  const cleaned = (folder || "sampling")
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, "")
    .slice(0, 64)
  return cleaned || "sampling"
}

export function validateObjectPath(segments: string[]): string | null {
  if (!Array.isArray(segments) || segments.length < 2 || segments.length > 4) {
    return null
  }

  const normalized: string[] = []
  for (const raw of segments) {
    const seg = raw.trim()
    if (!seg || seg === "." || seg === ".." || !/^[a-zA-Z0-9._-]+$/.test(seg)) {
      return null
    }
    normalized.push(seg)
  }

  return normalized.join("/")
}

export function extractGcsObjectPathFromUrl(url: string | null | undefined): string | null {
  if (!url) return null
  const trimmed = url.trim().split(/[?#]/)[0]

  let rawPath: string | null = null
  if (trimmed.startsWith(MEDIA_PROXY_PREFIX)) {
    rawPath = trimmed.slice(MEDIA_PROXY_PREFIX.length)
  } else {
    const bucketName = process.env.GCS_BUCKET_NAME?.trim()
    const gcsPrefix = bucketName ? `https://storage.googleapis.com/${bucketName}/` : null
    if (gcsPrefix && trimmed.startsWith(gcsPrefix)) {
      rawPath = trimmed.slice(gcsPrefix.length)
    }
  }

  if (!rawPath) return null

  try {
    const segments = rawPath.split("/").map((s) => decodeURIComponent(s))
    return validateObjectPath(segments)
  } catch {
    return null
  }
}

/**
 * Mengekstrak seluruh URL media internal (/api/media/...) atau URL GCS bucket
 * yang tersemat di dalam konten HTML (mis. gambar inline berita).
 */
export function extractMediaUrlsFromHtml(html: string | null | undefined): string[] {
  if (!html) return []
  const urls = new Set<string>()

  const proxyRegex = /\/api\/media\/[a-zA-Z0-9._-]+(?:\/[a-zA-Z0-9._-]+){1,3}/g
  for (const match of html.matchAll(proxyRegex)) {
    urls.add(match[0])
  }

  const bucketName = process.env.GCS_BUCKET_NAME?.trim()
  if (bucketName) {
    const escapedBucket = bucketName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    const gcsRegex = new RegExp(
      `https:\\/\\/storage\\.googleapis\\.com\\/${escapedBucket}\\/[a-zA-Z0-9._-]+(?:\\/[a-zA-Z0-9._-]+){1,3}`,
      "g"
    )
    for (const match of html.matchAll(gcsRegex)) {
      urls.add(match[0])
    }
  }

  return Array.from(urls)
}

export async function uploadToGcs(params: {
  buffer: Buffer
  objectPath: string
  contentType: string
}): Promise<{ objectPath: string; proxyUrl: string }> {
  const bucket = getGcsBucket()
  const gcsFile = bucket.file(params.objectPath)

  await gcsFile.save(params.buffer, {
    contentType: params.contentType,
    resumable: false,
    metadata: {
      cacheControl: "private, max-age=31536000, immutable",
    },
  })

  return {
    objectPath: params.objectPath,
    proxyUrl: `${MEDIA_PROXY_PREFIX}${params.objectPath}`,
  }
}

const MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/jpg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
  "image/svg+xml": ".svg",
}

/**
 * Menyimpan berkas media ke GCS private bucket (jika terkonfigurasi)
 * atau fallback ke public/uploads/ saat pengembangan lokal.
 */
export async function saveMediaFile(params: {
  buffer: Buffer
  originalName: string
  contentType: string
  folder: string
}): Promise<{ url: string; storage: "gcs" | "local"; objectPath: string }> {
  const safeFolder = sanitizeFolderName(params.folder)
  const rawExt = path.extname(params.originalName).toLowerCase()
  const sanitizedExt = /^\.[a-z0-9]{1,8}$/.test(rawExt)
    ? rawExt
    : MIME_TO_EXT[params.contentType.toLowerCase()] || ".jpg"

  const safeName =
    params.originalName
      .replace(rawExt, "")
      .replace(/[^a-zA-Z0-9_-]/g, "_")
      .slice(0, 30) || "image"

  const uniqueToken = crypto.randomUUID().slice(0, 8)
  const fileName = `${Date.now()}_${uniqueToken}_${safeName}${sanitizedExt}`
  const objectPath = `${safeFolder}/${fileName}`

  if (isGcsConfigured()) {
    const { proxyUrl } = await uploadToGcs({
      buffer: params.buffer,
      objectPath,
      contentType: params.contentType,
    })
    return { url: proxyUrl, storage: "gcs", objectPath }
  }

  const uploadDir = path.join(process.cwd(), "public", "uploads", safeFolder)
  await fs.mkdir(uploadDir, { recursive: true })
  await fs.writeFile(path.join(uploadDir, fileName), params.buffer)

  return {
    url: `/uploads/${safeFolder}/${fileName}`,
    storage: "local",
    objectPath,
  }
}

export interface GcsMediaFile {
  buffer: Buffer
  contentType: string
  etag?: string
  size?: number
}

export async function readFromGcs(objectPath: string): Promise<GcsMediaFile | null> {
  const bucket = getGcsBucket()
  const gcsFile = bucket.file(objectPath)

  try {
    const [metadata] = await gcsFile.getMetadata()
    const [buffer] = await gcsFile.download()

    return {
      buffer,
      contentType:
        typeof metadata.contentType === "string" && metadata.contentType
          ? metadata.contentType
          : "application/octet-stream",
      etag: typeof metadata.etag === "string" ? metadata.etag : undefined,
      size: metadata.size ? Number(metadata.size) : buffer.length,
    }
  } catch (err: unknown) {
    const code =
      typeof err === "object" && err !== null && "code" in err
        ? (err as { code?: number | string }).code
        : undefined
    if (code === 404 || code === "404") {
      return null
    }
    throw err
  }
}

export async function deleteFromGcsByUrl(url: string | null | undefined): Promise<boolean> {
  const objectPath = extractGcsObjectPathFromUrl(url)
  if (!objectPath || !isGcsConfigured()) return false

  try {
    const bucket = getGcsBucket()
    await bucket.file(objectPath).delete({ ignoreNotFound: true })
    return true
  } catch (err) {
    console.warn(`Gagal menghapus file GCS (${objectPath}):`, err)
    return false
  }
}

/**
 * Menghapus file media lama di GCS secara aman (best-effort)
 * hanya jika URL milik bucket aplikasi dan tidak lagi direferensikan di database.
 */
export async function deleteUnusedMediaByUrl(url: string | null | undefined): Promise<boolean> {
  const objectPath = extractGcsObjectPathFromUrl(url)
  if (!objectPath || !isGcsConfigured()) return false

  try {
    const refCheck = await query<{ still_used: boolean }>(
      `
      SELECT EXISTS(
        SELECT 1 FROM sampling_events WHERE image_url = $1
        UNION ALL
        SELECT 1 FROM species_master WHERE image_url = $1
        UNION ALL
        SELECT 1 FROM news_articles WHERE cover_image_url = $1 OR POSITION($1 IN COALESCE(content, '')) > 0
      ) AS still_used
      `,
      [url]
    )

    if (refCheck.rows[0]?.still_used) {
      return false
    }

    return await deleteFromGcsByUrl(url)
  } catch (err) {
    console.warn(`Gagal memverifikasi/menghapus file media lama (${url}):`, err)
    return false
  }
}
