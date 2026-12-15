import type { Metadata } from "next"
import React from "react"

export const metadata: Metadata = {
  title: "Berita & Informasi | JellyWatch Pro",
  description:
    "Liputan lapangan, peringatan dini pesisir, rilis media, dan edukasi seputar HABs dan ubur-ubur.",
  openGraph: {
    title: "Berita & Informasi | JellyWatch Pro",
    description:
      "Liputan lapangan, peringatan dini pesisir, rilis media, dan edukasi seputar HABs dan ubur-ubur.",
    type: "website",
    siteName: "JellyWatch Pro",
    images: [
      {
        url: "/opengraph-image",
        width: 1200,
        height: 630,
        alt: "JellyWatch Pro Logo",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Berita & Informasi | JellyWatch Pro",
    description:
      "Liputan lapangan, peringatan dini pesisir, rilis media, dan edukasi seputar HABs dan ubur-ubur.",
    images: ["/opengraph-image"],
  },
}

export default function NewsLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>
}
