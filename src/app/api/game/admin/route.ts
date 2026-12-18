import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { saveUser } from "@/lib/auth";
import { vacationEntitlement } from "@/lib/types";
import { recordAudit } from "@/lib/audit";
import { findUser } from "@/lib/auth";
import { adminCompanyOf, companyMembers, findMember } from "@/lib/company";
import {
  awardCoins,
  bonusLabel,
  bonusPath,
  listBonuses,
  type BonusKind,
  type GameBonus,
  balanceOf,
  gameSettings,
  getRewardSafe,
  levelFor,
  lifetimeOf,
  listLedger,
  listRedemptions,
  listRewards,
  redemptionPath,
  rewardPath,
  saveGameSettings,
  trophyDoc,
  TROPHIES,
  verifyLedger,
  type GameReward,
  type GameSettings,
  type Redemption,
} from "@/lib/game";
import { notifyUser } from "@/lib/notify";
import { currentUser } from "@/lib/session";
import { deleteJson, putJson, updateJson } from "@/lib/store";
import { payrollMonth } from "@/lib/payroll";

/**
 * Belohnungen verwalten (nur Admin/Inhaber, nur eigene Firma):
 * Einstellungen (an/aus, Punkte je Ereignis, Stufen mit Namen),
 * Prämien-Katalog, Einlösungen (bestätigen → Punkte werden gebucht,
 * ablehnen mit Nachricht, als eingelöst markieren), Korrektur mit
 * Grund (Audit). Keine Rangliste — das Team steht alphabetisch.
 */
async function adminContext() {
  const session = await currentUser();
  if (!session) return { error: NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 }) };
  const me = await findUser(session.email);
  if (!me || me.role !== "lead") {
    return { error: NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 }) };
  }
  const company = await adminCompanyOf(me);
  if (!company) return { error: NextResponse.json({ error: "Du bist noch in keiner Firma." }, { status: 400 }) };
  return { me, company };
}

export async function GET() {
  const ctx = await adminContext();
  if ("error" in ctx) return ctx.error;
  const { company } = ctx;
  const settings = await gameSettings(company.id);
  const members = (await companyMembers(company.id)).filter((m) => (m.memberRole || "worker") !== "client");
  const team = await Promise.all(
    members.map(async (m) => {
      const [entries, doc] = await Promise.all([listLedger(company.id, m.email), trophyDoc(company.id, m.email)]);
      const lifetime = lifetimeOf(entries);
      const last = [...doc.unlocked].sort((a, b) => b.at.localeCompare(a.at))[0];
      return {
        email: m.email.toLowerCase(),
        name: m.name,
        balance: balanceOf(entries),
        level: levelFor(lifetime, settings.levels),
        milestone: last ? TROPHIES.find((t) => t.id === last.id)?.title || null : null,
        chainOk: verifyLedger(entries).ok,
      };
    }),
  );
  // Alphabetisch — bewusst keine Sortierung nach Punkten (kein Vergleich).
  team.sort((a, b) => a.name.localeCompare(b.name, "de"));
  const [rewards, redemptions] = await Promise.all([listRewards(company.id), listRedemptions(company.id)]);
  // Zuverlässigkeit im laufenden Monat: nie krank + Schichten → Vorschlag für einen Bonus.
  const month = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" }).slice(0, 7);
  const bonuses = await listBonuses(company.id);
  let reliability: { email: string; name: string; shifts: number; sickDays: number; suggest: boolean; given: boolean }[] = [];
  try {
    const { rows } = await payrollMonth(company, ctx.me, month);
    reliability = rows
      .filter((r) => members.some((m) => m.email.toLowerCase() === r.email.toLowerCase()))
      .map((r) => ({
        email: r.email.toLowerCase(),
        name: r.name,
        shifts: r.shiftsApproved + r.shiftsOpen,
        sickDays: r.sickDays,
        suggest: r.sickDays === 0 && r.shiftsApproved + r.shiftsOpen >= 8,
        given: bonuses.some((b) => b.month === month && b.userEmail === r.email.toLowerCase()),
      }))
      .sort((a, b) => a.name.localeCompare(b.name, "de"));
  } catch {
    reliability = [];
  }
  return NextResponse.json({ settings, team, rewards, redemptions, reliability, bonuses: bonuses.slice(0, 30), month });
}

const findRedemption = async (companyId: string, id: unknown) =>
  typeof id === "string" && /^[\w-]{1,80}$/.test(id) ? updateJson<Redemption>(redemptionPath(companyId, id), () => undefined) : null;

export async function POST(req: Request) {
  const ctx = await adminContext();
  if ("error" in ctx) return ctx.error;
  const { me, company } = ctx;
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body.action !== "string") {
    return NextResponse.json({ error: "Aktion fehlt." }, { status: 400 });
  }
  const audit = (action: "game.settings" | "game.correct" | "game.redeem" | "game.bonus", summary: string, targetEmail = me.email) =>
    recordAudit({ actorEmail: me.email, actorName: me.name, targetEmail, companyId: company.id, action, summary }).catch(() => undefined);

  if (body.action === "settings") {
    const cur = await gameSettings(company.id);
    const raw = (body.settings || {}) as Partial<GameSettings>;
    const next = await saveGameSettings(company.id, {
      ...cur,
      ...(typeof raw.enabled === "boolean" ? { enabled: raw.enabled } : {}),
      ...(raw.points && typeof raw.points === "object" ? { points: { ...cur.points, ...raw.points } } : {}),
      ...(Array.isArray(raw.levels) ? { levels: raw.levels } : {}),
      ...(typeof raw.inspectionMin === "number" ? { inspectionMin: raw.inspectionMin } : {}),
      updatedAt: new Date().toISOString(),
      updatedBy: me.email.toLowerCase(),
    });
    await audit(
      "game.settings",
      `Belohnungen ${next.enabled ? "an" : "aus"}; Stufen: ${next.levels.map((l) => `${l.name} ab ${l.at}`).join(", ")}`,
    );
    return NextResponse.json({ settings: next });
  }

  if (body.action === "reward-create" || body.action === "reward-update") {
    const title = typeof body.title === "string" ? body.title.trim().slice(0, 80) : "";
    const cost = Math.round(Number(body.cost));
    if (!title) return NextResponse.json({ error: "Bitte einen Namen für die Prämie angeben." }, { status: 400 });
    if (!Number.isFinite(cost) || cost < 1 || cost > 100000) {
      return NextResponse.json({ error: "Punkte bitte zwischen 1 und 100.000 angeben." }, { status: 400 });
    }
    if (body.action === "reward-create") {
      const reward: GameReward = {
        id: randomUUID(),
        companyId: company.id,
        title,
        description: typeof body.description === "string" ? body.description.trim().slice(0, 200) || undefined : undefined,
        cost,
        active: body.active !== false,
        createdBy: me.email.toLowerCase(),
        createdAt: new Date().toISOString(),
      };
      await putJson(rewardPath(company.id, reward.id), reward);
      return NextResponse.json({ reward });
    }
    const existing = typeof body.id === "string" ? await getRewardSafe(company.id, body.id) : null;
    if (!existing) return NextResponse.json({ error: "Prämie nicht gefunden." }, { status: 404 });
    const updated: GameReward = {
      ...existing,
      title,
      description: typeof body.description === "string" ? body.description.trim().slice(0, 200) || undefined : existing.description,
      cost,
      active: typeof body.active === "boolean" ? body.active : existing.active,
    };
    await putJson(rewardPath(company.id, updated.id), updated);
    return NextResponse.json({ reward: updated });
  }

  if (body.action === "reward-delete") {
    const existing = typeof body.id === "string" ? await getRewardSafe(company.id, body.id) : null;
    if (!existing) return NextResponse.json({ error: "Prämie nicht gefunden." }, { status: 404 });
    await deleteJson(rewardPath(company.id, existing.id));
    return NextResponse.json({ ok: true });
  }

  if (body.action === "decide") {
    const redemption = await findRedemption(company.id, body.redemptionId);
    if (!redemption || redemption.companyId !== company.id) return NextResponse.json({ error: "Einlösung nicht gefunden." }, { status: 404 });
    if (redemption.status !== "angefragt") {
      return NextResponse.json({ error: "Diese Anfrage ist bereits entschieden." }, { status: 409 });
    }
    const decision = body.decision === "bestaetigt" || body.decision === "eingeloest" ? "bestaetigt" : body.decision === "abgelehnt" ? "abgelehnt" : null;
    if (!decision) return NextResponse.json({ error: "Entscheidung fehlt." }, { status: 400 });
    const message = typeof body.message === "string" ? body.message.trim().slice(0, 300) || undefined : undefined;
    const entries = await listLedger(company.id, redemption.userEmail);
    const charged = entries.some((e) => e.kind === "praemie" && e.refId === redemption.id);
    if (decision === "bestaetigt") {
      if (!charged && balanceOf(entries) < redemption.cost) {
        return NextResponse.json({ error: `${redemption.userName} hat dafür gerade nicht genug Punkte.` }, { status: 409 });
      }
      // Punkte jetzt buchen — idempotent über die Einlösung (Alt-Anfragen waren schon gebucht).
      await awardCoins({
        companyId: company.id,
        userEmail: redemption.userEmail,
        kind: "praemie",
        coins: -redemption.cost,
        reason: `Prämie: ${redemption.title}`,
        refId: redemption.id,
        byEmail: me.email,
      });
    } else if (charged) {
      await awardCoins({
        companyId: company.id,
        userEmail: redemption.userEmail,
        kind: "praemie-rueck",
        coins: redemption.cost,
        reason: `Punkte zurück: ${redemption.title}`,
        refId: `${redemption.id}:rueck`,
        byEmail: me.email,
      });
    }
    const updated: Redemption = {
      ...redemption,
      status: decision === "bestaetigt" ? "aktiv" : "abgelehnt",
      decidedAt: new Date().toISOString(),
      decidedBy: me.email.toLowerCase(),
      ...(message ? { message } : {}),
    };
    await putJson(redemptionPath(company.id, updated.id), updated);
    await audit("game.redeem", `Prämie „${redemption.title}" für ${redemption.userName} ${decision === "bestaetigt" ? "bestätigt" : "abgelehnt"}${message ? `: ${message}` : ""}`, redemption.userEmail);
    await notifyUser({
      userEmail: redemption.userEmail,
      companyId: company.id,
      kind: "game.reward",
      title: decision === "bestaetigt" ? `„${redemption.title}" ist bestätigt` : `„${redemption.title}" wurde abgelehnt`,
      body: message || (decision === "bestaetigt" ? "Die Punkte sind gebucht, die Prämie ist aktiv." : "Deine Punkte bleiben dir."),
    }).catch(() => undefined);
    return NextResponse.json({ redemption: updated });
  }

  if (body.action === "used") {
    const redemption = await findRedemption(company.id, body.redemptionId);
    if (!redemption || redemption.companyId !== company.id) return NextResponse.json({ error: "Einlösung nicht gefunden." }, { status: 404 });
    if (redemption.status !== "aktiv") return NextResponse.json({ error: "Nur eine aktive Prämie lässt sich als eingelöst markieren." }, { status: 409 });
    const updated: Redemption = { ...redemption, status: "eingeloest", usedAt: new Date().toISOString() };
    await putJson(redemptionPath(company.id, updated.id), updated);
    await audit("game.redeem", `Prämie „${redemption.title}" für ${redemption.userName} als eingelöst markiert`, redemption.userEmail);
    return NextResponse.json({ redemption: updated });
  }

  if (body.action === "correct") {
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const coins = Math.round(Number(body.coins));
    const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 200) : "";
    const member = (await companyMembers(company.id)).find((m) => m.email.toLowerCase() === email);
    if (!member) return NextResponse.json({ error: "Die Person gehört nicht zu deiner Firma." }, { status: 404 });
    if (!Number.isFinite(coins) || coins === 0 || Math.abs(coins) > 10000) {
      return NextResponse.json({ error: "Bitte eine Punktzahl angeben (nicht 0)." }, { status: 400 });
    }
    if (reason.length < 5) return NextResponse.json({ error: "Eine Korrektur braucht einen Grund." }, { status: 400 });
    const fb = await awardCoins({
      companyId: company.id,
      userEmail: email,
      kind: "korrektur",
      coins,
      reason: `Korrektur: ${reason}`,
      refId: randomUUID(),
      byEmail: me.email,
    });
    await audit("game.correct", `Punkte-Korrektur für ${member.name}: ${coins > 0 ? "+" : ""}${coins} — ${reason}`, email);
    await notifyUser({
      userEmail: email,
      companyId: company.id,
      kind: "game.reward",
      title: "Punkte korrigiert",
      body: `${coins > 0 ? "+" : ""}${coins} Punkte. Grund: ${reason}`,
    }).catch(() => undefined);
    return NextResponse.json({ balance: fb.balance });
  }

  if (body.action === "bonus") {
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const kind = body.kind as BonusKind;
    const member = (await companyMembers(company.id)).find((m) => m.email.toLowerCase() === email);
    if (!member) return NextResponse.json({ error: "Die Person gehört nicht zu deiner Firma." }, { status: 404 });
    if (!["prozent", "freier-tag", "punkte"].includes(kind)) return NextResponse.json({ error: "Bonus-Art fehlt." }, { status: 400 });
    const value = kind === "freier-tag" ? 1 : Math.round(Number(body.value) * 10) / 10;
    if (!Number.isFinite(value) || value <= 0 || (kind === "prozent" && value > 50) || (kind === "punkte" && value > 10000)) {
      return NextResponse.json({ error: kind === "prozent" ? "Prozent bitte zwischen 1 und 50." : "Bitte einen gültigen Wert angeben." }, { status: 400 });
    }
    const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 200) : "";
    if (reason.length < 3) return NextResponse.json({ error: "Bitte einen kurzen Grund angeben." }, { status: 400 });
    const month = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" }).slice(0, 7);
    if ((await listBonuses(company.id)).some((b) => b.userEmail === email && b.month === month && b.kind === kind)) {
      return NextResponse.json({ error: `${member.name.split(" ")[0]} hat diesen Monat schon einen solchen Bonus bekommen.` }, { status: 409 });
    }
    const bonus: GameBonus = {
      id: randomUUID(),
      companyId: company.id,
      userEmail: email,
      userName: member.name,
      month,
      kind,
      value,
      reason,
      byEmail: me.email.toLowerCase(),
      at: new Date().toISOString(),
    };
    await putJson(bonusPath(company.id, bonus.id), bonus);
    if (kind === "punkte") {
      await awardCoins({ companyId: company.id, userEmail: email, kind: "korrektur", coins: Math.round(value), reason: `Bonus: ${reason}`, refId: bonus.id, byEmail: me.email });
    }
    if (kind === "freier-tag") {
      // Der freie Tag wird wirklich gutgeschrieben: ein Urlaubstag mehr im Jahr.
      const target = (await findMember(email, company.id)) || (await findUser(email));
      if (target) {
        target.vacationDays = vacationEntitlement(target) + 1;
        await saveUser(target);
      }
    }
    await audit("game.bonus", `Bonus für ${member.name}: ${bonusLabel(bonus)} (${month}) — ${reason}`, email);
    await notifyUser({
      userEmail: email,
      companyId: company.id,
      kind: "game.reward",
      title: `Bonus: ${bonusLabel(bonus)}`,
      body: reason,
    }).catch(() => undefined);
    return NextResponse.json({ bonus });
  }

  return NextResponse.json({ error: "Das hat nicht geklappt. Bitte aktualisiere die App und versuche es noch einmal." }, { status: 400 });
}
