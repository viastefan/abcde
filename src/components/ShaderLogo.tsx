/**
 * Das S beim Laden: es steht ruhig da, ohne Licht und ohne Bewegung (Stefan, 26.12.2026, 18:47: „Logo anfangs doch nicht
 * animieren"). Davor lief Licht als Shader hindurch (25.12.2026). iPhone macht es genauso (RootView.swift, LaunchView).
 */
export default function ShaderLogo({ size = 96, className = "" }: { size?: number; className?: string }) {
  const w = Math.round(size * 0.7577);
  return (
    <span className={`sl ${className}`} style={{ width: w, height: size }} aria-hidden>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="sl-ruhig" src="/brand/stundello-s-stahl.png?v=4" alt="" width={w} height={size} draggable={false} />
    </span>
  );
}
