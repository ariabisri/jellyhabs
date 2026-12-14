"use client"

import * as React from "react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
} from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  AlertCircle,
  Anchor,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Edit,
  ExternalLink,
  FileText,
  Loader2,
  Newspaper,
  Pin,
  Plus,
  Search,
  Trash2,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { useAuth } from "@/lib/auth-context"
import {
  ImportedDocxDraft,
  NewsArticleItem,
  NewsFormDialog,
  NewsStationOption,
} from "@/components/news/news-form-dialog"
import { NEWS_CATEGORIES } from "@/lib/news-shared"

function categoryBadgeClass(category: string): string {
  switch (category) {
    case "Peringatan Dini":
      return "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/25"
    case "Edukasi":
      return "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25"
    case "Rilis Media":
      return "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/25"
    default:
      return "bg-primary/10 text-primary border-primary/25"
  }
}

export default function NewsPage() {
  const { authenticated } = useAuth()

  const [articles, setArticles] = React.useState<NewsArticleItem[]>([])
  const [stations, setStations] = React.useState<NewsStationOption[]>([])
  const [loading, setLoading] = React.useState(true)

  const [searchQuery, setSearchQuery] = React.useState("")
  const [selectedCategory, setSelectedCategory] = React.useState("all")
  const [selectedStation, setSelectedStation] = React.useState("all")
  const [selectedStatus, setSelectedStatus] = React.useState("all")

  const [isFormOpen, setIsFormOpen] = React.useState(false)
  const [editingArticle, setEditingArticle] = React.useState<NewsArticleItem | null>(null)
  const [initialImportDraft, setInitialImportDraft] = React.useState<ImportedDocxDraft | null>(null)
  const [importingWordHeader, setImportingWordHeader] = React.useState(false)
  const headerDocxInputRef = React.useRef<HTMLInputElement | null>(null)

  const [deleteTarget, setDeleteTarget] = React.useState<NewsArticleItem | null>(null)
  const [deleting, setDeleting] = React.useState(false)

  const [banner, setBanner] = React.useState<{ type: "success" | "error"; message: string } | null>(
    null
  )

  const showBanner = (type: "success" | "error", message: string) => {
    setBanner({ type, message })
    setTimeout(() => {
      setBanner((prev) => (prev?.message === message ? null : prev))
    }, 4500)
  }

  const fetchArticles = React.useCallback(async () => {
    try {
      setLoading(true)
      const params = new URLSearchParams()
      if (searchQuery.trim()) params.set("q", searchQuery.trim())
      if (selectedCategory !== "all") params.set("category", selectedCategory)
      if (selectedStation !== "all") params.set("station_id", selectedStation)
      if (authenticated && selectedStatus !== "all") params.set("status", selectedStatus)

      const res = await fetch(`/api/news?${params.toString()}`)
      const data = await res.json()
      if (data.success && Array.isArray(data.data)) {
        setArticles(data.data)
      }
    } catch (err) {
      console.error("Error fetching news:", err)
    } finally {
      setLoading(false)
    }
  }, [searchQuery, selectedCategory, selectedStation, selectedStatus, authenticated])

  React.useEffect(() => {
    const timer = setTimeout(() => {
      fetchArticles()
    }, 150)
    return () => clearTimeout(timer)
  }, [fetchArticles])

  React.useEffect(() => {
    let cancelled = false
    fetch("/api/stations?status=aktif")
      .then((res) => res.json())
      .then((data) => {
        if (!cancelled && data.success && Array.isArray(data.data)) {
          setStations(data.data)
        }
      })
      .catch((err) => console.error("Error fetching stations:", err))
    return () => {
      cancelled = true
    }
  }, [])

  const handleHeaderDocxImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ""
    if (!file) return

    if (!file.name.toLowerCase().endsWith(".docx")) {
      showBanner("error", "Harap pilih berkas Microsoft Word berformat .docx")
      return
    }

    setImportingWordHeader(true)
    try {
      const fd = new FormData()
      fd.append("file", file)
      const res = await fetch("/api/news/import-docx", { method: "POST", body: fd })
      const data = await res.json()
      if (!res.ok || !data.success || !data.data) {
        showBanner("error", data.error || "Gagal mengimpor dokumen Word (.docx)")
        return
      }
      setEditingArticle(null)
      setInitialImportDraft(data.data as ImportedDocxDraft)
      setIsFormOpen(true)
    } catch (err) {
      console.error("Header docx import error:", err)
      showBanner("error", "Terjadi kesalahan jaringan saat mengimpor dokumen Word")
    } finally {
      setImportingWordHeader(false)
    }
  }

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      const res = await fetch(`/api/news/${deleteTarget.id}`, { method: "DELETE" })
      const data = await res.json()
      if (!res.ok || !data.success) {
        showBanner("error", data.error || "Gagal menghapus berita")
        return
      }
      setDeleteTarget(null)
      showBanner("success", data.message || "Berita berhasil dihapus")
      fetchArticles()
    } catch (err) {
      console.error("Error deleting article:", err)
      showBanner("error", "Terjadi kesalahan jaringan saat menghapus berita")
    } finally {
      setDeleting(false)
    }
  }

  const isDefaultView =
    !searchQuery.trim() &&
    selectedCategory === "all" &&
    selectedStation === "all" &&
    selectedStatus === "all"

  const featuredArticle =
    isDefaultView && articles.length > 0 && articles[0].status === "published" ? articles[0] : null
  const gridArticles = featuredArticle ? articles.slice(1) : articles

  return (
    <div className="flex flex-col gap-6 pb-8">
      {/* Banner */}
      {banner && (
        <div
          className={cn(
            "p-3 text-sm rounded-lg flex items-center gap-2 border transition-all",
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

      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight flex items-center gap-2.5">
            <Newspaper className="h-7 w-7 text-primary" />
            Berita &amp; Informasi
          </h1>
          <p className="text-muted-foreground text-sm mt-1">
            Liputan lapangan, peringatan dini pesisir, rilis media, dan edukasi seputar HABs serta ubur-ubur.
          </p>
        </div>

        {authenticated && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              variant="outline"
              disabled={importingWordHeader}
              onClick={() => headerDocxInputRef.current?.click()}
            >
              {importingWordHeader ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin text-primary" />
              ) : (
                <FileText className="mr-2 h-4 w-4 text-primary" />
              )}
              {importingWordHeader ? "Memproses Word..." : "Impor Word (.docx)"}
            </Button>
            <input
              ref={headerDocxInputRef}
              type="file"
              accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              className="hidden"
              onChange={handleHeaderDocxImport}
            />
            <Button
              onClick={() => {
                setEditingArticle(null)
                setInitialImportDraft(null)
                setIsFormOpen(true)
              }}
            >
              <Plus className="mr-2 h-4 w-4" />
              Tulis Berita
            </Button>
          </div>
        )}
      </div>

      {/* Category Pills & Search/Filter Bar */}
      <Card>
        <CardContent className="p-4 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            {["all", ...NEWS_CATEGORIES].map((cat) => {
              const active = selectedCategory === cat
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={cn(
                    "px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer",
                    active
                      ? "bg-primary text-primary-foreground border-primary shadow-2xs"
                      : "bg-muted/30 text-muted-foreground border-border hover:text-foreground hover:bg-muted/60"
                  )}
                >
                  {cat === "all" ? "Semua Kategori" : cat}
                </button>
              )
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
            <div className="relative lg:col-span-2">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Cari judul, ringkasan, isi, atau sumber berita..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 h-9"
              />
            </div>

            <Select value={selectedStation} onValueChange={(v) => v && setSelectedStation(v)}>
              <SelectTrigger className="w-full h-9 px-3">
                <SelectValue placeholder="Semua Stasiun">
                  {selectedStation === "all"
                    ? "Semua Stasiun"
                    : stations.find((s) => s.id === selectedStation)?.name || "Filter Stasiun"}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua Stasiun</SelectItem>
                {stations.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.station_code} — {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {authenticated && (
              <Select value={selectedStatus} onValueChange={(v) => v && setSelectedStatus(v)}>
                <SelectTrigger className="w-full h-9 px-3">
                  <SelectValue placeholder="Semua Status">
                    {selectedStatus === "all"
                      ? "Semua Status"
                      : selectedStatus === "published"
                      ? "Terbit (Publik)"
                      : "Draft (Internal)"}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Semua Status</SelectItem>
                  <SelectItem value="published">Terbit (Publik)</SelectItem>
                  <SelectItem value="draft">Draft (Internal)</SelectItem>
                </SelectContent>
              </Select>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Content */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-20 gap-3 text-muted-foreground">
          <Loader2 className="h-7 w-7 animate-spin text-primary" />
          <span className="text-sm">Memuat daftar berita...</span>
        </div>
      ) : articles.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="py-16 flex flex-col items-center justify-center text-center gap-3">
            <Newspaper className="h-12 w-12 text-muted-foreground/35" />
            <div>
              <h3 className="font-semibold text-base">Belum ada berita yang sesuai</h3>
              <p className="text-xs text-muted-foreground mt-1 max-w-md">
                {authenticated
                  ? "Klik tombol 'Tulis Berita' untuk menerbitkan berita lapangan, peringatan dini, atau artikel edukasi."
                  : "Belum ada berita atau informasi terbaru yang diterbitkan pada kategori ini."}
              </p>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          {/* Featured Top Article */}
          {featuredArticle && (
            <Card className="overflow-hidden border-primary/25 shadow-sm">
              <div className="grid grid-cols-1 lg:grid-cols-12">
                <Link
                  href={`/news/${featuredArticle.slug}`}
                  className="lg:col-span-5 h-56 lg:h-auto min-h-[220px] bg-muted/30 relative overflow-hidden group block"
                >
                  {featuredArticle.cover_image_url ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={featuredArticle.cover_image_url}
                      alt={featuredArticle.title}
                      className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : (
                    <div className="h-full w-full bg-gradient-to-br from-primary/20 via-cyan-500/10 to-indigo-500/20 flex items-center justify-center">
                      <Newspaper className="h-14 w-14 text-primary/40" />
                    </div>
                  )}
                  {featuredArticle.is_pinned && (
                    <span className="absolute top-3 left-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-500 text-white shadow">
                      <Pin className="h-3 w-3" />
                      Sorotan Utama
                    </span>
                  )}
                </Link>

                <CardContent className="lg:col-span-7 p-6 flex flex-col justify-between gap-4">
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <Badge variant="outline" className={categoryBadgeClass(featuredArticle.category)}>
                        {featuredArticle.category}
                      </Badge>
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5" />
                        {new Date(
                          featuredArticle.published_at || featuredArticle.created_at
                        ).toLocaleDateString("id-ID", {
                          day: "2-digit",
                          month: "long",
                          year: "numeric",
                        })}
                      </span>
                      {featuredArticle.station_name && (
                        <span className="inline-flex items-center gap-1 text-primary font-medium">
                          <Anchor className="h-3.5 w-3.5" />
                          {featuredArticle.station_name}
                        </span>
                      )}
                    </div>

                    <Link href={`/news/${featuredArticle.slug}`} className="block group">
                      <h2 className="text-xl sm:text-2xl font-bold tracking-tight group-hover:text-primary transition-colors">
                        {featuredArticle.title}
                      </h2>
                    </Link>

                    {featuredArticle.summary && (
                      <p className="text-sm text-muted-foreground leading-relaxed line-clamp-3">
                        {featuredArticle.summary}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-border/60">
                    <div className="text-xs text-muted-foreground">
                      <span>
                        Sumber:{" "}
                        <strong className="text-foreground">
                          {featuredArticle.source_name ||
                            featuredArticle.author_name ||
                            "Redaksi JellyHABs"}
                        </strong>
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      {authenticated && (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setEditingArticle(featuredArticle)
                              setIsFormOpen(true)
                            }}
                          >
                            <Edit className="h-3.5 w-3.5 mr-1" />
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="text-destructive hover:text-destructive"
                            onClick={() => setDeleteTarget(featuredArticle)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </>
                      )}
                      <Link href={`/news/${featuredArticle.slug}`}>
                        <Button size="sm">
                          Baca Selengkapnya
                          <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                        </Button>
                      </Link>
                    </div>
                  </div>
                </CardContent>
              </div>
            </Card>
          )}

          {/* Grid Articles */}
          {gridArticles.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {gridArticles.map((article) => {
                const displayDate = new Date(
                  article.published_at || article.created_at
                ).toLocaleDateString("id-ID", {
                  day: "2-digit",
                  month: "short",
                  year: "numeric",
                })
                return (
                  <Card
                    key={article.id}
                    className="overflow-hidden flex flex-col hover:border-primary/40 hover:shadow-md transition-all"
                  >
                    <Link
                      href={`/news/${article.slug}`}
                      className="h-44 w-full bg-muted/30 relative overflow-hidden group block"
                    >
                      {article.cover_image_url ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={article.cover_image_url}
                          alt={article.title}
                          className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      ) : (
                        <div className="h-full w-full bg-gradient-to-br from-primary/15 via-cyan-500/10 to-indigo-500/15 flex items-center justify-center">
                          <Newspaper className="h-10 w-10 text-primary/40" />
                        </div>
                      )}

                      <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                        {article.is_pinned && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500 text-white shadow">
                            <Pin className="h-2.5 w-2.5" />
                            Disematkan
                          </span>
                        )}
                        {article.status === "draft" && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-800/85 text-white">
                            Draft
                          </span>
                        )}
                      </div>
                    </Link>

                    <CardContent className="p-4 flex-1 flex flex-col gap-2.5">
                      <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                        <Badge variant="outline" className={cn("text-[10px]", categoryBadgeClass(article.category))}>
                          {article.category}
                        </Badge>
                        <span>{displayDate}</span>
                      </div>

                      <Link href={`/news/${article.slug}`} className="group">
                        <h3 className="font-bold text-base leading-snug line-clamp-2 group-hover:text-primary transition-colors">
                          {article.title}
                        </h3>
                      </Link>

                      {article.summary && (
                        <p className="text-xs text-muted-foreground line-clamp-3 flex-1 leading-relaxed">
                          {article.summary}
                        </p>
                      )}

                      {article.station_name && (
                        <div className="text-[11px] text-primary font-medium flex items-center gap-1">
                          <Anchor className="h-3 w-3 shrink-0" />
                          <span className="truncate">{article.station_name}</span>
                        </div>
                      )}

                      <div className="pt-2.5 mt-auto border-t border-border/50 flex items-center justify-between gap-2">
                        <Link
                          href={`/news/${article.slug}`}
                          className="text-xs font-semibold text-primary inline-flex items-center gap-1 hover:underline"
                        >
                          Baca Selengkapnya
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>

                        <div className="flex items-center gap-1">
                          {article.source_url && (
                            <a
                              href={article.source_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-1.5 rounded-md text-muted-foreground hover:text-primary hover:bg-muted transition-colors"
                              title="Buka Sumber Asli"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          )}
                          {authenticated && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingArticle(article)
                                  setIsFormOpen(true)
                                }}
                                className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                                title="Edit Berita"
                              >
                                <Edit className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(article)}
                                className="p-1.5 rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                                title="Hapus Berita"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* Modal Tulis / Edit Berita */}
      <NewsFormDialog
        open={isFormOpen}
        onOpenChange={(open) => {
          setIsFormOpen(open)
          if (!open) setInitialImportDraft(null)
        }}
        stations={stations}
        editingArticle={editingArticle}
        initialImportDraft={initialImportDraft}
        onSaved={(msg) => {
          showBanner("success", msg)
          fetchArticles()
        }}
      />

      {/* Modal Konfirmasi Hapus */}
      <Dialog open={Boolean(deleteTarget)} onOpenChange={(v) => !v && setDeleteTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <Trash2 className="h-5 w-5" />
              Hapus Berita?
            </DialogTitle>
            <DialogDescription>
              Berita <strong>&ldquo;{deleteTarget?.title}&rdquo;</strong> beserta foto sampul yang tidak terpakai di penyimpanan akan dihapus secara permanen.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)} disabled={deleting}>
              Batal
            </Button>
            <Button variant="destructive" onClick={handleDeleteConfirm} disabled={deleting}>
              {deleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Hapus Berita
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
