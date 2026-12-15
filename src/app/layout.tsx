import type { Metadata } from "next";
import { Plus_Jakarta_Sans, Geist_Mono } from "next/font/google";
import "./globals.css";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ThemeProvider } from "@/components/theme-provider";


const plusJakartaSans = Plus_Jakarta_Sans({
  variable: "--font-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_APP_URL?.trim() || "http://localhost:3000"
  ),
  title: "Jellywatch Pro - Marine Monitoring",
  description: "Bioluminescent Marine & Jellyfish HABs Monitoring System",
  openGraph: {
    siteName: "JellyWatch Pro",
    type: "website",
    title: "Jellywatch Pro - Marine Monitoring",
    description: "Bioluminescent Marine & Jellyfish HABs Monitoring System",
    images: [
      {
        url: "/opengraph-image",
        width: 1200,
        height: 630,
        alt: "JellyWatch Pro — Marine & Jellyfish HABs Monitoring",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Jellywatch Pro - Marine Monitoring",
    description: "Bioluminescent Marine & Jellyfish HABs Monitoring System",
    images: ["/opengraph-image"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <body
        className={`${plusJakartaSans.variable} ${geistMono.variable} font-sans antialiased bg-background text-foreground transition-colors duration-300`}
      >
        <ThemeProvider defaultTheme="dark">
          <TooltipProvider>
            {children}
          </TooltipProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}

