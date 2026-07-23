import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";
import { AuthProvider } from "@/lib/auth/auth-context";
import { DevModeProvider } from "@/lib/auth/dev-mode-context";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "PaySwap — Global Payment Infrastructure",
  description:
    "PaySwap is a Stripe-like global payment infrastructure platform. Multi-country payments, blockchain-ready settlement, and Twin Tokens for emerging markets.",
  keywords: [
    "PaySwap",
    "payment infrastructure",
    "fintech",
    "Africa payments",
    "Ghana payments",
    "Nigeria payments",
    "blockchain settlement",
    "Twin Tokens",
    "Stripe alternative",
  ],
  authors: [{ name: "PaySwap" }],
  openGraph: {
    title: "PaySwap — Global Payment Infrastructure",
    description:
      "Stripe-like API for multi-country payments, blockchain-ready settlement, and Twin Tokens.",
    siteName: "PaySwap",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "PaySwap — Global Payment Infrastructure",
    description: "Stripe-like API for multi-country payments and blockchain settlement.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased bg-background text-foreground`}
      >
        <AuthProvider>
          <DevModeProvider>
            <div className="min-h-screen flex flex-col">{children}</div>
          </DevModeProvider>
        </AuthProvider>
        <Toaster />
      </body>
    </html>
  );
}
