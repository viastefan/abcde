import type { Metadata } from "next";
import SiteNav from "@/components/SiteNav";
import StartFilm from "@/components/StartFilm";
import ForceDark from "@/components/ForceDark";
import StartBelow from "@/components/StartBelow";
import { SiteFooter, siteScopeClass } from "@/components/SiteChrome";

export const metadata: Metadata = { title: "Schifta (Start 2, Test)", robots: { index: false, follow: false } };

export default function Start2() {
  return (
    <div className={`dark ${siteScopeClass} s2`}>
      <main className="w-full">
        <ForceDark />
        <SiteNav infoBar />
        <div className="s2-wrap"><StartFilm /></div>
        <StartBelow />
      </main>
      <SiteFooter />
    </div>
  );
}
