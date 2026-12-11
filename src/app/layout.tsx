import type { Metadata, Viewport } from "next";
import { Noto_Sans_Thai, Quicksand } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/ThemeProvider";
import { AudioPlayerProvider } from "@/components/AudioPlayerProvider";
import { FloatingMiniPlayer } from "@/components/FloatingMiniPlayer";
import { FullScreenPlayer } from "@/components/FullScreenPlayer";
import { BottomNav } from "@/components/BottomNav";
import { AddToPlaylistModal } from "@/components/AddToPlaylistModal";
import { SleepTimerModal } from "@/components/SleepTimerModal";
import { AmbientMixer } from "@/components/AmbientMixer";
import { PasscodeGate } from "@/components/PasscodeGate";

const quicksand = Quicksand({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-quicksand",
  display: "swap",
});

const notoSansThai = Noto_Sans_Thai({
  subsets: ["thai", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-noto-sans-thai",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Musi — Personal Cozy Music",
  description: "Personal cozy music streaming PWA powered by Piped API & MongoDB",
  applicationName: "Musi",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Musi",
  },
  formatDetection: {
    telephone: false,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FDF8F4" },
    { media: "(prefers-color-scheme: dark)", color: "#1E1C26" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="th"
      suppressHydrationWarning
      className={`${quicksand.variable} ${notoSansThai.variable}`}
    >
      <body className="font-sans antialiased min-h-dvh selection:bg-[#FFB5A7]/40">
        <ThemeProvider>
          {/* Persistent HTML5 Audio + Media Session API */}
          <AudioPlayerProvider />

          {/* Main Scrollable Content with Safe Area & Bottom Nav / Mini Player clearance */}
          <main className="min-h-dvh max-w-2xl mx-auto px-4 sm:px-6 pt-[calc(1rem+env(safe-area-inset-top,0px))] pb-[calc(10.5rem+env(safe-area-inset-bottom,0px))]">
            {children}
          </main>

          {/* Persistent Cozy Player Chrome */}
          <FloatingMiniPlayer />
          <FullScreenPlayer />
          <BottomNav />
          <AddToPlaylistModal />
          <SleepTimerModal />
          <AmbientMixer />
          <PasscodeGate />
        </ThemeProvider>
      </body>
    </html>
  );
}
