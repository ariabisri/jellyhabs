import { NextResponse } from "next/server"
import { buildNewsDocxTemplateBuffer } from "@/lib/news-docx"

export const runtime = "nodejs"

export async function GET() {
  try {
    const buffer = await buildNewsDocxTemplateBuffer()

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition":
          'attachment; filename="Template_Berita_JellyHABs.docx"',
        "Cache-Control": "no-store",
      },
    })
  } catch (error) {
    console.error("GET /api/news/template Error:", error)
    return NextResponse.json(
      { success: false, error: "Gagal membuat template Word (.docx)" },
      { status: 500 }
    )
  }
}
