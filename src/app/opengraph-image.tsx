import { ImageResponse } from "next/og"

export const alt = "JellyWatch Pro — Marine & Jellyfish HABs Monitoring"
export const size = {
  width: 1200,
  height: 630,
}
export const contentType = "image/png"

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background:
            "linear-gradient(135deg, #071024 0%, #0B132B 45%, #11224D 100%)",
          color: "#F8F9FA",
          fontFamily: "sans-serif",
          padding: "60px",
          position: "relative",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: "28px",
            marginBottom: "28px",
          }}
        >
          <div
            style={{
              width: "112px",
              height: "112px",
              borderRadius: "28px",
              background: "rgba(0, 245, 212, 0.14)",
              border: "2px solid rgba(0, 245, 212, 0.45)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <svg
              width="64"
              height="64"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#00F5D4"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M2 6c.6.5 1.2 1 2.5 1C7 7 7 5 9.5 5c2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1" />
              <path d="M2 12c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1" />
              <path d="M2 18c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1" />
            </svg>
          </div>

          <div
            style={{
              display: "flex",
              flexDirection: "column",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "baseline",
                gap: "14px",
                fontSize: "68px",
                fontWeight: 800,
                letterSpacing: "2px",
                lineHeight: 1.05,
              }}
            >
              <span>JELLYWATCH</span>
              <span style={{ color: "#00F5D4" }}>PRO</span>
            </div>
            <div
              style={{
                fontSize: "26px",
                color: "#94A3B8",
                marginTop: "10px",
                fontWeight: 500,
              }}
            >
              Marine, HABs &amp; Jellyfish Monitoring System
            </div>
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "12px",
            marginTop: "12px",
            padding: "10px 24px",
            borderRadius: "999px",
            background: "rgba(0, 180, 216, 0.12)",
            border: "1px solid rgba(0, 245, 212, 0.25)",
            fontSize: "20px",
            color: "#CBD5E1",
          }}
        >
          <span>Berita &amp; Informasi Pesisir • Peringatan Dini • WebGIS</span>
        </div>
      </div>
    ),
    {
      ...size,
    }
  )
}
