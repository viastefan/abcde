import SwiftUI

// Nachrichten in vier Farben und der Weg von der Nachricht zur Schicht (Stefan, 31.12.2026, 11:20):
// Rot = Risiko, Gelb = dringend, Grün = erledigt, Blau = freigegeben. Ein Tipp öffnet die Schicht mit Zeiten, Prüfung und Protokoll.

struct NoteMark: Equatable {
    let text: String
    let tone: TagTone

    /// „… hat noch nicht begonnen": steht auf Heute schon als rote Karte.
    static func isMissing(_ n: AppNotification) -> Bool { n.kind == "shift.start" && (n.title ?? "").lowercased().contains("noch nicht begonnen") }

    /// Die Texte kommen deutsch vom Server; gelesen wird Art und Titel, damit es auch mit dem jetzigen Server-Stand stimmt.
    @MainActor static func of(_ n: AppNotification) -> NoteMark? {
        let k = n.kind ?? "", t = ((n.title ?? "") + " " + (n.body ?? "")).lowercased(), head = (n.title ?? "").lowercased()
        // Was fertig ist, behält seine Farbe auch gelesen.
        if k == "time.decision" {
            if head.contains("freigegeben") { return NoteMark(text: T("Freigegeben"), tone: .blue) }
            if head.contains("zurück") { return NoteMark(text: T("Zurückgegeben"), tone: .yellow) }
            if head.contains("korrigiert") { return NoteMark(text: T("Korrigiert"), tone: .yellow) }
        }
        if k == "shift.done" || k == "task.done" || k == "room.done" { return NoteMark(text: T("Erledigt"), tone: .green) }
        if k == "shift.decision", head.contains("nicht angetreten") { return NoteMark(text: T("Nicht angetreten"), tone: .red) }
        if k.hasSuffix(".decision") {
            if head.contains("abgelehnt") { return NoteMark(text: T("Abgelehnt"), tone: .red) }
            if ["genehmigt", "bestätigt", "verschoben", "freigegeben", "entschuldigt", "eingetragen", "angenommen"].contains(where: { head.contains($0) }) { return NoteMark(text: T("Genehmigt"), tone: .blue) }
        }
        guard n.isUnread || n.level != nil else { return nil }
        if isMissing(n) { return NoteMark(text: T("Fehlt"), tone: .red) }
        if k == "incident.new" || k == "note.damage" || t.contains("zahlung hat nicht geklappt") { return NoteMark(text: T("Risiko"), tone: .red) }
        if n.level == "dringend" { return NoteMark(text: T("Dringend"), tone: .yellow) }
        if n.level == "wichtig" { return NoteMark(text: T("Wichtig"), tone: .yellow) }
        return nil
    }
}

/// Eine beendete Schicht: wer, wo, wie lange, was die Prüfung sagt, das Protokoll. Die Leitung gibt sie von hier frei.
struct ShiftProofSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let id: String
    let email: String?

    struct Row: Decodable, Equatable {
        struct Approval: Decodable, Equatable { var status: String?; var byName: String?; var at: String?; var comment: String? }
        struct Pause: Decodable, Equatable { var startAt: String?; var endAt: String? }
        var id: String; var userEmail: String?; var userName: String?
        var startAt: String; var endAt: String?; var label: String?
        var netMinutes: Int?; var breakMinutes: Int?
        var breaks: LossyList<Pause>?
        var approval: Approval?; var check: ProtectionData.Check?; var note: String?; var own: Bool?
        static func == (a: Row, b: Row) -> Bool { a.id == b.id && a.approval == b.approval && a.endAt == b.endAt && a.netMinutes == b.netMinutes }
    }
    private struct Listing: Decodable { var times: LossyList<Row>? }
    private struct Ok: Decodable {}

    @State private var row: Row?
    @State private var loaded = false
    @State private var busy = false
    @State private var error: String?
    @State private var back = false
    @State private var why = ""
    @State private var height: CGFloat = 460

    private var released: Bool { row?.approval?.status == "freigegeben" }
    private var returned: Bool { row?.approval?.status == "zurueck" }
    private var findings: [String] {
        guard let c = row?.check else { return [] }
        let list = c.findings
        return list.isEmpty ? c.points.filter { $0.level == "hinweis" }.map { Say.point($0) } : list
    }
    private var tone: TagTone { released ? .blue : returned || !findings.isEmpty ? .yellow : .green }
    private var word: String { released ? T("Freigegeben") : returned ? T("Zurückgegeben") : findings.isEmpty ? T("Erledigt") : T("Bitte ansehen") }
    private var canDecide: Bool { state.lens == .admin && row != nil && row?.approval == nil && row?.own != true && row?.endAt != nil }

    var body: some View {
        FootScroll {
            VStack(alignment: .leading, spacing: 16) {
                if let r = row { content(r) }
                else if loaded { EmptyState(symbol: "clock", title: T("Schicht nicht gefunden"), text: T("Sie wurde vielleicht gelöscht oder korrigiert.")) }
                else { ProgressView().frame(maxWidth: .infinity, minHeight: 200) }
                if let error { Text(error).font(.pt(15, .semibold)).foregroundStyle(Palette.danger).padding(14).frame(maxWidth: .infinity, alignment: .leading).background(Palette.danger.opacity(0.10), in: RoundedRectangle(cornerRadius: 18, style: .continuous)) }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, Metrics.gripSpace).padding(.bottom, 12)
            .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { height = $0 }
        } foot: {
            if canDecide {
                if back {
                    PrimaryButton(title: T("Zurückschicken"), isLoading: busy, isEnabled: why.trimmingCharacters(in: .whitespaces).count >= 3, solid: true) { decide("zurueck") }
                } else {
                    PrimaryButton(title: T("Zeit freigeben"), isLoading: busy, solid: true) { decide("freigegeben") }
                    QuietButton(title: T("Zurückschicken")) { withAnimation(.schifta) { back = true } }
                }
            }
        }
        .sheetGround()
        .presentationDetents([.height(min(780, height + (canDecide ? (back ? 110 : 170) : 40)))])
        .task { await load() }
    }

    @ViewBuilder private func content(_ r: Row) -> some View {
        let full = tone == .blue, site = (r.label ?? "").trimmingCharacters(in: .whitespaces)
        let who = r.userName.map { Who.shown($0, r.userEmail) } ?? T("Ich")
        VStack(alignment: .leading, spacing: 14) {
            HStack(alignment: .top, spacing: 14) {
                Avatar(name: r.userName ?? state.me?.name ?? "", size: 52, email: r.userEmail ?? state.me?.email, live: false)
                VStack(alignment: .leading, spacing: 5) {
                    StateTag(text: word, tone: tone, onFull: full)
                    Text(who).font(.pt(20, .bold)).tracking(-0.4).lineLimit(1)
                    Text([site.isEmpty ? T("Ohne Objekt") : site, ISODate.parse(r.startAt).map { Fmt.dayShort($0) } ?? ""].filter { !$0.isEmpty }.joined(separator: ", ")).font(.pt(15, .medium)).opacity(0.86).lineLimit(1).minimumScaleFactor(0.85)
                }
                Spacer(minLength: 0)
            }
            HStack(alignment: .firstTextBaseline, spacing: 10) {
                Text(ShiftCard.brief(r.netMinutes ?? 0)).font(.fixed(34, .heavy)).tracking(-1).monospacedDigit()
                Spacer(minLength: 0)
                Text(Fmt.time(iso: r.startAt) + " – " + Fmt.time(iso: r.endAt)).font(.pt(17, .semibold)).monospacedDigit().opacity(0.9)
            }
            .lineLimit(1).minimumScaleFactor(0.8)
        }
        .foregroundStyle(full ? Color.white : Palette.ink)
        .padding(18).frame(maxWidth: .infinity, alignment: .leading)
        .background(tone.ground, in: RoundedRectangle(cornerRadius: 28, style: .continuous))

        if let b = r.breakMinutes, b > 0 { line("cup.and.saucer.fill", T("Pause"), ShiftCard.brief(b)) }
        if released, let by = r.approval?.byName { line("checkmark", T("Freigegeben von"), by) }
        if returned, let c = r.approval?.comment, !c.isEmpty { block([c], .yellow) }
        if !released {
            if findings.isEmpty { line("checkmark", T("Prüfung"), T("Passt zum Plan")) } else { block(findings, .yellow) }
        }
        if let n = r.note, !n.isEmpty { Text("„" + n + "“").font(Typo.body).foregroundStyle(Palette.ink).fixedSize(horizontal: false, vertical: true).padding(.horizontal, 4) }
        if back {
            TextField(T("Was soll geändert werden?"), text: $why, axis: .vertical).lineLimit(2...6).fieldStyle().transition(.opacity)
        }
        if r.endAt != nil {
            ProtocolKey(id: r.id, email: r.userEmail, day: String(r.startAt.prefix(10))) { loading in
                HStack(spacing: 14) {
                    Group { if loading { ProgressView().tint(Palette.ink) } else { Image(systemName: "checkmark.seal.fill").font(.mark(20, .semibold)) } }.frame(width: 28)
                    VStack(alignment: .leading, spacing: 1) {
                        Text(T("Protokoll mit Zertifikat")).font(.pt(17, .semibold))
                        Text(T("Zeiten, Prüfung und Siegel als PDF")).font(.pt(15, .medium)).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.85)
                    }
                    Spacer(minLength: 0)
                }
                .foregroundStyle(Palette.ink).padding(.horizontal, 16).frame(maxWidth: .infinity, minHeight: 64).background(Palette.fill, in: RoundedRectangle(cornerRadius: 22, style: .continuous)).contentShape(Rectangle())
            }
        }
    }

    private func line(_ symbol: String, _ title: String, _ value: String) -> some View {
        HStack(spacing: 14) {
            Image(systemName: symbol).font(.mark(16, .semibold)).foregroundStyle(Palette.soft).frame(width: 28)
            Text(title).font(Typo.strong).foregroundStyle(Palette.ink)
            Spacer(minLength: 8)
            Text(value).font(Typo.strong).foregroundStyle(Palette.soft).lineLimit(1)
        }
        .padding(.horizontal, 16).frame(minHeight: 44)
    }
    private func block(_ list: [String], _ t: TagTone) -> some View {
        VStack(alignment: .leading, spacing: 6) { ForEach(list, id: \.self) { Text($0).font(.pt(15, .semibold)).foregroundStyle(t.ink).fixedSize(horizontal: false, vertical: true) } }
            .padding(14).frame(maxWidth: .infinity, alignment: .leading).background(t.wash, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
    }

    private func load() async {
        if state.lens == .admin, let r: Listing = try? await state.api.get("api/admin/times"), let hit = r.times?.items.first(where: { $0.id == id }) {
            withAnimation(.schifta) { row = hit }
        } else {
            // Die eigene Schicht: was das Gerät schon weiß, frisch geholt.
            await state.refreshShifts()
            if let s = state.shifts.first(where: { $0.id == id }) ?? (id.isEmpty ? state.shifts.first(where: { $0.isDone && $0.approval?.status != nil }) : nil) {
                withAnimation(.schifta) {
                    row = Row(id: s.id, userEmail: state.me?.email, userName: state.me?.name, startAt: s.startAt, endAt: s.endAt, label: s.label, netMinutes: Int(s.netMs() / 60_000), breakMinutes: Int(s.breakMs() / 60_000),
                              approval: s.approval?.status.map { Row.Approval(status: $0, byName: nil, at: nil, comment: s.approval?.comment) }, note: s.note)
                }
            }
        }
        withAnimation(.schifta) { loaded = true }
    }

    private func decide(_ d: String) {
        guard !busy else { return }
        busy = true; error = nil
        var b: [String: Any] = ["decision": d, "ids": [id]]
        if d == "zurueck" { b["comment"] = why.trimmingCharacters(in: .whitespaces) }
        Task {
            do {
                let _: Ok = try await state.api.request("PATCH", "api/admin/times", body: b)
                Haptics.notify(.success); back = false
                await load()
                state.livePulse += 1
            } catch { Haptics.notify(.error); self.error = state.handle(error) }
            busy = false
        }
    }
}
