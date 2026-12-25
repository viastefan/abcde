"use client";
import { LiquidMetal } from "@paper-design/shaders-react";
import LogoShader, { KineticWords } from "@/components/LogoShader";
/** Nur zum Ansehen des Lade-Logos, wird wieder entfernt. */
export default function P() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-5 bg-paper px-8 text-center">
      <LogoShader size={150} />
      <KineticWords words={["Schichten", "Zeiten", "Aufgaben", "Team"]} />
      <div className="flex gap-2">
        <LiquidMetal image="/brand/s-form.png" colorBack="#dddddd" style={{ width: 120, height: 120 }} />
        <LiquidMetal image="/brand/s-form.png" shape="none" colorBack="#00000000" colorTint="#2fe0a8" style={{ width: 120, height: 120 }} />
        <LiquidMetal style={{ width: 120, height: 120 }} />
      </div>
    </main>
  );
}
