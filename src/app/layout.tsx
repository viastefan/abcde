import type { Metadata, Viewport } from "next";
import { Inter_Tight } from "next/font/google";
import "./globals.css";
import ThemeSync from "@/components/ThemeSync";
import OfflineBar from "@/components/OfflineBar";
import PwaRegister from "@/components/PwaRegister";
import SourceCapture from "@/components/SourceCapture";
import CookieBanner from "@/components/CookieBanner";
import ConsentAnalytics from "@/components/ConsentAnalytics";
import { BRAND } from "@/lib/brand";

const SITE_URL = (
  process.env.NEXT_PUBLIC_APP_URL || "https://abcde-festag.vercel.app"
).replace(/\/$/, "");

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: `${BRAND.name} — ${BRAND.tagline}`,
  description: BRAND.description,
  alternates: { canonical: "/" },
  keywords: [
    "Zeiterfassung",
    "Arbeitsuhr",
    "Arbeitszeit erfassen",
    "Standort",
    "Schichtplanung",
    "Rundgang dokumentieren",
    "Rechnung aus Zeiten",
    BRAND.name,
  ],
  openGraph: {
    type: "website",
    url: "/",
    locale: "de_DE",
    siteName: BRAND.name,
    title: `${BRAND.name} — ${BRAND.tagline}`,
    description: BRAND.description,
    images: [{ url: "/og-image.png", width: 1200, height: 630, alt: BRAND.name }],
  },
  twitter: {
    card: "summary_large_image",
    title: `${BRAND.name} — ${BRAND.tagline}`,
    description: BRAND.description,
    images: ["/og-image.png"],
  },
  robots: { index: true, follow: true },
  // Statusleisten-Regel (Stefan, 11.12.2026, 15:38 Uhr): Über dem
  // Vollbild-Video (Login) kein Farbblock — die Leiste liegt
  // transluzent/glasartig über dem Bild (black-translucent).
  appleWebApp: { capable: true, statusBarStyle: "black-translucent", title: BRAND.name },
  // Next schreibt für appleWebApp.capable nur das Standard-Meta
  // „mobile-web-app-capable" — iOS-Safari wertet für den
  // Home-Bildschirm-Start das Apple-Meta aus, also explizit mitliefern.
  other: { "apple-mobile-web-app-capable": "yes" },
  icons: {
    icon: "/icons/icon-192.png",
    apple: "/icons/apple-touch-icon.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

/* Display-Schrift der Myulo-Website (Hybrid-Entscheidung 11. Dez. 2026):
   Inter Tight — sitzt per Basis-Regel in globals.css auf Überschriften
   und großen Zahlen der App; Fließtext bleibt unverändert lesbar.
   SERIF AUFGEHOBEN (Stefan, 11.12.2026, 15:37 Uhr): Die zwischen-
   zeitlich eingesetzte Editorial-Serif ist wieder raus — Schifta
   bleibt komplett bei der Grotesk. */
const interTight = Inter_Tight({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-inter-tight",
  display: "swap",
});

/* Theme vor dem ersten Paint setzen (Hell/Dunkel/System aus
   localStorage) — kein Aufblitzen des falschen Modus (Lade-Regel). */
const THEME_INIT = `(function(){try{var m=localStorage.getItem("schifta-theme");var d=m==="dunkel"||(m!=="hell"&&window.matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("dark",d);}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de" className={interTight.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT }} />
      </head>
      <body>
        <ThemeSync />
        {children}
        <OfflineBar />
        <PwaRegister />
        <SourceCapture />
        {/* Cookie-Banner (Praxio-Stil) mit echter Consent-Logik:
            Vercel Web Analytics (cookiefrei) lädt erst nach Zustimmung. */}
        <CookieBanner />
        <ConsentAnalytics />
      </body>
    </html>
  );
}
