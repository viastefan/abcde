import type { Metadata, Viewport } from "next";
import { Manrope } from "next/font/google";
import localFont from "next/font/local";
import Zonen from "@/components/Zonen";
import ThemeSync from "@/components/ThemeSync";
import OfflineBar from "@/components/OfflineBar";
import PwaRegister from "@/components/PwaRegister";
import SourceCapture from "@/components/SourceCapture";
import CookieBanner from "@/components/CookieBanner";
import ConsentAnalytics from "@/components/ConsentAnalytics";
import { BRAND } from "@/lib/brand";
import { getServerLang } from "@/lib/i18n/server";
import { SITE_URL } from "@/lib/siteurl";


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
    images: [{ url: "/og-stundello.png?v=7", width: 1200, height: 630, alt: BRAND.name }],
  },
  twitter: {
    card: "summary_large_image",
    title: `${BRAND.name} — ${BRAND.tagline}`,
    description: BRAND.description,
    images: ["/og-stundello.png?v=7"],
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
  // Icons = Glas-S (scripts/gen-icons.py).
  // Die Icon-URLs tragen eine Versions-Nummer (?v=66): Browser halten
  // Favicons extrem hartnaeckig im eigenen Cache — ohne URL-Wechsel
  // zeigten Geraete trotz neuer Icon-Dateien weiter eine alte Fassung
  // (Stefans Meldung 13.12.2026, 05:59 Uhr: „Favicon ist wieder nicht
  // das Logo"). Bei jeder kuenftigen Icon-Aenderung die Nummer erhoehen.
  // Favicons 17.12.2026: das Glas-S ohne Grund, überall gleich (scripts/gen-icons.py).
  // Zwei Favicons (Stefan, 13.12.2026, 19:30 Uhr): Website = S ohne
  // Hintergrund, dunkel im hellen und weiß im dunklen Modus des Geräts.
  // Die App (/app, /login …) setzt ihr oranges Favicon in
  // ThemeSync. Versions-Nummer bei jeder Änderung erhöhen (?v=66).
  // Suche und Social (Stefan, 02.01.2027): das blaue S auf hellem, weißem Grund, im hellen wie im dunklen Modus dasselbe (scripts/gen-suche-bilder.py).
  // Google nimmt Vielfache von 48. Das App-Icon (apple-touch-icon, manifest) bleibt das weiße S auf Blau.
  icons: {
    icon: [
      { url: "/icons/fav-hell-32.png?v=103", sizes: "32x32", type: "image/png" },
      { url: "/icons/fav-hell-48.png?v=103", sizes: "48x48", type: "image/png" },
      { url: "/icons/fav-hell-96.png?v=103", sizes: "96x96", type: "image/png" },
      { url: "/icons/fav-hell-192.png?v=103", sizes: "192x192", type: "image/png" },
    ],
    apple: "/icons/apple-touch-icon.png?v=101",
  },
};

export const viewport: Viewport = {
  // Statusleiste je Theme wie der Header (Stefan, 14.12.2026, 00:40 Uhr);
  // ThemeSync setzt danach den exakten Seitengrund der gewählten Ansicht.
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#050607" },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

/* SCHRIFT (Stefan, 11.12.2026, 16:27 Uhr): NEUE Schrift — MANROPE.
   Charakterstarke, moderne Grotesk mit sattem Gewichts-Spielraum;
   geladen werden NUR die kräftigen Schnitte 500–800, damit UI-Texte
   nie in dünnen Schnitten laufen können. Ersetzt Inter Tight komplett
   (App + Website einheitlich). Serif bleibt gestrichen. */
const manrope = Manrope({
  // Variabel (13.12.2026): feine Gewichte (540, 630 …) statt fester Stufen;
  // Vorab geladen wird nur Latin; Kyrillisch und Latin-Ext (Russisch, Polnisch) stehen weiter im CSS und kommen, sobald eine Seite sie braucht (31.12.2026, Ladezeit).
  subsets: ["latin"],
  variable: "--font-manrope",
  display: "swap",
});

/* Serif-Akzent (Stefan, 14.12.2026, 01:29 Uhr): elegante Serif-Kursive
   für einzelne Worte in Website-Überschriften (Vorlage ohmo.ai) —
   Instrument Serif, lokal aus @fontsource, nur 400 normal/kursiv. */
const serif = localFont({
  src: [
    { path: "../../node_modules/@fontsource/instrument-serif/files/instrument-serif-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "../../node_modules/@fontsource/instrument-serif/files/instrument-serif-latin-400-italic.woff2", weight: "400", style: "italic" },
  ],
  variable: "--font-serif",
  display: "swap",
  preload: false,
});

/* Theme vor dem ersten Paint setzen (Hell/Dunkel/System aus
   localStorage) — kein Aufblitzen des falschen Modus (Lade-Regel). */
// Website = hell als Standard (dunkel nur über die eigene Wahl dort,
// Schlüssel schifta-site-theme); App = Hell/Dunkel/System wie gewählt.
// Dieselbe Regel wie lib/theme.ts (applyTheme).
const THEME_INIT = `(function(){try{var eq=new URLSearchParams(location.search),et=eq.get("embed")==="1"?eq.get("thema"):"";if(et==="hell"||et==="dunkel")localStorage.setItem("schifta-theme",et);var app=/^\\/(app|login|register|einladung|demo-start|passwort-setzen)(\\/|$)/.test(location.pathname);var d;if(/^\\/(login|register)(\\/|$)/.test(location.pathname)){d=false;}else if(app){var m=localStorage.getItem("schifta-theme");d=m==="dunkel"||(m==="system"&&window.matchMedia("(prefers-color-scheme: dark)").matches);}else{d=/^\\/(r|anfragen|archiv|betreiber|pruefen|start2|verbinden|wunschliste)(\\/|$)/.test(location.pathname)&&localStorage.getItem("schifta-site-theme")==="dunkel";}var h=document.documentElement;h.classList.toggle("dark",d);if(eq.get("embed")==="1"&&/^\\/app(\\/|$)/.test(location.pathname))h.classList.add("embed");if(app&&localStorage.getItem("schifta-icons")==="3d")h.classList.add("icons-3d");h.style.colorScheme=d?"dark":"light";var cs=document.querySelector('meta[name="color-scheme"]');if(!cs){cs=document.createElement("meta");cs.name="color-scheme";document.head.appendChild(cs);}cs.content=d?"dark":"light";if(app&&!/^\\/(login|register)(\\/|$)/.test(location.pathname)){var ac=JSON.parse(localStorage.getItem("schifta-accent")||"null"),ok=/^#[0-9a-f]{6}$/i;if(ac&&ok.test(ac.l)&&ok.test(ac.d)){h.style.setProperty("--acc-l",ac.l);h.style.setProperty("--acc-d",ac.d);h.classList.add("has-accent");}}if(/^\\/app(\\/|$)/.test(location.pathname)&&eq.get("embed")!=="1"&&eq.get("preview")!=="1"&&!sessionStorage.getItem("schifta:welcomed"))h.classList.add("is-welcome");var ua=navigator.userAgent||"";h.classList.add(/Android/i.test(ua)?"os-android":/iPhone|iPad|iPod/i.test(ua)?"os-ios":"os-other");}catch(e){}})();`;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = await getServerLang();
  return (
    <html lang={lang} className={`${manrope.variable} ${serif.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT }} />
        {/* Info-Leiste der Website: einmal geschlossen, bleibt sie in dieser Sitzung zu, ohne beim Laden kurz aufzublitzen. */}
        <script dangerouslySetInnerHTML={{ __html: `try{if(sessionStorage.getItem("schifta-infobar")==="x")document.documentElement.classList.add("bar-zu")}catch(e){}` }} />
      </head>
      <body>
        <Zonen />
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
