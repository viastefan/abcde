"use client";

import AppSzene from "./AppSzene";

/**
 * App auf einen Blick (Stefan, 16.12.2026): Laptop und Handy mit den gestalteten
 * App-Ausschnitten, damit man die App gleich sieht. Beispieldaten.
 */
export default function AppMockup() {
  return (
    <section className="am" aria-hidden>
      <div className="am-mac">
        <div className="am-screen"><AppSzene id="live" /></div>
        <div className="am-base" />
      </div>
      <div className="am-phone"><div className="am-ph-in"><AppSzene id="schicht" tall /></div></div>
    </section>
  );
}
