import { randomUUID } from "crypto";
import { findUser, saveUser } from "@/lib/auth";
import { gemerkterGutschein } from "@/lib/gutschein";
import type { OAuthProvider } from "@/lib/oauth";
import type { Source, StoredUser } from "@/lib/types";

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
    if (profile.avatarUrl && user.avatarUrl !== profile.avatarUrl) {
      user.avatarUrl = profile.avatarUrl;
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
