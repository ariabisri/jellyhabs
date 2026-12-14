import { NextResponse } from "next/server"
import { getSession } from "@/lib/auth"
import { isGcsConfigured, sanitizeFolderName, uploadToGcs } from "@/lib/gcs"
import crypto from "crypto"
import path from "path"
import fs from "fs/promises"

export const runtime = "nodejs"

export async function POST(request: Request) {
  try {
    const session = await getSession()
    if (!session) {
      return NextResponse.json(
        { success: false, error: "Autentikasi diperlukan untuk mengunggah berkas foto" },
        { status: 401 }
      )
    }

    const formData = await request.formData()
    const file = formData.get("file") as File | null
    const folder = sanitizeFolderName(formData.get("folder") as string | null)

    if (!file) {
      return NextResponse.json(
        { success: false, error: "Berkas foto tidak ditemukan dalam permintaan" },
        { status: 400 }
      )
    }

    // Validate mime type
    const validMimes = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/svg+xml"]
    if (!validMimes.includes(file.type)) {
      return NextResponse.json(
        { success: false, error: "Format berkas tidak didukung. Harap unggah foto JPG, PNG, atau WEBP" },
        { status: 400 }
      )
    }

    // 5MB max
    if (file.size > 5 * 1024 * 1024) {
      return NextResponse.json(
        { success: false, error: "Ukuran berkas foto melebihi batas maksimal 5 MB" },
        { status: 400 }
      )
    }

    const bytes = await file.arrayBuffer()
    const buffer = Buffer.from(bytes)

    const rawExt = path.extname(file.name).toLowerCase()
    const sanitizedExt = /^\.[a-z0-9]{1,8}$/.test(rawExt) ? rawExt : ".jpg"
    const safeName =
      file.name
        .replace(rawExt, "")
        .replace(/[^a-zA-Z0-9_-]/g, "_")
        .slice(0, 30) || "image"

    const uniqueToken = crypto.randomUUID().slice(0, 8)
    const fileName = `${Date.now()}_${uniqueToken}_${safeName}${sanitizedExt}`

    if (isGcsConfigured()) {
      const objectPath = `${folder}/${fileName}`
      const { proxyUrl } = await uploadToGcs({
        buffer,
        objectPath,
        contentType: file.type,
      })

      return NextResponse.json({
        success: true,
        url: proxyUrl,
        storage: "gcs",
        fileName: file.name,
        size: file.size,
      })
    }

    // Fallback penyimpanan lokal jika GCS_BUCKET_NAME belum dikonfigurasi
    const uploadDir = path.join(process.cwd(), "public", "uploads", folder)
    await fs.mkdir(uploadDir, { recursive: true })
    const filePath = path.join(uploadDir, fileName)
    await fs.writeFile(filePath, buffer)

    const publicUrl = `/uploads/${folder}/${fileName}`

    return NextResponse.json({
      success: true,
      url: publicUrl,
      storage: "local",
      fileName: file.name,
      size: file.size,
    })
  } catch (error) {
    console.error("POST /api/upload Error:", error)
    return NextResponse.json(
      { success: false, error: "Gagal mengunggah berkas foto ke server" },
      { status: 500 }
    )
  }
}
