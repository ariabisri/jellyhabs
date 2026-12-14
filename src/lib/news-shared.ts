export const NEWS_CATEGORIES = [
  "Berita Lapangan",
  "Peringatan Dini",
  "Edukasi",
  "Rilis Media",
] as const

export type NewsCategory = (typeof NEWS_CATEGORIES)[number]

export const NEWS_STATUSES = ["published", "draft"] as const
export type NewsStatus = (typeof NEWS_STATUSES)[number]

/**
 * Mengubah HTML menjadi teks polos untuk pengecekan panjang minimal di form client.
 */
export function getPlainTextFromHtml(input: string): string {
  return input
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/\s+/g, " ")
    .trim()
}

export function hasHtmlMarkup(input: string): boolean {
  return /<\/?(?:p|h[1-6]|ul|ol|li|blockquote|strong|b|em|i|u|s|a|img|br|hr|pre|code)\b[^>]*>/i.test(
    input
  )
}
