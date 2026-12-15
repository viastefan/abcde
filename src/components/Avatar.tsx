"use client";

/**
 * Avatar (Bündel 10): Foto, wenn vorhanden — sonst Initialen auf
 * einer ruhigen Marken-Farbfläche, die stabil je Person zugeordnet
 * ist (lib/avatar). Kein grauer Platzhalter mehr, überall gleich.
 */
import { avatarColor, nameInitials } from "@/lib/avatar";
import { useIsAdminEmail } from "@/lib/admin-ring";

export default function Avatar(props: {
  name: string;
  email?: string;
  avatarUrl?: string;
  size?: number;
  className?: string;
  /** Ohne Personen-Menü beim Tippen (z. B. im Menü selbst). */
  noMenu?: boolean;
}) {
  const isAdmin = useIsAdminEmail(props.email);
  const { noMenu, ...faceProps } = props;
  const inner = <AvatarFace {...faceProps} />;
  const size = props.size ?? 40;
  // Tipp aufs Bild (13.12.2026): überall das Personen-Menü — Nachricht,
  // Aufgabe, Schicht; das eigene Bild öffnet die Einstellungen.
  const face =
    props.email && !noMenu ? (
      <span
        className="av-tap inline-flex shrink-0 rounded-full"
        onClick={(e) => {
          // Liegt das Bild schon in einer Taste oder einem Link (Menü,
          // Profil, Zeile), gehört der Tipp dieser Taste — nie schlucken.
          if ((e.currentTarget.parentElement as HTMLElement | null)?.closest("button, a, [role=button]")) return;
          e.preventDefault();
          e.stopPropagation();
          window.dispatchEvent(
            new CustomEvent("schifta:person", { detail: { email: props.email, name: props.name, avatarUrl: props.avatarUrl } }),
          );
        }}
      >
        {inner}
      </span>
    ) : (
      inner
    );
  if (!isAdmin) return face;
  // Admin: ruhig drehender Ring außen herum — liegt absolut, damit
  // kein Layout springt (Stefan, 13.12.2026).
  return (
    <span className={`admin-ring relative inline-flex shrink-0 rounded-full ${size < 28 ? "is-sm" : ""}`} style={{ width: size, height: size }} title="Admin">
      {face}
    </span>
  );
}

export function AvatarFace({
  name,
  email,
  avatarUrl,
  size = 40,
  className = "",
}: {
  name: string;
  email?: string;
  avatarUrl?: string;
  size?: number;
  className?: string;
}) {
  if (avatarUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={avatarUrl}
        alt={name}
        width={size}
        height={size}
        className={`shrink-0 rounded-full object-cover ${className}`}
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      aria-hidden
      className={`flex shrink-0 items-center justify-center rounded-full font-bold text-white dark:ring-1 dark:ring-inset dark:ring-white/20 ${className}`}
      style={{
        width: size,
        height: size,
        backgroundColor: avatarColor(email || name),
        fontSize: Math.max(11, Math.round(size * 0.38)),
      }}
    >
      {nameInitials(name)}
    </span>
  );
}
