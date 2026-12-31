"use client";

import Link from "next/link";
import { APPSTORE_DA, APPSTORE_URL, PLAY_DA, PLAY_URL } from "@/lib/stores";
import { useT } from "@/lib/i18n/client";

export const AppleMark = ({ size = 20 }: { size?: number }) => (
  <svg width={Math.round(size * 15.7 / 17.6 * 10) / 10} height={size} viewBox="3.8 3.4 15.7 17.6" fill="currentColor" aria-hidden style={{ display: "block", flex: "none" }}>
    <path d="M16.37 12.63c.02 2.6 2.28 3.47 2.3 3.48-.02.06-.36 1.24-1.19 2.45-.72 1.05-1.46 2.1-2.63 2.12-1.15.02-1.52-.68-2.84-.68-1.31 0-1.73.66-2.82.7-1.13.04-1.99-1.14-2.71-2.18-1.48-2.14-2.61-6.04-1.09-8.67.75-1.31 2.1-2.14 3.56-2.16 1.11-.02 2.16.75 2.84.75.68 0 1.95-.93 3.29-.79.56.02 2.13.23 3.14 1.7-.08.05-1.87 1.1-1.85 3.28ZM14.2 6.24c.6-.73 1-1.74.89-2.74-.86.03-1.9.57-2.52 1.3-.55.64-1.04 1.67-.91 2.65.96.07 1.94-.49 2.54-1.21Z" />
  </svg>
);

export const PlayMark = ({ size = 20 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
    <path d="M3.6 2.4c-.3.3-.5.8-.5 1.4v16.4c0 .6.2 1.1.5 1.4l.1.1 9.2-9.2v-.2L3.7 2.3l-.1.1Z" fill="#2284ec" />
    <path d="m16 15.3-3.1-3.1v-.2l3.1-3.1.1.1 3.7 2.1c1 .6 1 1.6 0 2.2l-3.7 2.1-.1-.1Z" fill="#509ef0" />
    <path d="M16.1 15.2 12.9 12 3.6 21.3c.3.4.9.4 1.5.1l11-6.2" fill="#ff3a44" />
    <path d="M16.1 8.8 5.1 2.6c-.6-.3-1.2-.3-1.5.1L12.9 12l3.2-3.2Z" fill="#4397ef" />
  </svg>
);

/** Zwei Store-Knöpfe (eigene Gestaltung, schwarz mit Zeichen). Ohne Store-Adresse steht dort „Bald", ohne Link. `ganz`: für Stellen, die nur die fette Zeile zeigen (Seitenfuß). */
export default function StoreBadges({ className = "", ganz = false }: { className?: string; ganz?: boolean }) {
  const { t } = useT();
  const stores = [
    { k: "apple", da: APPSTORE_DA, url: APPSTORE_URL, mark: <AppleMark size={22} /> },
    { k: "play", da: PLAY_DA, url: PLAY_URL, mark: <PlayMark size={20} /> },
  ] as const;
  return (
    <div className={`store-badges ${className}`}>
      {stores.map(({ k, da, url, mark }) => {
        const inhalt = !da && ganz ? <>{mark}<span><b>{t(`site.stores.bald.${k}`)}</b></span></> : <>{mark}<span><small>{t(da ? `site.stores.${k}.s` : `site.stores.${k}.bald`)}</small><b>{t(`site.stores.${k}.b`)}</b></span></>;
        return da
          ? <Link prefetch={false} key={k} href={url} className="store-badge" aria-label={`${t(`site.stores.${k}.s`)} ${t(`site.stores.${k}.b`)}`}>{inhalt}</Link>
          : <span key={k} className="store-badge ist-bald">{inhalt}</span>;
      })}
    </div>
  );
}
