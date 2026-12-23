import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "RacingGoo — 3D Endless Highway Racing",
  description:
    "High-FPS 3D endless highway racing game featuring Lamborghini Aventador, dynamic Sunny/Rainy/Snowy weather, and high-speed traffic weaving.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: "#05070b",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased bg-[#05070b] text-white overflow-hidden">
        {children}
      </body>
    </html>
  );
}
