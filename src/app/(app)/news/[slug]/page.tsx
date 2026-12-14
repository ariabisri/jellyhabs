"use client"

import * as React from "react"
import { use } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  AlertCircle,
  Anchor,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Edit,
  ExternalLink,
  Loader2,
  Map,
  Newspaper,
  Pin,
  Trash2,
  User,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { useAuth } from "@/lib/auth-context"
import {
  NewsArticleItem,
  NewsFormDialog,
  NewsStationOption,
} from "@/components/news/news-form-dialog"
import { hasHtmlMarkup } from "@/lib/news-shared"

export default function NewsDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = use(params)
  const router = useRouter()
  const { authenticated } = useAuth()

  const [article, setArticle] = React.useState<NewsArticleItem | null>(null)
  const [stations, setStations] = React.useState<NewsStationOption[]>([])
  const [loading, setLoading] = React.useState(true)
  const [notFound, setNotFound] = React.useState(false)

  const [isEditOpen, setIsEditOpen] = React.useState(false)
  const [isDeleteOpen, setIsDeleteOpen] = React.useState(false)
  const [deleting, setDeleting] = React.useState(false)
  const [banner, setBanner] = React.useState<{ type: "success" | "error"; message: string } | null>(
    null
  )

  const loadArticle = React.useCallback(async () => {
    try {
      setLoading(true)
      setNotFound(false)
      const res = await fetch(`/api/news/${encodeURIComponent(slug)}`)
      const data = await res.json()
      if (res.status === 404 || !data.success) {
        setNotFound(true)
        setArticle(null)
      } else {
        setArticle(data.data)
      }
    } catch (err) {
      console.error("Error fetching article detail:", err)
      setNotFound(true)
    } finally {
      setLoading(false)
    }
  }, [slug])

  React.useEffect(() => {
    const timer = setTimeout(() => {
      loadArticle()
    }, 0)
    return () => clearTimeout(timer)
  }, [loadArticle])

  React.useEffect(() => {
    if (!authenticated) return
    let cancelled = false
    fetch("/api/stations?status=aktif")
      .then((r) => r.json())
      .then((d) => {
        if (!cancelled && d.success && Array.isArray(d.data)) {
          setStations(d.data)
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [authenticated])

  const handleDelete = async () => {
    if (!article) return
    setDeleting(true)
    try {
      const res = await fetch(`/api/news/${article.id}`, { method: "DELETE" })
      const data = await res.json()
      if (!res.ok || !data.success) {
        setBanner({ type: "error", message: data.error || "Gagal menghapus berita" })
        return
      }
      router.push("/news")
    } catch (err) {
      console.error("Error deleting article:", err)
      setBanner({ type: "error", message: "Terjadi kesalahan jaringan saat menghapus berita" })
    } finally {
      setDeleting(false)
    }
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-24 text-muted-foreground">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <p className="text-sm">Memuat artikel...</p>
      </div>
    )
  }

  if (notFound || !article) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 py-20 text-center">
        <Newspaper className="h-12 w-12 text-muted-foreground/40" />
        <h2 className="text-xl font-semibold text-muted-foreground">Berita tidak ditemukan</h2>
        <p className="text-sm text-muted-foreground max-w-md">
          Artikel yang Anda cari mungkin telah dihapus atau masih berstatus draft internal.
        </p>
        <Link href="/news">
          <Button variant="outline">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Kembali ke Berita &amp; Informasi
          </Button>
        </Link>
      </div>
    )
  }

  const displayDate = new Date(article.published_at || article.created_at).toLocaleDateString(
    "id-ID",
    {
      weekday: "long",
      day: "2-digit",
      month: "long",
      year: "numeric",
    }
  )

  return (
    <div className="flex flex-col gap-6 pb-10 max-w-4xl mx-auto">
      {banner && (
        <div
          className={cn(
            "p-3 text-sm rounded-lg flex items-center gap-2 border",
            banner.type === "success"
              ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
              : "bg-destructive/10 text-destructive border-destructive/20"
          )}
        >
          {banner.type === "success" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span className="font-medium">{banner.message}</span>
        </div>
      )}

      {/* Breadcrumb & Top Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Link href="/dashboard" className="hover:text-primary transition-colors">
            Dashboard
          </Link>
          <ChevronRight className="h-3.5 w-3.5" />
          <Link href="/news" className="hover:text-primary transition-colors">
            Berita &amp; Informasi
          </Link>
          <ChevronRight className="h-3.5 w-3.5" />
          <span className="font-semibold text-foreground truncate max-w-[200px] sm:max-w-[320px]">
            {article.title}
          </span>
        </nav>

        <div className="flex items-center gap-2">
          <Link href="/news">
            <Button variant="outline" size="sm">
              <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
              Semua Berita
            </Button>
          </Link>
          {authenticated && (
            <>
              <Button size="sm" variant="outline" onClick={() => setIsEditOpen(true)}>
                <Edit className="mr-1.5 h-3.5 w-3.5" />
                Edit
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="text-destructive hover:text-destructive"
                onClick={() => setIsDeleteOpen(true)}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Article Container */}
      <article className="space-y-6">
        <header className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="bg-primary/10 text-primary border-primary/25">
              {article.category}
            </Badge>
            {article.is_pinned && (
              <Badge className="bg-amber-500 text-white hover:bg-amber-500">
                <Pin className="mr-1 h-3 w-3" />
                Disematkan
              </Badge>
            )}
            {article.status === "draft" && (
              <Badge variant="secondary">Draft (Internal)</Badge>
            )}
          </div>

          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight leading-snug">
            {article.title}
          </h1>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-muted-foreground pt-1">
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 text-primary" />
              {displayDate}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <User className="h-3.5 w-3.5 text-primary" />
              {article.source_name || article.author_name || "Redaksi JellyHABs"}
            </span>
            {article.station_name && (
              <Link
                href={`/monitoring/stations/${article.station_code || article.station_id}`}
                className="inline-flex items-center gap-1.5 text-primary font-medium hover:underline"
              >
                <Anchor className="h-3.5 w-3.5" />
                {article.station_name}
              </Link>
            )}
          </div>
        </header>

        {article.cover_image_url && (
          <div className="rounded-2xl overflow-hidden border bg-muted/20 max-h-[440px]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={article.cover_image_url}
              alt={article.title}
              className="w-full h-full max-h-[440px] object-cover"
            />
          </div>
        )}

        {article.summary && (
          <div className="rounded-xl border-l-4 border-primary bg-primary/5 p-4 text-sm text-foreground/90 leading-relaxed">
            {article.summary}
          </div>
        )}

        <Card>
          <CardContent className="p-6 sm:p-8">
            {hasHtmlMarkup(article.content) ? (
              <div
                className="news-prose"
                dangerouslySetInnerHTML={{ __html: article.content }}
              />
            ) : (
              <div className="news-prose whitespace-pre-line">
                {article.content}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Related Station & External Source Cards */}
        {(article.station_id || article.source_url) && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {article.station_id && article.station_name && (
              <Card className="bg-muted/20">
                <CardContent className="p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Stasiun Terkait
                    </p>
                    <p className="font-bold text-sm truncate mt-0.5">{article.station_name}</p>
                    {(article.station_city || article.station_province) && (
                      <p className="text-xs text-muted-foreground truncate">
                        {[article.station_city, article.station_province].filter(Boolean).join(", ")}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Link href={`/monitoring/stations/${article.station_code || article.station_id}`}>
                      <Button size="sm" variant="outline" className="text-xs">
                        <Anchor className="h-3.5 w-3.5 mr-1" />
                        Stasiun
                      </Button>
                    </Link>
                    <Link href="/webgis">
                      <Button size="sm" variant="outline" className="text-xs">
                        <Map className="h-3.5 w-3.5" />
                      </Button>
                    </Link>
                  </div>
                </CardContent>
              </Card>
            )}

            {article.source_url && (
              <Card className="bg-muted/20">
                <CardContent className="p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Referensi Sumber Asli
                    </p>
                    <p className="font-semibold text-sm truncate mt-0.5">
                      {article.source_name || "Tautan Sumber Eksternal"}
                    </p>
                  </div>
                  <a
                    href={article.source_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="shrink-0"
                  >
                    <Button size="sm" variant="outline" className="text-xs">
                      Buka Tautan
                      <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
                    </Button>
                  </a>
                </CardContent>
              </Card>
            )}
          </div>
        )}
      </article>

      {/* Edit Modal */}
      <NewsFormDialog
        open={isEditOpen}
        onOpenChange={setIsEditOpen}
        stations={stations}
        editingArticle={article}
        onSaved={(msg, savedSlug) => {
          setBanner({ type: "success", message: msg })
          if (savedSlug && savedSlug !== slug) {
            router.replace(`/news/${savedSlug}`)
          } else {
            loadArticle()
          }
        }}
      />

      {/* Delete Modal */}
      <Dialog open={isDeleteOpen} onOpenChange={setIsDeleteOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <Trash2 className="h-5 w-5" />
              Hapus Berita?
            </DialogTitle>
            <DialogDescription>
              Berita <strong>&ldquo;{article.title}&rdquo;</strong> akan dihapus permanen.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDeleteOpen(false)} disabled={deleting}>
              Batal
            </Button>
            <Button variant="destructive" onClick={handleDelete} disabled={deleting}>
              {deleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Hapus
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
