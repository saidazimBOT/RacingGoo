import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "RacingGoo — 3D Endless Highway Racing",
  description:
    "High-FPS 3D endless highway racing game featuring GTA 6 Vice City golden-hour sunset visuals, 3 selectable cars, dynamic Sunny/Rainy/Snowy weather, and high-speed traffic weaving.",
  applicationName: "RacingGoo",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "RacingGoo",
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: "#0b0f1c",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="uz">
      <body className="antialiased bg-[#0b0f1c] text-white overflow-hidden">
        {children}
      </body>
    </html>
  );
}
