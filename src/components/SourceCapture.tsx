"use client";

import { useEffect } from "react";
import { captureSource } from "@/lib/source";

/** Hält beim ersten Seitenaufruf fest, woher der Besuch kam (siehe lib/source.ts). Rendert nichts. */
export default function SourceCapture() {
  useEffect(() => {
    captureSource();
  }, []);
  return null;
}
