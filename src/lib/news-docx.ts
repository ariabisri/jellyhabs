import mammoth from "mammoth"
import {
  AlignmentType,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  TextRun,
} from "docx"
import { saveMediaFile } from "@/lib/gcs"
import { sanitizeNewsHtml, stripHtmlToText } from "@/lib/news"

interface ExtractedDocxImage {
  placeholder: string
  buffer: Buffer
  contentType: string
  index: number
}

export interface ParsedNewsDocxResult {
  title: string
  summary: string
  content: string
  cover_image_url: string | null
  source_name: string | null
  stats: {
    images_uploaded: number
    has_cover_image: boolean
    warnings: string[]
  }
}

function isPhotoCreditLine(text: string): boolean {
  const cleaned = text.trim()
  if (!cleaned || cleaned.length > 90) return false
  return /^\(?\s*(?:foto|sumber\s*foto|dokumentasi|dok\.?|credit)\s*[:\-]/i.test(cleaned)
}

function extractSourceCredit(text: string): string | null {
  const cleaned = text.trim()
  if (!cleaned || cleaned.length > 220) return null
  const match = cleaned.match(
    /^\(?\s*(?:sumber\s*(?:berita)?|penulis|author|kontributor)\s*[:\-]\s*(.+?)\s*\)?$/i
  )
  if (!match) return null
  return match[1].replace(/\)+$/, "").trim() || null
}

/**
 * Mengubah paragraf berbentuk "<p><strong>Subjudul</strong><br />Isi paragraf...</p>"
 * (gaya penulisan umum di Word) menjadi "<h3>Subjudul</h3><p>Isi paragraf...</p>".
 */
function promoteInlineSubheadings(blockHtml: string): string {
  const match = blockHtml.match(
    /^<p>\s*<strong>([^<]{3,95})<\/strong>\s*<br\s*\/?>\s*([\s\S]+)<\/p>$/i
  )
  if (!match) return blockHtml

  const headingText = match[1].trim()
  const restHtml = match[2].trim()
  if (!headingText || headingText.endsWith(".") || !restHtml) {
    return blockHtml
  }
  return `<h3>${headingText}</h3><p>${restHtml}</p>`
}

/**
 * Mem-parse berkas Word (.docx) berformat standar berita JellyHABs:
 * - Heading 1 (atau paragraf awal) -> Judul
 * - Gambar pertama sebelum teks isi -> Foto Sampul (diunggah ke GCS)
 * - Paragraf, subjudul, list, gambar lanjutan -> Isi Berita Rich Text (diunggah ke GCS)
 * - Baris akhir "(Sumber berita: ...)" -> source_name
 * - Paragraf teks pembuka -> Ringkasan (summary)
 */
export async function parseNewsDocx(buffer: Buffer): Promise<ParsedNewsDocxResult> {
  const extractedImages: ExtractedDocxImage[] = []
  let imgCounter = 0

  const result = await mammoth.convertToHtml(
    { buffer },
    {
      convertImage: mammoth.images.imgElement(async (image) => {
        imgCounter++
        const placeholder = `__DOCX_IMG_${imgCounter}__`
        const imgBuffer = await image.read()
        extractedImages.push({
          placeholder,
          buffer: imgBuffer,
          contentType: image.contentType || "image/jpeg",
          index: imgCounter,
        })
        return { src: placeholder }
      }),
    }
  )

  const warnings = result.messages
    .filter((m) => m.type === "warning")
    .map((m) => m.message)
    .slice(0, 5)

  // Pecah HTML top-level blocks (h1-h6, p, ul, ol, blockquote)
  const blockRegex = /<(h[1-6]|p|ul|ol|blockquote)\b[^>]*>[\s\S]*?<\/\1>/gi
  const blocks = (result.value.match(blockRegex) || []).filter(
    (b) => b.replace(/<[^>]+>/g, "").trim().length > 0 || /<img\b/i.test(b)
  )

  let title = ""
  let titleBlockIdx = -1

  // 1. Cari judul dari H1 / H2 pertama
  for (let i = 0; i < blocks.length; i++) {
    if (/^<h[12]\b/i.test(blocks[i])) {
      title = stripHtmlToText(blocks[i])
      titleBlockIdx = i
      break
    }
  }

  // Fallback jika dokumen tidak memakai Heading 1: ambil blok teks pertama sebelum gambar/isi
  if (!title) {
    for (let i = 0; i < blocks.length; i++) {
      if (/<img\b/i.test(blocks[i])) continue
      const candidate = stripHtmlToText(blocks[i])
      if (candidate.length >= 5 && candidate.length <= 220) {
        title = candidate
        titleBlockIdx = i
        break
      }
    }
  }

  // 2. Identifikasi foto sampul: gambar tepat setelah judul sebelum paragraf isi substantif pertama
  let coverPlaceholder: string | null = null
  const skipBlockIndices = new Set<number>()
  if (titleBlockIdx !== -1) skipBlockIndices.add(titleBlockIdx)

  let seenBodyText = false
  for (let i = titleBlockIdx + 1; i < blocks.length; i++) {
    const blk = blocks[i]
    const imgMatch = blk.match(/src="(__DOCX_IMG_\d+__)"/i)

    if (!seenBodyText && imgMatch && !coverPlaceholder) {
      coverPlaceholder = imgMatch[1]
      // Cek apakah blok yang sama punya beberapa gambar; jika hanya 1 gambar sampul, hapus blok tsb dari body
      const textOnly = stripHtmlToText(blk)
      const allImgsInBlock = blk.match(/__DOCX_IMG_\d+__/g) || []
      if (!textOnly && allImgsInBlock.length === 1) {
        skipBlockIndices.add(i)
        // Jika baris tepat setelah foto sampul hanya kredit foto ("Foto: ..."), lewati dari awal isi berita
        const nextBlk = blocks[i + 1]
        if (nextBlk && !/<img\b/i.test(nextBlk) && isPhotoCreditLine(stripHtmlToText(nextBlk))) {
          skipBlockIndices.add(i + 1)
          i++
        }
        continue
      }
    }

    const plain = stripHtmlToText(blk)
    if (plain.length >= 25 && !isPhotoCreditLine(plain)) {
      seenBodyText = true
      break
    }
  }

  // 3. Cek baris sumber berita di 2 blok terakhir
  let sourceName: string | null = null
  for (let i = blocks.length - 1; i >= Math.max(0, blocks.length - 3); i--) {
    if (skipBlockIndices.has(i)) continue
    const plain = stripHtmlToText(blocks[i])
    const extracted = extractSourceCredit(plain)
    if (extracted) {
      sourceName = extracted
      skipBlockIndices.add(i)
      break
    }
  }

  // 4. Susun body HTML + upload gambar ke GCS (atau fallback lokal)
  const uploadedPlaceholderToUrl = new Map<string, string>()

  const bodyBlocks = blocks
    .filter((_, idx) => !skipBlockIndices.has(idx))
    .map((blk) => {
      let updated = blk
      if (coverPlaceholder && updated.includes(coverPlaceholder)) {
        updated = updated.replace(
          new RegExp(`<img[^>]*src="${coverPlaceholder}"[^>]*\\/?>`, "gi"),
          ""
        )
      }
      return promoteInlineSubheadings(updated)
    })
    .filter((blk) => blk.replace(/<[^>]+>/g, "").trim().length > 0 || /<img\b/i.test(blk))

  // Upload hanya gambar yang benar-benar terpakai (cover + body)
  for (const img of extractedImages) {
    const isCover = img.placeholder === coverPlaceholder
    const isUsedInBody = bodyBlocks.some((b) => b.includes(img.placeholder))
    if (!isCover && !isUsedInBody) continue

    const ext = img.contentType.split("/")[1]?.replace("jpeg", "jpg") || "jpg"
    const saved = await saveMediaFile({
      buffer: img.buffer,
      originalName: `docx_${isCover ? "cover" : "inline"}_${img.index}.${ext}`,
      contentType: img.contentType,
      folder: "news",
    })
    uploadedPlaceholderToUrl.set(img.placeholder, saved.url)
  }

  const coverImageUrl = coverPlaceholder
    ? uploadedPlaceholderToUrl.get(coverPlaceholder) || null
    : null

  let bodyHtml = bodyBlocks.join("\n")
  for (const [placeholder, url] of uploadedPlaceholderToUrl.entries()) {
    bodyHtml = bodyHtml.split(placeholder).join(url)
  }

  const sanitizedContent = sanitizeNewsHtml(bodyHtml)

  // 5. Ringkasan otomatis dari paragraf substantif pertama
  let summary = ""
  for (const blk of bodyBlocks) {
    if (/^<h[1-6]\b/i.test(blk)) continue
    const plain = stripHtmlToText(blk)
    if (plain.length >= 40 && !isPhotoCreditLine(plain)) {
      summary = plain.length > 260 ? `${plain.slice(0, 257).trim()}...` : plain
      break
    }
  }
  if (!summary) {
    summary = stripHtmlToText(sanitizedContent).slice(0, 220)
  }

  return {
    title: title.slice(0, 255),
    summary,
    content: sanitizedContent,
    cover_image_url: coverImageUrl,
    source_name: sourceName,
    stats: {
      images_uploaded: uploadedPlaceholderToUrl.size,
      has_cover_image: Boolean(coverImageUrl),
      warnings,
    },
  }
}

/**
 * Menghasilkan dokumen Word (.docx) acuan format penulisan berita JellyHABs.
 */
export async function buildNewsDocxTemplateBuffer(): Promise<Buffer> {
  const doc = new Document({
    sections: [
      {
        children: [
          new Paragraph({
            heading: HeadingLevel.HEADING_1,
            children: [
              new TextRun({
                text: "Judul Berita Utama (Gunakan Style Heading 1)",
              }),
            ],
          }),
          new Paragraph({
            children: [
              new TextRun({
                text: "[Tempelkan 1 Foto Sampul di baris ini tepat di bawah judul — sistem otomatis menjadikannya Foto Sampul]",
                italics: true,
                color: "555555",
              }),
            ],
          }),
          new Paragraph({
            children: [
              new TextRun({
                text: "Foto: Nama Fotografer",
                italics: true,
                color: "777777",
              }),
            ],
          }),
          new Paragraph({ text: "" }),
          new Paragraph({
            children: [
              new TextRun({ text: "LOKASI", bold: true }),
              new TextRun({
                text: " – Tuliskan paragraf pembuka berita di sini (5W+1H). Paragraf pembuka ini juga otomatis dipakai sebagai ringkasan kartu berita.",
              }),
            ],
          }),
          new Paragraph({ text: "" }),
          new Paragraph({
            children: [
              new TextRun({ text: "Subjudul Bagian Pertama", bold: true }),
              new TextRun({ break: 1 }),
              new TextRun({
                text: "Tuliskan uraian laporan lapangan, temuan spesies, atau kronologi kejadian secara rinci. Anda dapat menempelkan foto tambahan di antara paragraf untuk ditampilkan di dalam isi artikel.",
              }),
            ],
          }),
          new Paragraph({ text: "" }),
          new Paragraph({
            text: "Contoh poin data atau temuan penting:",
          }),
          new Paragraph({
            bullet: { level: 0 },
            children: [
              new TextRun({ text: "Pantai Contoh 1:", bold: true }),
              new TextRun({ text: " Keterangan atau angka temuan" }),
            ],
          }),
          new Paragraph({
            bullet: { level: 0 },
            children: [
              new TextRun({ text: "Pantai Contoh 2:", bold: true }),
              new TextRun({ text: " Keterangan atau angka temuan" }),
            ],
          }),
          new Paragraph({ text: "" }),
          new Paragraph({
            alignment: AlignmentType.LEFT,
            children: [
              new TextRun({
                text: "(Sumber berita: Nama Penulis / Tim Liputan)",
                italics: true,
              }),
            ],
          }),
        ],
      },
    ],
  })

  return Buffer.from(await Packer.toBuffer(doc))
}
