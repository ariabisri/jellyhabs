"use client"

import * as React from "react"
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
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Download,
  FileText,
  Image as ImageIcon,
  Loader2,
  Newspaper,
  Pin,
  Upload,
  X,
} from "lucide-react"
import { RichTextEditor } from "@/components/news/rich-text-editor"
import { getPlainTextFromHtml, NEWS_CATEGORIES } from "@/lib/news-shared"

export const NEWS_CATEGORY_OPTIONS = NEWS_CATEGORIES

export interface NewsArticleItem {
  id: string
  slug: string
  title: string
  summary: string | null
  content: string
  category: string
  cover_image_url: string | null
  station_id: string | null
  station_code?: string | null
  station_name?: string | null
  station_city?: string | null
  station_province?: string | null
  source_name: string | null
  source_url: string | null
  status: "published" | "draft"
  is_pinned: boolean
  published_at: string | null
  created_at: string
  updated_at: string
  author_name?: string | null
}

export interface NewsStationOption {
  id: string
  station_code: string
  name: string
}

export interface ImportedDocxDraft {
  title?: string
  summary?: string
  content?: string
  cover_image_url?: string | null
  source_name?: string | null
  stats?: {
    images_uploaded: number
    has_cover_image: boolean
  }
}

interface NewsFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  stations: NewsStationOption[]
  editingArticle: NewsArticleItem | null
  initialImportDraft?: ImportedDocxDraft | null
  onSaved: (message: string, savedSlug?: string) => void
}

function toLocalDateInput(iso: string | null | undefined): string {
  if (!iso) return new Date().toISOString().slice(0, 10)
  const d = new Date(iso)
  if (isNaN(d.getTime())) return new Date().toISOString().slice(0, 10)
  return d.toISOString().slice(0, 10)
}

export function NewsFormDialog({
  open,
  onOpenChange,
  stations,
  editingArticle,
  initialImportDraft,
  onSaved,
}: NewsFormDialogProps) {
  const docxInputRef = React.useRef<HTMLInputElement | null>(null)
  const [title, setTitle] = React.useState("")
  const [category, setCategory] = React.useState<string>("Berita Lapangan")
  const [status, setStatus] = React.useState<"published" | "draft">("published")
  const [isPinned, setIsPinned] = React.useState(false)
  const [publishedDate, setPublishedDate] = React.useState("")
  const [stationId, setStationId] = React.useState("none")
  const [sourceName, setSourceName] = React.useState("")
  const [sourceUrl, setSourceUrl] = React.useState("")
  const [summary, setSummary] = React.useState("")
  const [content, setContent] = React.useState("")
  const [coverImageUrl, setCoverImageUrl] = React.useState("")

  const [photoFile, setPhotoFile] = React.useState<File | null>(null)
  const [photoPreview, setPhotoPreview] = React.useState<string | null>(null)
  const [submitting, setSubmitting] = React.useState(false)
  const [importingDocx, setImportingDocx] = React.useState(false)
  const [docxNotice, setDocxNotice] = React.useState<string | null>(null)
  const [formError, setFormError] = React.useState<string | null>(null)

  const applyImportedDraft = React.useCallback((draft: ImportedDocxDraft) => {
    if (draft.title) setTitle(draft.title)
    if (draft.summary) setSummary(draft.summary)
    if (draft.content) setContent(draft.content)
    if (draft.source_name) setSourceName(draft.source_name)
    if (draft.cover_image_url) {
      setCoverImageUrl(draft.cover_image_url)
      setPhotoPreview(draft.cover_image_url)
      setPhotoFile(null)
    } else {
      setCoverImageUrl("")
      setPhotoPreview(null)
      setPhotoFile(null)
    }
    const coverInfo = draft.stats?.has_cover_image ? "foto sampul terdeteksi, " : ""
    const imgTotal = draft.stats?.images_uploaded ?? 0
    setDocxNotice(
      `Dokumen Word berhasil dimuat (${coverInfo}${imgTotal} gambar diunggah ke penyimpanan). Silakan periksa sebelum menerbitkan.`
    )
  }, [])

  React.useEffect(() => {
    if (!open) return
    const timer = setTimeout(() => {
      setDocxNotice(null)
      if (editingArticle) {
        setTitle(editingArticle.title)
        setCategory(editingArticle.category || "Berita Lapangan")
        setStatus(editingArticle.status === "draft" ? "draft" : "published")
        setIsPinned(Boolean(editingArticle.is_pinned))
        setPublishedDate(toLocalDateInput(editingArticle.published_at || editingArticle.created_at))
        setStationId(editingArticle.station_id || "none")
        setSourceName(editingArticle.source_name || "")
        setSourceUrl(editingArticle.source_url || "")
        setSummary(editingArticle.summary || "")
        setContent(editingArticle.content || "")
        setCoverImageUrl(editingArticle.cover_image_url || "")
        setPhotoPreview(editingArticle.cover_image_url || null)
      } else {
        setTitle("")
        setCategory("Berita Lapangan")
        setStatus("published")
        setIsPinned(false)
        setPublishedDate(new Date().toISOString().slice(0, 10))
        setStationId("none")
        setSourceName("")
        setSourceUrl("")
        setSummary("")
        setContent("")
        setCoverImageUrl("")
        setPhotoPreview(null)
        if (initialImportDraft) {
          applyImportedDraft(initialImportDraft)
        }
      }
      setPhotoFile(null)
      setFormError(null)
    }, 0)
    return () => clearTimeout(timer)
  }, [open, editingArticle, initialImportDraft, applyImportedDraft])

  const handleDocxSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ""
    if (!file) return

    if (!file.name.toLowerCase().endsWith(".docx")) {
      setFormError("Harap pilih berkas Microsoft Word berformat .docx")
      return
    }
    if (file.size > 15 * 1024 * 1024) {
      setFormError("Ukuran berkas .docx maksimal 15 MB")
      return
    }

    setFormError(null)
    setDocxNotice(null)
    setImportingDocx(true)

    try {
      const fd = new FormData()
      fd.append("file", file)

      const res = await fetch("/api/news/import-docx", {
        method: "POST",
        body: fd,
      })
      const data = await res.json()
      if (!res.ok || !data.success || !data.data) {
        setFormError(data.error || "Gagal memproses dokumen Word (.docx)")
        return
      }

      applyImportedDraft(data.data as ImportedDocxDraft)
    } catch (err) {
      console.error("Import docx error:", err)
      setFormError("Terjadi kesalahan jaringan saat mengimpor dokumen Word")
    } finally {
      setImportingDocx(false)
    }
  }

  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    if (file.size > 5 * 1024 * 1024) {
      setFormError("Ukuran berkas foto sampul maksimal 5 MB")
      return
    }

    setFormError(null)
    setPhotoFile(file)
    const reader = new FileReader()
    reader.onloadend = () => {
      setPhotoPreview(reader.result as string)
    }
    reader.readAsDataURL(file)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError(null)

    if (title.trim().length < 5) {
      setFormError("Judul berita minimal 5 karakter")
      return
    }
    if (getPlainTextFromHtml(content).length < 20) {
      setFormError("Isi berita minimal 20 karakter teks")
      return
    }

    setSubmitting(true)
    try {
      let finalCoverUrl: string | null = coverImageUrl.trim() || null

      if (photoFile) {
        const fd = new FormData()
        fd.append("file", photoFile)
        fd.append("folder", "news")

        const uploadRes = await fetch("/api/upload", {
          method: "POST",
          body: fd,
        })
        const uploadData = await uploadRes.json()
        if (!uploadRes.ok || !uploadData.success) {
          setFormError(uploadData.error || "Gagal mengunggah foto sampul berita")
          setSubmitting(false)
          return
        }
        finalCoverUrl = uploadData.url
      }

      const payload = {
        title: title.trim(),
        category,
        status,
        is_pinned: isPinned,
        published_at: publishedDate ? new Date(`${publishedDate}T08:00:00`).toISOString() : null,
        station_id: stationId === "none" ? null : stationId,
        source_name: sourceName.trim() || null,
        source_url: sourceUrl.trim() || null,
        summary: summary.trim() || null,
        content: content.trim(),
        cover_image_url: finalCoverUrl,
      }

      const endpoint = editingArticle ? `/api/news/${editingArticle.id}` : "/api/news"
      const method = editingArticle ? "PUT" : "POST"

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const data = await res.json()

      if (!res.ok || !data.success) {
        setFormError(data.error || "Gagal menyimpan berita")
        setSubmitting(false)
        return
      }

      onOpenChange(false)
      onSaved(
        data.message || (editingArticle ? "Berita berhasil diperbarui" : "Berita berhasil dibuat"),
        data.data?.slug
      )
    } catch (err) {
      console.error("Error submitting news:", err)
      setFormError("Terjadi kesalahan jaringan saat menyimpan berita")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl max-h-[90vh] flex flex-col p-0 gap-0 overflow-hidden">
        <DialogHeader className="px-6 pt-6 pb-3 border-b shrink-0">
          <DialogTitle className="flex items-center gap-2 text-lg">
            <Newspaper className="h-5 w-5 text-primary" />
            {editingArticle ? "Edit Berita & Informasi" : "Tulis Berita / Informasi Baru"}
          </DialogTitle>
          <DialogDescription>
            Publikasikan laporan lapangan, peringatan dini, edukasi masyarakat, atau rilis media terkait pemantauan JellyHABs.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
            {formError && (
              <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-xs flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            {/* Impor Cepat dari Word (.docx) */}
            <div className="rounded-xl border border-primary/25 bg-primary/5 p-3.5 space-y-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-start gap-2.5">
                  <FileText className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-semibold text-foreground">
                      Impor Cepat dari Microsoft Word (.docx)
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Judul (Heading 1), foto pertama sebagai sampul, isi berita, gambar inline &amp; sumber akan terisi otomatis.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <a
                    href="/api/news/template"
                    download="Template_Berita_JellyHABs.docx"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border bg-background text-[11px] font-medium hover:bg-muted transition-colors"
                  >
                    <Download className="h-3.5 w-3.5 text-primary" />
                    Template .docx
                  </a>
                  <button
                    type="button"
                    disabled={importingDocx}
                    onClick={() => docxInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-[11px] font-semibold hover:bg-primary/90 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {importingDocx ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Upload className="h-3.5 w-3.5" />
                    )}
                    {importingDocx ? "Memproses..." : "Pilih File .docx"}
                  </button>
                  <input
                    ref={docxInputRef}
                    type="file"
                    accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                    className="hidden"
                    onChange={handleDocxSelect}
                  />
                </div>
              </div>

              {docxNotice && (
                <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-[11px] flex items-center gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  <span>{docxNotice}</span>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="news-title">
                Judul Berita <span className="text-destructive">*</span>
              </Label>
              <Input
                id="news-title"
                placeholder="Contoh: Kemunculan Ubur-ubur Terpantau di Pesisir Selatan Gunungkidul"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="news-category">Kategori</Label>
                <Select value={category} onValueChange={(v) => v && setCategory(v)}>
                  <SelectTrigger id="news-category" className="w-full h-10 px-3">
                    <SelectValue placeholder="Pilih Kategori">{category}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {NEWS_CATEGORY_OPTIONS.map((cat) => (
                      <SelectItem key={cat} value={cat}>
                        {cat}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="news-status">Status Publikasi</Label>
                <Select
                  value={status}
                  onValueChange={(v) => setStatus(v === "draft" ? "draft" : "published")}
                >
                  <SelectTrigger id="news-status" className="w-full h-10 px-3">
                    <SelectValue>
                      {status === "published" ? "Terbit (Publik)" : "Draft (Internal)"}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="published">Terbit (Publik)</SelectItem>
                    <SelectItem value="draft">Draft (Internal)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="news-date">Tanggal Publikasi</Label>
                <Input
                  id="news-date"
                  type="date"
                  value={publishedDate}
                  onChange={(e) => setPublishedDate(e.target.value)}
                  className="h-10"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-lg border bg-muted/20 px-3.5 py-2.5">
              <div className="flex items-center gap-2">
                <Pin className="h-4 w-4 text-amber-500 shrink-0" />
                <div>
                  <p className="text-xs font-semibold">Sematkan Berita Utama</p>
                  <p className="text-[11px] text-muted-foreground">
                    Berita yang disematkan tampil paling atas di halaman Berita &amp; Dashboard.
                  </p>
                </div>
              </div>
              <input
                type="checkbox"
                checked={isPinned}
                onChange={(e) => setIsPinned(e.target.checked)}
                className="h-4 w-4 accent-primary cursor-pointer"
                aria-label="Sematkan berita utama"
              />
            </div>

            {/* Cover Photo Upload (GCS Private Bucket + Proxy) */}
            <div className="space-y-2 pt-2 border-t">
              <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Camera className="h-4 w-4 text-primary" />
                Foto Sampul / Dokumentasi (Opsional)
              </Label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                <div className="flex flex-col items-center justify-center border-2 border-dashed border-border hover:border-primary/50 rounded-xl p-4 transition-colors bg-muted/10 text-center">
                  <Upload className="h-5 w-5 text-muted-foreground mb-1.5" />
                  <p className="text-xs font-medium text-foreground truncate max-w-full">
                    {photoFile ? photoFile.name : "Unggah Foto Sampul"}
                  </p>
                  <p className="text-[10px] text-muted-foreground mt-0.5">
                    JPG, PNG, WEBP (Maksimal 5 MB)
                  </p>
                  <label className="mt-2.5 inline-flex items-center justify-center text-xs font-semibold px-3 py-1.5 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 cursor-pointer shadow-xs">
                    Pilih Foto
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={handlePhotoSelect}
                    />
                  </label>
                </div>

                <div className="h-32 border rounded-xl overflow-hidden bg-muted/20 flex items-center justify-center relative">
                  {photoPreview ? (
                    <>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={photoPreview}
                        alt="Preview Sampul"
                        className="h-full w-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setPhotoFile(null)
                          setPhotoPreview(null)
                          setCoverImageUrl("")
                        }}
                        className="absolute top-2 right-2 p-1 rounded-full bg-black/60 text-white hover:bg-black/80 transition-colors"
                        title="Hapus Foto Sampul"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </>
                  ) : (
                    <div className="flex flex-col items-center text-muted-foreground text-xs">
                      <ImageIcon className="h-6 w-6 mb-1 opacity-40" />
                      <span>Pratinjau foto sampul</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-1">
                <Label htmlFor="news-cover-url" className="text-[11px] text-muted-foreground">
                  Atau tautan gambar langsung:
                </Label>
                <Input
                  id="news-cover-url"
                  placeholder="https://example.com/gambar.jpg atau /api/media/news/..."
                  value={coverImageUrl}
                  onChange={(e) => {
                    setCoverImageUrl(e.target.value)
                    if (!photoFile) {
                      setPhotoPreview(e.target.value || null)
                    }
                  }}
                  className="text-xs h-8"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="news-summary">Ringkasan Singkat (Opsional)</Label>
              <textarea
                id="news-summary"
                rows={2}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Ringkasan 1-2 kalimat untuk tampilan kartu berita (kosongkan agar dibuat otomatis dari isi)."
                className="w-full text-xs p-2.5 rounded-lg border bg-background resize-none focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>

            <div className="space-y-1.5">
              <Label>
                Isi Berita Lengkap <span className="text-destructive">*</span>
              </Label>
              <RichTextEditor
                value={content}
                onChange={setContent}
                onUploadError={(msg) => setFormError(msg)}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t">
              <div className="space-y-1.5">
                <Label htmlFor="news-station">Stasiun Monitoring Terkait (Opsional)</Label>
                <Select value={stationId} onValueChange={(v) => v && setStationId(v)}>
                  <SelectTrigger id="news-station" className="w-full h-10 px-3">
                    <SelectValue placeholder="Tidak dikaitkan">
                      {stationId === "none"
                        ? "Tidak dikaitkan ke stasiun"
                        : stations.find((s) => s.id === stationId)?.name || "Pilih Stasiun"}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Tidak dikaitkan ke stasiun</SelectItem>
                    {stations.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.station_code} — {s.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="news-source-name">Sumber / Penulis (Opsional)</Label>
                <Input
                  id="news-source-name"
                  placeholder="Misal: Tim Lapangan JellyHABs / SAR Baron / Kompas"
                  value={sourceName}
                  onChange={(e) => setSourceName(e.target.value)}
                  className="h-10"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="news-source-url">Tautan Sumber Asli (Opsional)</Label>
              <Input
                id="news-source-url"
                type="url"
                placeholder="https://..."
                value={sourceUrl}
                onChange={(e) => setSourceUrl(e.target.value)}
              />
            </div>
          </div>

          <DialogFooter className="px-6 py-4 border-t bg-muted/20 shrink-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              Batal
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {editingArticle ? "Simpan Perubahan" : status === "published" ? "Terbitkan Berita" : "Simpan Draft"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
