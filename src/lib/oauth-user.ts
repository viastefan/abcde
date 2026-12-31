import { randomUUID } from "crypto";
import { findUser, saveUser } from "@/lib/auth";
import { gemerkterGutschein } from "@/lib/gutschein";
import type { OAuthProvider } from "@/lib/oauth";
import type { Source, StoredUser } from "@/lib/types";

/** Selbst gewählt oder bewusst entfernt? Der erste Avatar aus dem Namen (`/api/avatar?…`) und frühere Google-Fotos zählen nicht. */
export function eigenesBild(user: Pick<StoredUser, "avatarUrl" | "avatarAuto">): boolean {
  if (!user.avatarUrl) return Boolean(user.avatarAuto);
  return !user.avatarUrl.startsWith("/api/avatar?") && !/^https:\/\/[^/]*\.googleusercontent\.com\//.test(user.avatarUrl);
}

/** Konto zu einem Anbieter-Profil finden oder anlegen. Eine Stelle für Browser und iPhone-App. */
export async function oauthUser(profile: { email: string; name: string; avatarUrl?: string; provider: OAuthProvider; source?: Source }): Promise<StoredUser> {
  const cleanEmail = profile.email.trim().toLowerCase();
  const cleanName = profile.name.trim().slice(0, 80);
  let user = await findUser(cleanEmail);
  const gutschein = await gemerkterGutschein(user);
  if (!user) {
    user = {
      id: randomUUID(),
      name: cleanName || cleanEmail.split("@")[0],
      email: cleanEmail,
      // Kein Passwort: Anmeldung läuft nur über den Anbieter. Der
      // Passwort-Check schlägt mit leerem Hash immer fehl (auth.ts).
      passwordHash: "",
      // Wie bei der E-Mail-Registrierung: Direkt-Anmeldung = immer
      // Firmen-Inhaber (Admin); Mitarbeiter/Clients nur per Einladung.
      role: "lead",
      avatarUrl: profile.avatarUrl,
      oauthProvider: profile.provider,
      // Herkunft des ersten Besuchs (Lead-Messung), falls mitgekommen.
      source: profile.source,
      ...(gutschein ? { gutschein } : {}),
      createdAt: new Date().toISOString(),
    } satisfies StoredUser;
    await saveUser(user);
  } else {
    // Profil-Übernahme: Daten aus dem Anbieter-Konto ins Stundello-Profil
    // füllen — Bild übernehmen/aktualisieren (gleicher Anbieter), Name
    // nur, solange er noch der E-Mail-Platzhalter ist.
    let changed = false;
    // Das eigene Bild gehört der Person: Bisher ersetzte jede Anmeldung mit Google den gestalteten Avatar durch das Google-Foto
    // (A6, Stefan, 29.12.2026: „Avatar erstellt, wird nicht angezeigt"). Vom Anbieter kommt nur noch, wo keins gewählt ist.
    if (profile.avatarUrl && user.avatarUrl !== profile.avatarUrl && !eigenesBild(user)) {
      user.avatarUrl = profile.avatarUrl;
      user.avatarDrawn = undefined;
      changed = true;
    }
    if (!user.oauthProvider) {
      user.oauthProvider = profile.provider;
      changed = true;
    }
    if (cleanName && (!user.name || user.name === cleanEmail.split("@")[0])) {
      user.name = cleanName;
      changed = true;
    }
    // Herkunft nachtragen, solange am Konto noch keine steht.
    if (profile.source && !user.source) {
      user.source = profile.source;
      changed = true;
    }
    if (gutschein && !user.gutschein) {
      user.gutschein = gutschein;
      changed = true;
    }
    if (changed) await saveUser(user);
  }
  return user;
}
