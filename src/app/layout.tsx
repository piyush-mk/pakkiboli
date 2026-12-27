import type { Metadata, Viewport } from "next";
import { Anek_Bangla, Anek_Devanagari, Anek_Gujarati, Anek_Gurmukhi, Anek_Kannada, Anek_Latin, Anek_Malayalam, Anek_Odia, Anek_Tamil, Anek_Telugu } from "next/font/google";
import { ThemeProvider } from "next-themes";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

const latin = Anek_Latin({ subsets: ["latin"], variable: "--f-latin" });
const deva = Anek_Devanagari({ subsets: ["devanagari"], variable: "--f-deva", preload: false });
const odia = Anek_Odia({ subsets: ["oriya"], variable: "--f-odia", preload: false });
const beng = Anek_Bangla({ subsets: ["bengali"], variable: "--f-beng", preload: false });
const telu = Anek_Telugu({ subsets: ["telugu"], variable: "--f-telu", preload: false });
const taml = Anek_Tamil({ subsets: ["tamil"], variable: "--f-taml", preload: false });
const knda = Anek_Kannada({ subsets: ["kannada"], variable: "--f-knda", preload: false });
const mlym = Anek_Malayalam({ subsets: ["malayalam"], variable: "--f-mlym", preload: false });
const gujr = Anek_Gujarati({ subsets: ["gujarati"], variable: "--f-gujr", preload: false });
const guru = Anek_Gurmukhi({ subsets: ["gurmukhi"], variable: "--f-guru", preload: false });

export const metadata: Metadata = { title: "Pakkiboli", description: "Say what you worked. Keep the proof." };
export const viewport: Viewport = { themeColor: [{ media: "(prefers-color-scheme: light)", color: "#f3f5f7" }, { media: "(prefers-color-scheme: dark)", color: "#0d1626" }], width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="or" suppressHydrationWarning className={[latin, deva, odia, beng, telu, taml, knda, mlym, gujr, guru].map((f) => f.variable).join(" ")}>
      <body>
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          {children}
          <Toaster position="top-center" />
        </ThemeProvider>
      </body>
    </html>
  );
}
