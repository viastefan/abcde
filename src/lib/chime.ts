/**
 * Kurzer Zweiklang, wenn Nello aufgeht (Stefan, 22.12.2026). Im Browser erzeugt, keine Datei, leise.
 * Derselbe Klang wie in der iPhone-App (AvenChime.swift): E5, dann H5, schnell ausklingend.
 */
let ctx: AudioContext | null = null;
export function avenChime() {
  try {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx = ctx || new AC();
    if (ctx.state === "suspended") void ctx.resume();
    const now = ctx.currentTime;
    for (const [freq, start, len] of [[659.25, 0, 0.18], [987.77, 0.1, 0.3]] as const) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0, now + start);
      gain.gain.linearRampToValueAtTime(0.11, now + start + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + start + len);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + start);
      osc.stop(now + start + len + 0.02);
    }
  } catch {
    /* ohne Ton geht es auch */
  }
}
