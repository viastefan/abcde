"use client";

/**
 * Rollen-Zeichen (Stefan, 13.12.2026, 07:41 Uhr):
 *
 * 1. RoleHaloAvatar — das eigene Profilbild im Header mit einem
 *    dezenten, langsam animierten Gradient-Ton DIREKT dahinter.
 *    Farben aus dem Profilbild (Foto: dominante Farben per Canvas
 *    ausgelesen; Initialen: die stabile Avatar-Farbe). Admin tief/
 *    dunkel, Mitarbeiter hell/leicht, Kunde ruhig neutral. Die
 *    volle Animation gibt es erst ab Plus/Ultra (Tarif aus
 *    lib/tarif.ts, von der Shell übergeben) — darunter bleibt ein
 *    dünner, statischer Ton-Ring in Bild-Farbe (Admin dunkler).
 *    Animation: langsames Drehen + Atmen (CSS-Klasse .role-halo-anim
 *    in globals.css, 18 s), prefers-reduced-motion = statisch.
 * 2. RoleMark — das kleine farbige Rollen-Zeichen oben rechts in
 *    der Sidebar (Admin dunkler als Mitarbeiter, Kunde neutral).
 *    Ersetzt die alte Idee vom blauen Admin-Ring.
 */
import { useEffect, useState } from "react";
import Avatar from "./Avatar";
import { haloColors, seedColors, type RoleKind } from "@/lib/rolehalo";

/* ---------- Foto-Farben: dominante Farben aus dem Profilbild ---------- */

const photoCache = new Map<string, { base: string; second: string }>();

function rgbToHex(r: number, g: number, b: number): string {
  const c = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");
  return `#${c(r)}${c(g)}${c(b)}`;
}

function extractPhotoColors(url: string): Promise<{ base: string; second: string } | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const S = 24;
        const canvas = document.createElement("canvas");
        canvas.width = S;
        canvas.height = S;
        const ctx = canvas.getContext("2d");
        if (!ctx) return resolve(null);
        ctx.drawImage(img, 0, 0, S, S);
        const data = ctx.getImageData(0, 0, S, S).data;
        let r = 0, g = 0, b = 0, n = 0;
        // Satteste Pixel sammeln — sie tragen die Bild-Farbe.
        const vivid: [number, number, number][] = [];
        for (let i = 0; i < data.length; i += 4) {
          if (data[i + 3] < 128) continue;
          const pr = data[i], pg = data[i + 1], pb = data[i + 2];
          const mx = Math.max(pr, pg, pb), mn = Math.min(pr, pg, pb);
          if (mx > 245 && mn > 235) continue; // fast Weiß (Hintergrund) auslassen
          if (mx < 14) continue; // fast Schwarz auslassen
          r += pr; g += pg; b += pb; n += 1;
          if (mx - mn > 42) vivid.push([pr, pg, pb]);
        }
        if (!n) return resolve(null);
        const avg: [number, number, number] = [r / n, g / n, b / n];
        let second = avg;
        if (vivid.length >= 8) {
          // Zweite Farbe: Durchschnitt der satten Pixel, die am
          // weitesten vom Mittelwert weg liegen (Kontrast-Ton).
          const sorted = vivid
            .map((p) => ({ p, d: Math.abs(p[0] - avg[0]) + Math.abs(p[1] - avg[1]) + Math.abs(p[2] - avg[2]) }))
            .sort((a, z) => z.d - a.d)
            .slice(0, Math.max(4, Math.floor(vivid.length / 3)));
          const sr = sorted.reduce((s, x) => s + x.p[0], 0) / sorted.length;
          const sg = sorted.reduce((s, x) => s + x.p[1], 0) / sorted.length;
          const sb = sorted.reduce((s, x) => s + x.p[2], 0) / sorted.length;
          second = [sr, sg, sb];
        }
        resolve({ base: rgbToHex(avg[0], avg[1], avg[2]), second: rgbToHex(second[0], second[1], second[2]) });
      } catch {
        resolve(null); // z. B. Canvas durch CORS gesperrt → Fallback-Farben
      }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function usePersonColors(avatarUrl: string | undefined, seed: string) {
  const fallback = seedColors(seed);
  const [photo, setPhoto] = useState<{ base: string; second: string } | null>(
    avatarUrl ? photoCache.get(avatarUrl) || null : null,
  );
  useEffect(() => {
    if (!avatarUrl) {
      setPhoto(null);
      return;
    }
    const cached = photoCache.get(avatarUrl);
    if (cached) {
      setPhoto(cached);
      return;
    }
    let alive = true;
    void extractPhotoColors(avatarUrl).then((res) => {
      if (!alive || !res) return;
      photoCache.set(avatarUrl, res);
      setPhoto(res);
    });
    return () => {
      alive = false;
    };
  }, [avatarUrl]);
  return photo || fallback;
}

/* ---------- 1. Profilbild mit Rollen-Halo (Header) ---------- */

export function RoleHaloAvatar({
  name,
  email,
  avatarUrl,
  size = 36,
  role,
  animated,
}: {
  name: string;
  email?: string;
  avatarUrl?: string;
  size?: number;
  role: RoleKind;
  /** Volle animierte Wirkung — nur ab Plus/Ultra (Tarif). */
  animated: boolean;
}) {
  const colors = usePersonColors(avatarUrl, email || name);
  const halo = haloColors(colors.base, colors.second, role);
  const label = role === "admin" ? "Admin" : role === "client" ? "Kunde" : "Mitarbeiter";
  if (!animated) {
    // Statische Fassung (Free): dünner Ton-Ring in Bild-Farbe.
    return (
      <span
        className="relative inline-flex shrink-0 rounded-full"
        style={{ padding: 2, backgroundColor: halo.ring }}
        role="img"
        aria-label={`Deine Rolle: ${label}`}
        title={`Rolle: ${label}`}
      >
        <Avatar name={name} email={email} avatarUrl={avatarUrl} size={size} />
      </span>
    );
  }
  return (
    <span
      className="relative inline-flex shrink-0"
      style={{ width: size + 8, height: size + 8 }}
      role="img"
      aria-label={`Deine Rolle: ${label}`}
      title={`Rolle: ${label}`}
    >
      {/* Weicher Verlauf direkt hinter dem Bild — kein harter
          Flächen-Block: leicht geblurrt, langsam drehend + atmend. */}
      <span
        aria-hidden
        className="role-halo-anim absolute inset-0 rounded-full"
        style={{
          background: `conic-gradient(from 40deg, ${halo.c1}, ${halo.c2}, ${halo.c1})`,
          filter: "blur(1.1px)",
          opacity: 0.95,
        }}
      />
      <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
        <Avatar name={name} email={email} avatarUrl={avatarUrl} size={size} />
      </span>
    </span>
  );
}

/* ---------- 2. Rollen-Zeichen für die Sidebar (oben rechts) ---------- */

const MARK_LABEL: Record<RoleKind, string> = {
  admin: "Admin",
  worker: "Team",
  client: "Kunde",
};

export function RoleMark({
  role,
  email,
  name,
}: {
  role: RoleKind;
  email?: string;
  name: string;
}) {
  const colors = seedColors(email || name);
  const halo = haloColors(colors.base, colors.second, role);
  const label = MARK_LABEL[role];
  return (
    <span
      className="inline-flex shrink-0 select-none items-center gap-1.5 rounded-full py-1 pl-2 pr-2.5 text-[12px] font-bold leading-none tracking-tight text-white shadow-sm"
      style={{ backgroundColor: halo.mark }}
      role="img"
      aria-label={`Deine Rolle: ${role === "worker" ? "Mitarbeiter" : label}`}
      title={`Rolle: ${role === "worker" ? "Mitarbeiter" : label}`}
    >
      <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-white/85" />
      {label}
    </span>
  );
}
