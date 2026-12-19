/**
 * Rollen-Badge (Ansage Stefan, 11.12.2026): Jede Person trägt in den
 * Personen-Karten ein sichtbares Rollen-Badge. Die Ableitung ist
 * überall dieselbe — Inhaber (Firmen-Eigentümer), sonst nach
 * Mitglieds-Rolle und Branche: In Reinigungs-Betrieben heißen die
 * Arbeitskräfte „Putzfee", sonst „Teammitglied"; Kunden heißen „Kunde".
 * Die FARBE des Badges ist systemweit EINE (siehe RoleBadge.tsx) —
 * niemals pro Person unterschiedlich.
 */
export function roleBadgeLabel(opts: {
  isOwner: boolean;
  memberRole?: string | null;
  industry?: string | null;
}): string {
  if (opts.isOwner) return "Inhaber";
  if (opts.memberRole === "client") return "Kunde";
  if ((opts.industry || "").trim().toLowerCase() === "reinigung") return "Putzfee";
  return "Teammitglied";
}
