"use client";

import { createContext, useContext, type ComponentProps, type ReactNode } from "react";
import Iris from "@/components/Iris";
import NelloSeide from "./NelloSeide";

/** Auf den Seiten des Entwurfs /neu ist Nello überall die Seidenfigur. Die übernommenen Abschnitte der alten Website zeichnen ihre Kugel über diese Hülle: ohne `SeideAn` bleibt es die alte Glaskugel. */
const Wahl = createContext(false);
export function SeideAn({ children }: { children: ReactNode }) { return <Wahl.Provider value>{children}</Wahl.Provider>; }
export default function Kugel(p: ComponentProps<typeof Iris>) {
  const size = p.size ?? 34;
  return useContext(Wahl) ? <NelloSeide size={size} ruhe={size < 60 ? 1 : 0} /> : <Iris {...p} />;
}
