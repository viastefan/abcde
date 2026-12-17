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

export default function Bewertungen({ className = "" }: { className?: string }) {
  const { t } = useT();
  return (
    <div className={`rev ${className}`}>
      <span className="rev-l">{t("site.rev.t")}</span>
      <a className="rev-c" href="https://www.trustpilot.com/review/stundello.de" target="_blank" rel="noopener noreferrer nofollow"><TrustpilotMark /><span>Trustpilot</span></a>
      <a className="rev-c" href="https://www.google.com/search?q=Stundello+Bewertungen" target="_blank" rel="noopener noreferrer nofollow"><BrandLogo id="google" size={20} label="Google" /><span>Google</span></a>
    </div>
  );
}
