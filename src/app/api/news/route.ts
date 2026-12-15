import { NextResponse } from "next/server"
import { query } from "@/lib/db"
import { getSession } from "@/lib/auth"
import {
  ensureNewsTable,
  generateUniqueNewsSlug,
  newsPayloadSchema,
  sanitizeNewsHtml,
  stripHtmlToText,
} from "@/lib/news"

export async function GET(request: Request) {
  try {
    await ensureNewsTable()
    const session = await getSession()

    const { searchParams } = new URL(request.url)
    const searchQuery = searchParams.get("q") || ""
    const category = searchParams.get("category") || ""
    const stationId = searchParams.get("station_id") || ""
    const requestedStatus = searchParams.get("status") || ""
    const rawLimit = parseInt(searchParams.get("limit") || "50", 10)
    const limit = isNaN(rawLimit) ? 50 : Math.min(Math.max(rawLimit, 1), 100)

    let sql = `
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
      WHERE 1=1
    `
    const params: unknown[] = []

    // Publik hanya dapat melihat berita berstatus published
    if (!session) {
      sql += ` AND n.status = 'published'`
    } else if (requestedStatus === "published" || requestedStatus === "draft") {
      params.push(requestedStatus)
      sql += ` AND n.status = $${params.length}`
    }

    if (searchQuery.trim()) {
      params.push(`%${searchQuery.trim().toLowerCase()}%`)
      sql += ` AND (
        LOWER(n.title) LIKE $${params.length}
        OR LOWER(COALESCE(n.summary, '')) LIKE $${params.length}
        OR LOWER(n.content) LIKE $${params.length}
        OR LOWER(COALESCE(n.source_name, '')) LIKE $${params.length}
      )`
    }

    if (category.trim() && category !== "all") {
      params.push(category.trim())
      sql += ` AND n.category = $${params.length}`
    }

    if (stationId.trim() && stationId !== "all") {
      params.push(stationId.trim())
      sql += ` AND (n.station_id::text = $${params.length} OR LOWER(ms.station_code) = LOWER($${params.length}))`
    }

    params.push(limit)
    sql += `
      ORDER BY n.is_pinned DESC, COALESCE(n.published_at, n.created_at) DESC, n.created_at DESC
      LIMIT $${params.length}
    `

    const result = await query(sql, params)

    return NextResponse.json({
      success: true,
      data: result.rows,
      count: result.rows.length,
    })
  } catch (error) {
    console.error("GET /api/news Error:", error)
    return NextResponse.json(
      { success: false, error: "Gagal mengambil data berita & informasi" },
      { status: 500 }
    )
  }
}

export async function POST(request: Request) {
  try {
    const session = await getSession()
    if (!session) {
      return NextResponse.json(
        { success: false, error: "Autentikasi diperlukan untuk membuat berita" },
        { status: 401 }
      )
    }

    await ensureNewsTable()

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

    const slug = await generateUniqueNewsSlug(d.title)
    const sanitizedContent = sanitizeNewsHtml(d.content)
    const computedSummary =
      d.summary && d.summary.trim()
        ? d.summary.trim()
        : stripHtmlToText(sanitizedContent).slice(0, 220)

    let publishedAt: string | null = null
    if (d.status === "published") {
      publishedAt = d.published_at?.trim()
        ? new Date(d.published_at).toISOString()
        : new Date().toISOString()
    } else if (d.published_at?.trim()) {
      publishedAt = new Date(d.published_at).toISOString()
    }

    const insertSql = `
      INSERT INTO news_articles (
        slug, title, summary, content, category, cover_image_url,
        station_id, source_name, source_url, status, is_pinned,
        published_at, author_id
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
      RETURNING *
    `

    const res = await query(insertSql, [
      slug,
      d.title,
      computedSummary,
      sanitizedContent,
      d.category,
      d.cover_image_url?.trim() || null,
      resolvedStationId,
      d.source_name?.trim() || null,
      d.source_url?.trim() || null,
      d.status,
      d.is_pinned,
      publishedAt,
      session.id,
    ])

    return NextResponse.json(
      {
        success: true,
        message:
          d.status === "published"
            ? "Berita berhasil diterbitkan"
            : "Draft berita berhasil disimpan",
        data: res.rows[0],
      },
      { status: 201 }
    )
  } catch (error) {
    console.error("POST /api/news Error:", error)
    return NextResponse.json(
      { success: false, error: "Gagal menyimpan berita" },
      { status: 500 }
    )
  }
}
