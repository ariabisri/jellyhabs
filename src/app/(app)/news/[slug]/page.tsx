import type { Metadata } from "next"
import { headers } from "next/headers"
import { query } from "@/lib/db"
import { ensureNewsTable, stripHtmlToText } from "@/lib/news"
import { NewsDetailClient } from "@/components/news/news-detail-client"

interface NewsMetaRow {
  slug: string
  title: string
  summary: string | null
  content: string
  category: string
  published_at: string | null
  created_at: string
}

async function resolveBaseUrl(): Promise<string> {
  if (process.env.NEXT_PUBLIC_APP_URL?.trim()) {
    return process.env.NEXT_PUBLIC_APP_URL.trim().replace(/\/+$/, "")
  }
  try {
    const hdrs = await headers()
    const host = hdrs.get("x-forwarded-host") || hdrs.get("host")
    if (host) {
      const proto =
        hdrs.get("x-forwarded-proto") ||
        (host.startsWith("localhost") || host.startsWith("127.0.0.1") ? "http" : "https")
      return `${proto}://${host}`
    }
  } catch {
    // Fallback if headers() unavailable during static analysis
  }
  return "http://localhost:3000"
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const decoded = decodeURIComponent(slug).trim()
  const baseUrl = await resolveBaseUrl()
  const ogLogoUrl = `${baseUrl}/opengraph-image`

  try {
    await ensureNewsTable()
    const res = await query<NewsMetaRow>(
      `SELECT slug, title, summary, content, category, published_at, created_at
       FROM news_articles
       WHERE (id::text = $1 OR LOWER(slug) = LOWER($1))
         AND status = 'published'
       LIMIT 1`,
      [decoded]
    )

    const article = res.rows[0]
    if (!article) {
      return {
        title: "Berita & Informasi | JellyWatch Pro",
        description: "Berita dan peringatan dini pemantauan pesisir JellyWatch Pro.",
        openGraph: {
          title: "Berita & Informasi | JellyWatch Pro",
          description: "Berita dan peringatan dini pemantauan pesisir JellyWatch Pro.",
          images: [{ url: ogLogoUrl, width: 1200, height: 630, alt: "JellyWatch Pro" }],
        },
        twitter: {
          card: "summary_large_image",
          title: "Berita & Informasi | JellyWatch Pro",
          description: "Berita dan peringatan dini pemantauan pesisir JellyWatch Pro.",
          images: [ogLogoUrl],
        },
      }
    }

    const description =
      article.summary?.trim() || stripHtmlToText(article.content).slice(0, 200)
    const articleUrl = `${baseUrl}/news/${article.slug}`

    return {
      title: `${article.title} | JellyWatch Pro`,
      description,
      openGraph: {
        title: article.title,
        description,
        url: articleUrl,
        siteName: "JellyWatch Pro",
        type: "article",
        publishedTime: article.published_at || article.created_at,
        section: article.category,
        images: [
          {
            url: ogLogoUrl,
            width: 1200,
            height: 630,
            alt: "JellyWatch Pro Logo",
          },
        ],
      },
      twitter: {
        card: "summary_large_image",
        title: article.title,
        description,
        images: [ogLogoUrl],
      },
    }
  } catch (err) {
    console.error("generateMetadata(/news/[slug]) Error:", err)
    return {
      title: "Berita & Informasi | JellyWatch Pro",
      openGraph: {
        images: [{ url: ogLogoUrl, width: 1200, height: 630, alt: "JellyWatch Pro" }],
      },
    }
  }
}

export default async function NewsDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  return <NewsDetailClient slug={slug} />
}
