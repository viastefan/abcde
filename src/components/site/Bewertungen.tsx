"use client";

import BrandLogo from "@/components/BrandLogo";
import { useT } from "@/lib/i18n/client";

/**
 * Bewertungs-Plattformen mit Logo, ohne Zahlen: es stehen nur Links zu den Profilen da,
 * Sterne oder Durchschnitte kommen erst, wenn es echte Bewertungen gibt.
 */
export function TrustpilotMark({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <rect width="24" height="24" rx="4" fill="#00b67a" />
      <path fill="#fff" d="M12 4.2l2.1 5.3h5.6l-4.5 3.4 1.7 5.5L12 15l-4.9 3.4 1.7-5.5-4.5-3.4h5.6z" />
    </svg>
  );
}

export function InstagramMark({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <defs>
        <linearGradient id="ig-g" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#ffb347" />
          <stop offset=".45" stopColor="#e1306c" />
          <stop offset="1" stopColor="#6a3df0" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="20" height="20" rx="6" fill="url(#ig-g)" />
      <circle cx="12" cy="12" r="4.4" fill="none" stroke="#fff" strokeWidth="1.8" />
      <circle cx="17.2" cy="6.8" r="1.2" fill="#fff" />
    </svg>
  );
}

export default function Bewertungen({ className = "", insta = false }: { className?: string; insta?: boolean }) {
  const { t } = useT();
  return (
    <div className={`rev ${className}`}>
      <span className="rev-l">{t("site.rev.t")}</span>
      <a className="rev-c" href="https://www.trustpilot.com/review/stundello.de" target="_blank" rel="noopener noreferrer nofollow"><TrustpilotMark size={16} /><span>Trustpilot</span></a>
      <a className="rev-c" href="https://www.google.com/search?q=Stundello+Bewertungen" target="_blank" rel="noopener noreferrer nofollow"><BrandLogo id="google" size={16} label="Google" /><span>{t("site.rev.google")}</span></a>
      {insta && <a className="rev-c" href="https://www.instagram.com/stundello" target="_blank" rel="noopener noreferrer"><InstagramMark /><span>@stundello</span></a>}
    </div>
  );
}
