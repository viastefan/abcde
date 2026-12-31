import { deviceArt, deviceKnown } from "@/lib/device-guides";

/** 3D-Bild der Geräteart. Kennen wir die Art nicht, das Foto, sonst der Eimer. */
export default function DeviceArt({ kind, name, photo }: { kind?: string; name?: string; photo?: string }) {
  const foto = !deviceKnown(kind, name) && photo;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={foto || `/geraete/3d/${deviceArt(kind, name)}.webp`} alt="" aria-hidden className={foto ? "dv-foto" : "dv-art"} />;
}
