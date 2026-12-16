import { deviceArt } from "@/lib/device-guides";

/** Zeichnung je Geräteart, solange kein Foto da ist. */
export default function DeviceArt({ kind }: { kind: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`/geraete/${deviceArt(kind)}.svg?v=2`} alt="" aria-hidden className="dv-art" />;
}
