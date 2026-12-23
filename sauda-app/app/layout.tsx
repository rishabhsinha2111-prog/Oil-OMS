import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

const geistSans = localFont({
  src: "./fonts/GeistVF.woff",
  variable: "--font-geist-sans",
  weight: "100 900",
});
const geistMono = localFont({
  src: "./fonts/GeistMonoVF.woff",
  variable: "--font-geist-mono",
  weight: "100 900",
});

export const metadata: Metadata = {
  title: "RMC Oil Sauda",
  description: "RMC Oil division sauda management",
  applicationName: "RMC Oil Sauda",
  icons: { icon: "/rmc-icon-192.png", apple: "/rmc-icon-192.png" },
  appleWebApp: { capable: true, title: "RMC Oil Sauda" },
};

export const viewport = { themeColor: "#0f2942" };

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        {children}
      </body>
    </html>
  );
}
