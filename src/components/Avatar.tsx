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
}) {
  const isAdmin = useIsAdminEmail(props.email);
  const face = <AvatarFace {...props} />;
  if (!isAdmin) return face;
  const size = props.size ?? 40;
  // Admin: ruhig drehender Ring außen herum — liegt absolut, damit
  // kein Layout springt (Stefan, 13.12.2026).
  return (
    <span className={`admin-ring relative inline-flex shrink-0 rounded-full ${size < 28 ? "is-sm" : ""}`} style={{ width: size, height: size }} title="Admin">
      {face}
    </span>
  );
}

function AvatarFace({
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
      className={`flex shrink-0 items-center justify-center rounded-full font-bold text-white ${className}`}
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
