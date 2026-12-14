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
import { useEffect, useState, type CSSProperties } from "react";
import Avatar from "./Avatar";
import { buildPersonFarbenPalette, setFarbenPalette } from "./Iris";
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

export function usePersonColors(avatarUrl: string | undefined, seed: string) {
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

/**
 * Lade-Farben-Sync (Stefan, 13.12.2026, 10:02 Uhr): Die Lade-Punkte
 * der Iris (Ton „farben") übernehmen die Farben der angemeldeten
 * Person — aus ihrem echten Profilbild (Extraktion oben) bzw. ihrer
 * Avatar-Farbgebung, gemischt mit der App-Palette (Aufbereitung in
 * Iris.tsx: buildPersonFarbenPalette). Einmal in der Shell gemountet;
 * rendert nichts. Beim Abmelden/Verlassen zurück auf die App-Palette.
 */
export function FarbenPersonSync({ avatarUrl, seed }: { avatarUrl?: string; seed: string }) {
  const colors = usePersonColors(avatarUrl, seed);
  useEffect(() => {
    setFarbenPalette(buildPersonFarbenPalette(colors.base, colors.second));
    return () => setFarbenPalette(null);
  }, [colors.base, colors.second]);
  return null;
}

/* ---------- 1. Profilbild mit Rollen-Schein (Header, Sidebar) ---------- */

/**
 * Zweite Fassung (Stefan, 13.12.2026, 08:40 Uhr — die erste war „einfach
 * nur ein Kreis“): KEIN Ring und keine Fläche um das Bild. Hinter dem
 * Profilbild schweben drei weiche, stark geblurrte Lichter in den Farben
 * des Bildes, die leicht über den Rand hinausscheinen und langsam
 * wandern. Das Profilbild selbst behält Größe und Platz — der Schein
 * liegt absolut dahinter und verschiebt nichts im Layout.
 * Admin: tiefe, dunklere Töne, kräftiger. Mitarbeiter: helle, leichte
 * Töne. Unter Plus nur ein ganz leiser, ruhender Schein; ab Plus die
 * volle, bewegte Wirkung. Reduce Motion = ruhend.
 */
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
  /** Volle bewegte Wirkung — nur ab Plus/Ultra (Tarif). */
  animated: boolean;
}) {
  const colors = usePersonColors(avatarUrl, email || name);
  const halo = haloColors(colors.base, colors.second, role);
  const label = role === "admin" ? "Admin" : role === "client" ? "Kunde" : "Mitarbeiter";
  // Vierte Fassung (Stefan, 14.12.2026): ein echter Ring, immer exakt
  // konzentrisch um das Bild — in jeder Größe. Breite und Abstand wachsen
  // mit der Bildgröße. Ab Ultra dreht sich ein Lichtbogen im Ring und ein
  // weicher Schein atmet dahinter; darunter bleibt ein ruhiger, dünner Ring.
  const ringW = Math.max(1.5, Math.round(size * 0.055 * 10) / 10);
  const gap = Math.max(1.5, Math.round(size * 0.05 * 10) / 10);
  return (
    <span
      className={`ra relative inline-flex shrink-0 ${animated ? "is-ultra" : ""} is-${role}`}
      style={
        {
          width: size,
          height: size,
          "--ra-w": `${ringW}px`,
          "--ra-gap": `${gap}px`,
          "--ra-c1": halo.c1,
          "--ra-c2": halo.c2,
          "--ra-c3": halo.ring,
        } as CSSProperties
      }
      role="img"
      aria-label={`Deine Rolle: ${label}`}
      title={`Rolle: ${label}`}
    >
      <span aria-hidden className="ra-glow" />
      <span aria-hidden className="ra-ring" />
      <span className="relative">
        {/* Liegt immer in einer eigenen Taste (Menü, Profil) — kein
            Personen-Menü, sonst schluckt es den Tipp. */}
        <Avatar name={name} email={email} avatarUrl={avatarUrl} size={size} noMenu />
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
  size,
}: {
  role: RoleKind;
  email?: string;
  name: string;
  size?: "sm";
}) {
  // Rollen-Pille (Stefan, 13.12.2026): Wort ohne Punkt, kräftige,
  // leuchtende Farbe je Rolle, vertikal mittig zum Firmennamen und
  // mit demselben Randabstand wie der Name links.
  const label = MARK_LABEL[role];
  return (
    <span
      className={`role-mark role-mark-${role} inline-flex ${size === "sm" ? "h-7 px-3 text-[14px]" : "h-8 px-3.5 text-[15px]"} shrink-0 select-none items-center rounded-full font-extrabold leading-none tracking-tight text-white`}
      role="img"
      aria-label={`Deine Rolle: ${role === "worker" ? "Mitarbeiter" : label}`}
      title={`Rolle: ${role === "worker" ? "Mitarbeiter" : label}`}
    >
      {label}
    </span>
  );
}
