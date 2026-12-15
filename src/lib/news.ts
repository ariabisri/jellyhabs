import { z } from "zod"
import crypto from "crypto"
import sanitizeHtml from "sanitize-html"
import { query } from "@/lib/db"
import { NEWS_CATEGORIES, NEWS_STATUSES } from "@/lib/news-shared"

export { NEWS_CATEGORIES, NEWS_STATUSES }
export type { NewsCategory, NewsStatus } from "@/lib/news-shared"

export function sanitizeNewsHtml(dirtyHtml: string): string {
  return sanitizeHtml(dirtyHtml, {
    allowedTags: [
      "p",
      "br",
      "h2",
      "h3",
      "h4",
      "strong",
      "b",
      "em",
      "i",
      "u",
      "s",
      "ul",
      "ol",
      "li",
      "blockquote",
      "hr",
      "a",
      "img",
      "code",
      "pre",
    ],
    allowedAttributes: {
      a: ["href", "target", "rel"],
      img: ["src", "alt", "title", "width", "height"],
      p: ["style"],
      h2: ["style"],
      h3: ["style"],
      h4: ["style"],
    },
    allowedStyles: {
      "*": {
        "text-align": [/^(left|right|center|justify)$/],
      },
    },
    allowedSchemes: ["http", "https"],
    allowedSchemesAppliedToAttributes: ["href", "src"],
    allowProtocolRelative: false,
    transformTags: {
      a: sanitizeHtml.simpleTransform("a", {
        target: "_blank",
        rel: "noopener noreferrer",
      }),
    },
  }).trim()
}

export function stripHtmlToText(html: string): string {
  return sanitizeHtml(html, { allowedTags: [], allowedAttributes: {} })
    .replace(/\s+/g, " ")
    .trim()
}

export const newsPayloadSchema = z.object({
  title: z
    .string()
    .min(5, "Judul berita minimal 5 karakter")
    .max(255, "Judul berita maksimal 255 karakter")
    .trim(),
  summary: z.string().max(600, "Ringkasan maksimal 600 karakter").optional().nullable(),
  content: z
    .string()
    .trim()
    .refine(
      (val) => stripHtmlToText(val).length >= 20,
      "Isi berita minimal 20 karakter teks"
    ),
  category: z.enum(NEWS_CATEGORIES).default("Berita Lapangan"),
  cover_image_url: z.string().max(512).optional().nullable(),
  station_id: z.string().optional().nullable(),
  source_name: z.string().max(255).optional().nullable(),
  source_url: z
    .string()
    .max(1024)
    .optional()
    .nullable()
    .refine(
      (val) => !val || val.trim() === "" || /^https?:\/\//i.test(val.trim()),
      "Tautan sumber harus diawali http:// atau https://"
    ),
  status: z.enum(NEWS_STATUSES).default("published"),
  is_pinned: z.boolean().optional().default(false),
  published_at: z.string().optional().nullable(),
})

let newsTableEnsured = false

export async function ensureNewsTable(): Promise<void> {
  if (newsTableEnsured) return

  await query(`
    CREATE TABLE IF NOT EXISTS news_articles (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      slug VARCHAR(255) NOT NULL UNIQUE,
      title VARCHAR(255) NOT NULL,
      summary TEXT,
      content TEXT NOT NULL,
      category VARCHAR(50) NOT NULL DEFAULT 'Berita Lapangan'
        CHECK (category IN ('Berita Lapangan', 'Peringatan Dini', 'Edukasi', 'Rilis Media')),
      cover_image_url VARCHAR(512),
      station_id UUID REFERENCES monitoring_stations(id) ON DELETE SET NULL,
      source_name VARCHAR(255),
      source_url VARCHAR(1024),
      status VARCHAR(20) NOT NULL DEFAULT 'published'
        CHECK (status IN ('draft', 'published')),
      is_pinned BOOLEAN NOT NULL DEFAULT FALSE,
      published_at TIMESTAMPTZ,
      author_id UUID REFERENCES users(id) ON DELETE SET NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_news_slug ON news_articles (slug);
    CREATE INDEX IF NOT EXISTS idx_news_status_published ON news_articles (status, is_pinned DESC, published_at DESC, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_news_category ON news_articles (category);
    CREATE INDEX IF NOT EXISTS idx_news_station ON news_articles (station_id);
  `)

  newsTableEnsured = true
}

export function slugifyTitle(title: string): string {
  const base = title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 180)
  return base || "berita-jellyhabs"
}

export async function generateUniqueNewsSlug(title: string, excludeId?: string): Promise<string> {
  const baseSlug = slugifyTitle(title)
  const existing = await query<{ id: string }>(
    excludeId
      ? `SELECT id FROM news_articles WHERE slug = $1 AND id != $2 LIMIT 1`
      : `SELECT id FROM news_articles WHERE slug = $1 LIMIT 1`,
    excludeId ? [baseSlug, excludeId] : [baseSlug]
  )

  if (existing.rows.length === 0) {
    return baseSlug
  }

  const suffix = crypto.randomUUID().slice(0, 6)
  return `${baseSlug.slice(0, 240)}-${suffix}`
}
