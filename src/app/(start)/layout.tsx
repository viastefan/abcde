import type { ReactNode } from "react";
import "../website.css";

/** Website: nur ihr Teil der Gestaltung, damit sie schnell lädt (scripts/website-css.cjs). */
export default function Layout({ children }: { children: ReactNode }) { return children; }
