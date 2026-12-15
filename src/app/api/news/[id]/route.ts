import { NextResponse } from "next/server"
import { query } from "@/lib/db"
import { getSession } from "@/lib/auth"
import { deleteUnusedMediaByUrl, extractMediaUrlsFromHtml } from "@/lib/gcs"
import {
  ensureNewsTable,
  generateUniqueNewsSlug,
  newsPayloadSchema,
  sanitizeNewsHtml,
  stripHtmlToText,
} from "@/lib/news"

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await ensureNewsTable()
    const session = await getSession()

    const { id } = await params
    const decoded = decodeURIComponent(id).trim()

    const result = await query(
      `
      SELECT
        n.id,
        n.slug,
        n.title,
        n.summary,
        n.content,
        n.category,
        n.cover_image_url,
        n.station_id,
        ms.station_code,
        ms.name AS station_name,
        ms.city AS station_city,
        ms.province AS station_province,
        n.source_name,
        n.source_url,
        n.status,
        n.is_pinned,
        n.published_at,
        n.created_at,
        n.updated_at,
        n.author_id,
        u.full_name AS author_name
      FROM news_articles n
      LEFT JOIN monitoring_stations ms ON n.station_id = ms.id
      LEFT JOIN users u ON n.author_id = u.id
      WHERE (n.id::text = $1 OR LOWER(n.slug) = LOWER($1))
        ${!session ? "AND n.status = 'published'" : ""}
      LIMIT 1
      `,
      [decoded]
    )

    if (result.rows.length === 0) {
      return NextResponse.json(
        { success: false, error: "Berita tidak ditemukan" },
        { status: 404 }
      )
    }

    const row = result.rows[0]
    if (typeof row.content === "string") {
      row.content = sanitizeNewsHtml(row.content)
    }

    return NextResponse.json({
      success: true,
      data: row,
    })
  } catch (error) {
    console.error("GET /api/news/[id] Error:", error)
    return NextResponse.json(
      { success: false, error: "Gagal mengambil detail berita" },
      { status: 500 }
    )
  }
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession()
    if (!session) {
      return NextResponse.json(
        { success: false, error: "Autentikasi diperlukan untuk memperbarui berita" },
        { status: 401 }
      )
    }

    await ensureNewsTable()

    const { id } = await params
    const decoded = decodeURIComponent(id).trim()

    const existingRes = await query<{
      id: string
      title: string
      slug: string
      content: string
      cover_image_url: string | null
      published_at: string | null
    }>(
      `SELECT id, title, slug, content, cover_image_url, published_at
       FROM news_articles
       WHERE id::text = $1 OR LOWER(slug) = LOWER($1)
       LIMIT 1`,
      [decoded]
    )

    if (existingRes.rows.length === 0) {
      return NextResponse.json(
        { success: false, error: "Berita tidak ditemukan" },
        { status: 404 }
      )
    }

    const existing = existingRes.rows[0]

    const body = await request.json()
    const parsed = newsPayloadSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: parsed.error.issues[0]?.message || "Data berita tidak valid",
        },
        { status: 400 }
      )
    }

    const d = parsed.data

    let resolvedStationId: string | null = null
    if (d.station_id && d.station_id !== "none" && d.station_id.trim() !== "") {
      const stationRes = await query<{ id: string }>(
        `SELECT id FROM monitoring_stations WHERE id::text = $1 OR LOWER(station_code) = LOWER($1) LIMIT 1`,
        [d.station_id.trim()]
      )
      if (stationRes.rows.length === 0) {
        return NextResponse.json(
          { success: false, error: "Stasiun monitoring terkait tidak ditemukan" },
          { status: 400 }
        )
      }
      resolvedStationId = stationRes.rows[0].id
    }

    const nextSlug =
      d.title !== existing.title
        ? await generateUniqueNewsSlug(d.title, existing.id)
        : existing.slug

    const sanitizedContent = sanitizeNewsHtml(d.content)
    const computedSummary =
      d.summary && d.summary.trim()
        ? d.summary.trim()
        : stripHtmlToText(sanitizedContent).slice(0, 220)

    let publishedAt = existing.published_at
    if (d.published_at?.trim()) {
      publishedAt = new Date(d.published_at).toISOString()
    } else if (d.status === "published" && !publishedAt) {
      publishedAt = new Date().toISOString()
    }

    const nextCoverUrl = d.cover_image_url?.trim() || null

    const updateRes = await query(
      `
      UPDATE news_articles
      SET
        slug = $1,
        title = $2,
        summary = $3,
        content = $4,
        category = $5,
        cover_image_url = $6,
        station_id = $7,
        source_name = $8,
        source_url = $9,
        status = $10,
        is_pinned = $11,
        published_at = $12
      WHERE id = $13
      RETURNING *
      `,
      [
        nextSlug,
        d.title,
        computedSummary,
        sanitizedContent,
        d.category,
        nextCoverUrl,
        resolvedStationId,
        d.source_name?.trim() || null,
        d.source_url?.trim() || null,
        d.status,
        d.is_pinned,
        publishedAt,
        existing.id,
      ]
    )

    if (existing.cover_image_url && existing.cover_image_url !== nextCoverUrl) {
      await deleteUnusedMediaByUrl(existing.cover_image_url)
    }

    // Hapus gambar inline yang tidak lagi ada di konten berita
    const oldInlineImages = extractMediaUrlsFromHtml(existing.content)
    const nextInlineImages = new Set(extractMediaUrlsFromHtml(sanitizedContent))
    for (const imgUrl of oldInlineImages) {
      if (!nextInlineImages.has(imgUrl)) {
        await deleteUnusedMediaByUrl(imgUrl)
      }
    }

    return NextResponse.json({
      success: true,
      message: "Berita berhasil diperbarui",
      data: updateRes.rows[0],
    })
  } catch (error) {
    console.error("PUT /api/news/[id] Error:", error)
    return NextResponse.json(
      { success: false, error: "Gagal memperbarui berita" },
      { status: 500 }
    )
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession()
    if (!session) {
      return NextResponse.json(
        { success: false, error: "Autentikasi diperlukan untuk menghapus berita" },
        { status: 401 }
      )
    }

    await ensureNewsTable()

    const { id } = await params
    const decoded = decodeURIComponent(id).trim()

    const deleteRes = await query<{
      id: string
      title: string
      content: string
      cover_image_url: string | null
    }>(
      `DELETE FROM news_articles
       WHERE id::text = $1 OR LOWER(slug) = LOWER($1)
       RETURNING id, title, content, cover_image_url`,
      [decoded]
    )

    if (deleteRes.rows.length === 0) {
      return NextResponse.json(
        { success: false, error: "Berita tidak ditemukan" },
        { status: 404 }
      )
    }

    if (deleteRes.rows[0].cover_image_url) {
      await deleteUnusedMediaByUrl(deleteRes.rows[0].cover_image_url)
    }

    for (const inlineUrl of extractMediaUrlsFromHtml(deleteRes.rows[0].content)) {
      await deleteUnusedMediaByUrl(inlineUrl)
    }

    return NextResponse.json({
      success: true,
      message: `Berita '${deleteRes.rows[0].title}' berhasil dihapus`,
    })
  } catch (error) {
    console.error("DELETE /api/news/[id] Error:", error)
    return NextResponse.json(
      { success: false, error: "Gagal menghapus berita" },
      { status: 500 }
    )
  }
}
