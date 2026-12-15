import { NextResponse } from "next/server"
import { getSession } from "@/lib/auth"
import { parseNewsDocx } from "@/lib/news-docx"

export const runtime = "nodejs"

const MAX_DOCX_SIZE_BYTES = 15 * 1024 * 1024 // 15 MB

export async function POST(request: Request) {
  try {
    const session = await getSession()
    if (!session) {
      return NextResponse.json(
        { success: false, error: "Autentikasi diperlukan untuk mengimpor dokumen Word" },
        { status: 401 }
      )
    }

    const formData = await request.formData()
    const file = formData.get("file") as File | null

    if (!file) {
      return NextResponse.json(
        { success: false, error: "Berkas Microsoft Word (.docx) tidak ditemukan" },
        { status: 400 }
      )
    }

    const lowerName = file.name.toLowerCase()
    if (!lowerName.endsWith(".docx")) {
      return NextResponse.json(
        { success: false, error: "Format berkas tidak didukung. Harap unggah dokumen Word (.docx)" },
        { status: 400 }
      )
    }

    if (file.size > MAX_DOCX_SIZE_BYTES) {
      return NextResponse.json(
        { success: false, error: "Ukuran berkas .docx melebihi batas maksimal 15 MB" },
        { status: 400 }
      )
    }

    const buffer = Buffer.from(await file.arrayBuffer())
    const parsed = await parseNewsDocx(buffer)

    if (!parsed.title && !parsed.content) {
      return NextResponse.json(
        {
          success: false,
          error: "Dokumen Word kosong atau tidak dapat dibaca. Pastikan berisi judul dan paragraf berita.",
        },
        { status: 400 }
      )
    }

    return NextResponse.json({
      success: true,
      message: `Dokumen Word berhasil diekstrak (${parsed.stats.images_uploaded} foto diunggah)`,
      data: parsed,
    })
  } catch (error) {
    console.error("POST /api/news/import-docx Error:", error)
    return NextResponse.json(
      { success: false, error: "Gagal memproses dokumen Word (.docx)" },
      { status: 500 }
    )
  }
}
