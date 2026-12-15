"use client"

import * as React from "react"
import { useEditor, EditorContent, type Editor } from "@tiptap/react"
import StarterKit from "@tiptap/starter-kit"
import ImageExtension from "@tiptap/extension-image"
import TextAlign from "@tiptap/extension-text-align"
import Placeholder from "@tiptap/extension-placeholder"
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Heading2,
  Heading3,
  ImagePlus,
  Italic,
  Link2,
  Link2Off,
  List,
  ListOrdered,
  Loader2,
  Minus,
  Quote,
  Redo2,
  Strikethrough,
  Underline as UnderlineIcon,
  Undo2,
  Upload,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { hasHtmlMarkup } from "@/lib/news-shared"

interface RichTextEditorProps {
  value: string
  onChange: (html: string) => void
  placeholder?: string
  onUploadError?: (msg: string) => void
}

function normalizeInitialContent(raw: string): string {
  if (!raw || !raw.trim()) return ""
  if (hasHtmlMarkup(raw)) return raw
  // Konversi teks polos lama menjadi paragraf HTML agar rapi di editor
  return raw
    .split(/\n{2,}/)
    .map((p) => `<p>${p.replace(/\n/g, "<br>")}</p>`)
    .join("")
}

interface ToolbarButtonProps {
  onClick: () => void
  active?: boolean
  disabled?: boolean
  title: string
  children: React.ReactNode
}

function ToolbarBtn({ onClick, active, disabled, title, children }: ToolbarButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={cn(
        "inline-flex items-center justify-center h-7 w-7 rounded-md text-xs transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed",
        active
          ? "bg-primary text-primary-foreground shadow-2xs"
          : "text-muted-foreground hover:text-foreground hover:bg-muted"
      )}
    >
      {children}
    </button>
  )
}

export function RichTextEditor({
  value,
  onChange,
  placeholder = "Tuliskan kronologi, hasil temuan lapangan, imbauan keselamatan, atau informasi edukasi...",
  onUploadError,
}: RichTextEditorProps) {
  const fileInputRef = React.useRef<HTMLInputElement | null>(null)
  const editorRef = React.useRef<Editor | null>(null)
  const [uploadingImage, setUploadingImage] = React.useState(false)

  const [showLinkBar, setShowLinkBar] = React.useState(false)
  const [linkUrl, setLinkUrl] = React.useState("")

  const [showImageBar, setShowImageBar] = React.useState(false)
  const [imageUrlInput, setImageUrlInput] = React.useState("")
  const [imageAltInput, setImageAltInput] = React.useState("")

  const uploadAndInsertImage = React.useCallback(
    async (file: File, targetEditor: Editor | null) => {
      if (!targetEditor) return

      const validMimes = ["image/jpeg", "image/png", "image/webp", "image/gif"]
      if (!validMimes.includes(file.type)) {
        onUploadError?.("Format gambar isi berita harus JPG, PNG, WEBP, atau GIF")
        return
      }
      if (file.size > 5 * 1024 * 1024) {
        onUploadError?.("Ukuran gambar maksimal 5 MB")
        return
      }

      setUploadingImage(true)
      try {
        const fd = new FormData()
        fd.append("file", file)
        fd.append("folder", "news")

        const res = await fetch("/api/upload", { method: "POST", body: fd })
        const data = await res.json()
        if (!res.ok || !data.success || !data.url) {
          onUploadError?.(data.error || "Gagal mengunggah gambar ke server")
          return
        }

        targetEditor
          .chain()
          .focus()
          .setImage({
            src: data.url,
            alt: imageAltInput.trim() || file.name.replace(/\.[^.]+$/, ""),
          })
          .run()
        setShowImageBar(false)
        setImageAltInput("")
      } catch (err) {
        console.error("Inline image upload error:", err)
        onUploadError?.("Terjadi kesalahan jaringan saat mengunggah gambar")
      } finally {
        setUploadingImage(false)
      }
    },
    [imageAltInput, onUploadError]
  )

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        link: {
          openOnClick: false,
          autolink: true,
          HTMLAttributes: {
            rel: "noopener noreferrer",
            target: "_blank",
          },
        },
        underline: {},
      }),
      ImageExtension.configure({
        allowBase64: false,
      }),
      TextAlign.configure({
        types: ["heading", "paragraph"],
      }),
      Placeholder.configure({
        placeholder,
      }),
    ],
    content: normalizeInitialContent(value),
    editorProps: {
      attributes: {
        class:
          "news-prose min-h-[220px] max-h-[380px] overflow-y-auto px-3.5 py-3 text-sm focus:outline-none",
      },
      handlePaste: (_view, event) => {
        const files = Array.from(event.clipboardData?.files || [])
        const imgFile = files.find((f) => f.type.startsWith("image/"))
        if (imgFile) {
          event.preventDefault()
          void uploadAndInsertImage(imgFile, editorRef.current)
          return true
        }
        return false
      },
      handleDrop: (_view, event) => {
        const files = Array.from(event.dataTransfer?.files || [])
        const imgFile = files.find((f) => f.type.startsWith("image/"))
        if (imgFile) {
          event.preventDefault()
          void uploadAndInsertImage(imgFile, editorRef.current)
          return true
        }
        return false
      },
    },
    onCreate: ({ editor: ed }) => {
      editorRef.current = ed
    },
    onDestroy: () => {
      editorRef.current = null
    },
    onUpdate: ({ editor: ed }) => {
      onChange(ed.getHTML())
    },
  })

  // Sinkronisasi ulang jika value dari luar di-reset / ganti artikel edit
  React.useEffect(() => {
    if (!editor) return
    const normalizedIncoming = normalizeInitialContent(value)
    const currentHtml = editor.getHTML()
    if (normalizedIncoming !== currentHtml) {
      // Hindari loop saat user mengetik jika teks sama
      if (!value && editor.isEmpty) return
      editor.commands.setContent(normalizedIncoming, { emitUpdate: false })
    }
  }, [value, editor])

  const handleApplyLink = () => {
    if (!editor) return
    const trimmed = linkUrl.trim()
    if (!trimmed) {
      editor.chain().focus().unsetLink().run()
      setShowLinkBar(false)
      return
    }
    const safeUrl = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
    editor.chain().focus().extendMarkRange("link").setLink({ href: safeUrl }).run()
    setShowLinkBar(false)
    setLinkUrl("")
  }

  const handleInsertImageUrl = () => {
    if (!editor) return
    const trimmed = imageUrlInput.trim()
    if (!trimmed) return
    editor
      .chain()
      .focus()
      .setImage({ src: trimmed, alt: imageAltInput.trim() || "Gambar berita" })
      .run()
    setImageUrlInput("")
    setImageAltInput("")
    setShowImageBar(false)
  }

  return (
    <div className="rounded-xl border bg-background overflow-hidden focus-within:ring-2 focus-within:ring-primary/50">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-1 px-2.5 py-2 border-b bg-muted/30">
        <ToolbarBtn
          onClick={() => editor?.chain().focus().undo().run()}
          disabled={!editor?.can().undo()}
          title="Urungkan (Undo)"
        >
          <Undo2 className="h-3.5 w-3.5" />
        </ToolbarBtn>
        <ToolbarBtn
          onClick={() => editor?.chain().focus().redo().run()}
          disabled={!editor?.can().redo()}
          title="Ulangi (Redo)"
        >
          <Redo2 className="h-3.5 w-3.5" />
        </ToolbarBtn>

        <div className="h-4 w-px bg-border mx-0.5" />

        <ToolbarBtn
          onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}
          active={editor?.isActive("heading", { level: 2 })}
          title="Subjudul Besar (H2)"
        >
          <Heading2 className="h-3.5 w-3.5" />
        </ToolbarBtn>
        <ToolbarBtn
          onClick={() => editor?.chain().focus().toggleHeading({ level: 3 }).run()}
          active={editor?.isActive("heading", { level: 3 })}
          title="Subjudul Kecil (H3)"
        >
          <Heading3 className="h-3.5 w-3.5" />
        </ToolbarBtn>

        <div className="h-4 w-px bg-border mx-0.5" />

        <ToolbarBtn
          onClick={() => editor?.chain().focus().toggleBold().run()}
          active={editor?.isActive("bold")}
          title="Tebal (Bold)"
        >
          <Bold className="h-3.5 w-3.5" />
        </ToolbarBtn>
        <ToolbarBtn
          onClick={() => editor?.chain().focus().toggleItalic().run()}
          active={editor?.isActive("italic")}
          title="Miring (Italic)"
        >
          <Italic className="h-3.5 w-3.5" />
        </ToolbarBtn>
        <ToolbarBtn
          onClick={() => editor?.chain().focus().toggleUnderline().run()}
          active={editor?.isActive("underline")}
          title="Garis Bawah (Underline)"
        >
          <UnderlineIcon className="h-3.5 w-3.5" />
        </ToolbarBtn>
        <ToolbarBtn
          onClick={() => editor?.chain().focus().toggleStrike().run()}
          active={editor?.isActive("strike")}
          title="Coret (Strikethrough)"
        >
          <Strikethrough className="h-3.5 w-3.5" />
        </ToolbarBtn>

        <div className="h-4 w-px bg-border mx-0.5" />

        <ToolbarBtn
          onClick={() => editor?.chain().focus().setTextAlign("left").run()}
          active={editor?.isActive({ textAlign: "left" })}
          title="Rata Kiri"
        >
          <AlignLeft className="h-3.5 w-3.5" />
        </ToolbarBtn>
        <ToolbarBtn
          onClick={() => editor?.chain().focus().setTextAlign("center").run()}
          active={editor?.isActive({ textAlign: "center" })}
          title="Rata Tengah"
        >
          <AlignCenter className="h-3.5 w-3.5" />
        </ToolbarBtn>
        <ToolbarBtn
          onClick={() => editor?.chain().focus().setTextAlign("right").run()}
          active={editor?.isActive({ textAlign: "right" })}
          title="Rata Kanan"
        >
          <AlignRight className="h-3.5 w-3.5" />
        </ToolbarBtn>
        <ToolbarBtn
          onClick={() => editor?.chain().focus().setTextAlign("justify").run()}
          active={editor?.isActive({ textAlign: "justify" })}
          title="Rata Kiri-Kanan"
        >
          <AlignJustify className="h-3.5 w-3.5" />
        </ToolbarBtn>

        <div className="h-4 w-px bg-border mx-0.5" />

        <ToolbarBtn
          onClick={() => editor?.chain().focus().toggleBulletList().run()}
          active={editor?.isActive("bulletList")}
          title="Daftar Poin"
        >
          <List className="h-3.5 w-3.5" />
        </ToolbarBtn>
        <ToolbarBtn
          onClick={() => editor?.chain().focus().toggleOrderedList().run()}
          active={editor?.isActive("orderedList")}
          title="Daftar Bernomor"
        >
          <ListOrdered className="h-3.5 w-3.5" />
        </ToolbarBtn>
        <ToolbarBtn
          onClick={() => editor?.chain().focus().toggleBlockquote().run()}
          active={editor?.isActive("blockquote")}
          title="Kutipan"
        >
          <Quote className="h-3.5 w-3.5" />
        </ToolbarBtn>
        <ToolbarBtn
          onClick={() => editor?.chain().focus().setHorizontalRule().run()}
          title="Garis Pemisah"
        >
          <Minus className="h-3.5 w-3.5" />
        </ToolbarBtn>

        <div className="h-4 w-px bg-border mx-0.5" />

        <ToolbarBtn
          onClick={() => {
            const existingHref = editor?.getAttributes("link")?.href || ""
            setLinkUrl(existingHref)
            setShowImageBar(false)
            setShowLinkBar((prev) => !prev)
          }}
          active={showLinkBar || editor?.isActive("link")}
          title="Sisipkan / Edit Tautan"
        >
          <Link2 className="h-3.5 w-3.5" />
        </ToolbarBtn>
        {editor?.isActive("link") && (
          <ToolbarBtn
            onClick={() => editor.chain().focus().unsetLink().run()}
            title="Hapus Tautan"
          >
            <Link2Off className="h-3.5 w-3.5" />
          </ToolbarBtn>
        )}

        <button
          type="button"
          onClick={() => {
            setShowLinkBar(false)
            setShowImageBar((prev) => !prev)
          }}
          disabled={uploadingImage}
          className={cn(
            "ml-auto inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md text-[11px] font-semibold border transition-colors cursor-pointer",
            showImageBar
              ? "bg-primary text-primary-foreground border-primary"
              : "bg-background text-foreground border-border hover:bg-muted"
          )}
          title="Sisipkan Gambar ke Dalam Berita"
        >
          {uploadingImage ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <ImagePlus className="h-3.5 w-3.5 text-primary" />
          )}
          <span>{uploadingImage ? "Mengunggah..." : "Sisipkan Gambar"}</span>
        </button>
      </div>

      {/* Inline Link Input Bar */}
      {showLinkBar && (
        <div className="flex flex-wrap items-center gap-2 px-3 py-2 border-b bg-muted/20">
          <input
            type="url"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            placeholder="Masukkan URL tautan (https://...)"
            className="flex-1 min-w-[180px] h-7 px-2.5 text-xs rounded-md border bg-background focus:outline-none focus:ring-1 focus:ring-primary"
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault()
                handleApplyLink()
              }
            }}
          />
          <button
            type="button"
            onClick={handleApplyLink}
            className="h-7 px-2.5 rounded-md bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 cursor-pointer"
          >
            Terapkan
          </button>
          <button
            type="button"
            onClick={() => setShowLinkBar(false)}
            className="h-7 px-2 rounded-md border text-xs hover:bg-muted cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Inline Image Insert / Upload Bar */}
      {showImageBar && (
        <div className="space-y-2 px-3 py-2.5 border-b bg-muted/20">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={uploadingImage}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 h-7 px-3 rounded-md bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 cursor-pointer disabled:opacity-50"
            >
              {uploadingImage ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Upload className="h-3.5 w-3.5" />
              )}
              Unggah dari Perangkat (GCS)
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = ""
                if (file) {
                  void uploadAndInsertImage(file, editor)
                }
              }}
            />
            <span className="text-[11px] text-muted-foreground">
              atau tempel (Ctrl+V) / seret gambar langsung ke editor
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={imageAltInput}
              onChange={(e) => setImageAltInput(e.target.value)}
              placeholder="Keterangan gambar / alt (opsional)"
              className="w-48 h-7 px-2.5 text-xs rounded-md border bg-background focus:outline-none focus:ring-1 focus:ring-primary"
            />
            <input
              type="url"
              value={imageUrlInput}
              onChange={(e) => setImageUrlInput(e.target.value)}
              placeholder="Atau URL gambar: https://... / /api/media/..."
              className="flex-1 min-w-[180px] h-7 px-2.5 text-xs rounded-md border bg-background focus:outline-none focus:ring-1 focus:ring-primary"
            />
            <button
              type="button"
              onClick={handleInsertImageUrl}
              disabled={!imageUrlInput.trim()}
              className="h-7 px-2.5 rounded-md border bg-background text-xs font-semibold hover:bg-muted cursor-pointer disabled:opacity-40"
            >
              Sisipkan URL
            </button>
          </div>
        </div>
      )}

      {/* Editor Body */}
      <EditorContent editor={editor} />
    </div>
  )
}
