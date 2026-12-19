/** Ein Zeichen des Satzes (`public/icons3d`, Quelle `scripts/zeichen`), das beim Erscheinen weich aufgeht. Ersetzt die Punkte-Zeichen (17.12.2026). */
export default function Zeichen({ name, size = 96 }: { name: string; size?: number }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img className="zeichen-in" src={`/icons3d/${name}.png`} width={size} height={size} alt="" aria-hidden draggable={false} />
  );
}
