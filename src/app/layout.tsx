import type { Metadata, Viewport } from "next";
import { Be_Vietnam_Pro } from "next/font/google";
import "./globals.css";
import Sidebar from "@/components/Sidebar";
import XpToaster from "@/components/XpToaster";
import AutoBackup from "@/components/AutoBackup";
import ReviewNotifier from "@/components/ReviewNotifier";
import MotivationPopup from "@/components/MotivationPopup";

const ui = Be_Vietnam_Pro({
  variable: "--font-ui",
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "English, Work & Life",
  description: "Speak Better. Work Smarter. Live Fuller. — Luyện Shadowing, Dictation và nói tiếng Anh với AI",
  appleWebApp: { capable: true, title: "EWL", statusBarStyle: "black" },
};

export const viewport: Viewport = { themeColor: "#0b1117" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="vi" className={`${ui.variable} h-full antialiased`}>
      <body className="flex h-full min-h-screen font-sans">
        <Sidebar />
        <main className="min-w-0 flex-1 overflow-x-hidden">{children}</main>
        <XpToaster />
        <AutoBackup />
        <ReviewNotifier />
        <MotivationPopup />
      </body>
    </html>
  );
}
