import PhotosUI
import SwiftUI

// MARK: - Schaden der Versicherung melden (`GET/POST /api/staff`, Server: lib/insurance-claims.ts)
//
// Stefan, 02.01.2027: „Schäden bei der Versicherung melden." Die Leitung hält fest, was passiert ist, bekommt daraus eine fertige
// Meldung zum Weiterleiten und führt den Stand. Die App schickt nichts an die Versicherung: geteilt wird über das Blatt des Systems.
// Fotos bleiben auf dem Gerät und gehen erst beim Teilen mit. Kein Sprachmodell, auch nicht Nello.

struct ClaimItem: Decodable, Identifiable, Hashable {
    struct Step: Decodable, Hashable { var at: String; var status: String; var byName: String?; var note: String? }
    var id: String
    var kind: String
    var what: String
    var day: String
    var time: String?
    var site: String?
    var place: String?
    var harmed: String?
    var amount: Double?
    var policyId: String?
    var insurer: String?
    var policyNumber: String?
    var claimNumber: String?
    var photos: Int?
    var status: String
    var at: String
    var byName: String?
    var history: [Step]?

    enum CodingKeys: String, CodingKey {
        case id, kind, what, day, time, site, place = "where", harmed, amount, policyId, insurer, policyNumber, claimNumber, photos, status, at, byName, history
    }
}

private struct ClaimList: Decodable { var claims: LossyList<ClaimItem>? }
private struct ClaimAnswer: Decodable { var claim: ClaimItem; var report: String; var claims: LossyList<ClaimItem>? }

enum ClaimSay {
    static let kinds = ["sach", "glas", "schluessel", "person", "fahrzeug", "andere"]
    static func kind(_ k: String) -> String {
        switch k {
        case "sach": return T("Sachschaden beim Kunden")
        case "glas": return T("Glasschaden")
        case "schluessel": return T("Schlüssel verloren")
        case "person": return T("Person verletzt")
        case "fahrzeug": return T("Fahrzeug")
        default: return T("Anderer Schaden")
        }
    }
    static let states = ["gemeldet", "pruefung", "reguliert", "abgelehnt"]
    static func state(_ s: String) -> String {
        switch s {
        case "gemeldet": return T("Gemeldet")
        case "pruefung": return T("In Prüfung")
        case "reguliert": return T("Reguliert")
        case "abgelehnt": return T("Abgelehnt")
        default: return T("Entwurf")
        }
    }
    /// Entwurf grau, unterwegs gelb, reguliert grün, abgelehnt rot.
    static func tone(_ s: String) -> TagTone? {
        switch s {
        case "gemeldet", "pruefung": return .yellow
        case "reguliert": return .green
        case "abgelehnt": return .red
        default: return nil
        }
    }
}

private struct ClaimTag: View {
    let status: String
    var body: some View {
        let tone = ClaimSay.tone(status)
        Text(ClaimSay.state(status)).font(.pt(14, .semibold)).lineLimit(1).fixedSize()
            .foregroundStyle(tone?.ink ?? Palette.soft)
            .padding(.horizontal, 10).frame(height: 26)
            .background(tone?.fill ?? Palette.ink.opacity(0.06), in: Capsule())
    }
}

/// Abschnitt auf „Versicherung und Lohndaten", nur in der Leitungssicht: die Vorgänge mit Stand und die Taste für einen neuen.
struct ClaimsSection: View {
    @EnvironmentObject private var state: AppState
    let policies: [StaffResponse.Policy]
    @State private var claims: [ClaimItem] = []
    @State private var adding = false
    @State private var open: ClaimItem?
    @State private var all = false

    var body: some View {
        VStack(alignment: .leading, spacing: Metrics.headingGap) {
            Text(T("Schaden melden")).sectionHead()
            VStack(alignment: .leading, spacing: 12) {
                if claims.isEmpty {
                    Text(T("Ist beim Kunden etwas kaputtgegangen? Halte es hier fest und leite die fertige Meldung an deine Versicherung weiter."))
                        .font(Typo.body).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
                } else {
                    VStack(spacing: 0) {
                        ForEach(all ? claims : Array(claims.prefix(4))) { c in
                            Button { Haptics.tap(); open = c } label: { row(c) }.buttonStyle(PressStyle())
                        }
                    }
                    .padding(.vertical, 6).dayWell()
                    if claims.count > 4 {
                        Button { withAnimation(.schifta) { all.toggle() } } label: {
                            Text(all ? T("Weniger zeigen") : T("Alle %d zeigen", claims.count)).font(Typo.strong).foregroundStyle(Palette.soft).frame(maxWidth: .infinity, minHeight: 44).contentShape(Rectangle())
                        }
                        .buttonStyle(PressStyle())
                    }
                }
                QuietButton(title: T("Schaden melden")) { adding = true }
            }
            .padding(14).padding(.top, 6).frame(maxWidth: .infinity, alignment: .leading).cardGround(Metrics.cardRadius)
            .environment(\.onCard, true)
        }
        .task { await load() }
        .sheet(isPresented: $adding, onDismiss: { Task { await load() } }) { ClaimFormSheet(policies: policies).fittedSheet() }
        .sheet(item: $open, onDismiss: { Task { await load() } }) { c in ClaimSheet(id: c.id).fittedSheet() }
    }

    private func row(_ c: ClaimItem) -> some View {
        HStack(spacing: 12) {
            VStack(alignment: .leading, spacing: 1) {
                Text(ClaimSay.kind(c.kind)).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.85)
                Text([Say.day(c.day), c.site ?? ""].filter { !$0.isEmpty }.joined(separator: ", ")).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.85)
            }
            Spacer(minLength: 8)
            ClaimTag(status: c.status)
        }
        .padding(.horizontal, 14).padding(.vertical, 9).contentShape(Rectangle())
        .accessibilityElement(children: .combine)
    }

    private func load() async {
        if let r: ClaimList = try? await state.api.get("api/staff", query: ["claims": "1"]) {
            withAnimation(.schifta) { claims = r.claims?.items ?? [] }
        }
    }
}

// MARK: - Neuer Schaden

/// Schlüsselfertig: Art, was, wann, wo, welche Versicherung, Fotos. Nach dem Speichern steht sofort die fertige Meldung da.
struct ClaimFormSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let policies: [StaffResponse.Policy]

    @State private var kind = "sach"
    @State private var what = ""
    @State private var day = Date()
    @State private var timed = false
    @State private var time = Date()
    @State private var site = ""
    @State private var place = ""
    @State private var harmed = ""
    @State private var amount = ""
    @State private var policy = ""
    @State private var insurer = ""
    @State private var number = ""
    @State private var shots: [UIImage] = []
    @State private var pick: [PhotosPickerItem] = []
    @State private var open = "what"
    @State private var busy = false
    @State private var error: String?
    @State private var done: ClaimAnswer?

    private static let clock: DateFormatter = { let f = DateFormatter(); f.dateFormat = "HH:mm"; f.locale = Locale(identifier: "en_US_POSIX"); return f }()
    private var ready: Bool { what.trimmingCharacters(in: .whitespacesAndNewlines).count >= 5 }
    private var whereLine: String { [site, place.trimmingCharacters(in: .whitespaces)].filter { !$0.isEmpty }.joined(separator: ", ") }
    private var insurerLine: String { [insurer.trimmingCharacters(in: .whitespaces), number.trimmingCharacters(in: .whitespaces)].filter { !$0.isEmpty }.joined(separator: ", ") }
    private var whenLine: String { Fmt.dayMonth(day) + (timed ? ", " + Fmt.time(time) : "") }

    var body: some View {
        Group {
            if let d = done {
                ClaimBody(claim: d.claim, report: d.report, shots: shots) { next in done = next }
            } else { form }
        }
    }

    private var form: some View {
        FormSheet(title: T("Schaden melden"), button: T("Speichern und Meldung zeigen"), ready: ready, busy: busy, error: error, go: send) {
            FormCard {
                FormRow(id: "kind", symbol: "i3d-unfall", title: T("Art des Schadens"), value: ClaimSay.kind(kind), open: $open) {
                    WrapRow(spacing: 8) { ForEach(ClaimSay.kinds, id: \.self) { k in PickChip(ClaimSay.kind(k), on: kind == k) { kind = k } } }
                }
                FormRow(id: "what", symbol: "i3d-chat", title: T("Was ist passiert?"), value: what, missing: !ready, open: $open) {
                    TextField(T("Zum Beispiel: Beim Wischen ist die Vase vom Regal gefallen."), text: $what, axis: .vertical).lineLimit(2...8).fieldStyle()
                }
                FormRow(id: "when", symbol: "i3d-kalender", title: T("Wann?"), value: whenLine, open: $open) {
                    VStack(alignment: .leading, spacing: 8) {
                        DatePicker("", selection: $day, in: ...Date(), displayedComponents: .date).datePickerStyle(.graphical).labelsHidden().tint(Palette.switchOn)
                        Toggle(T("Uhrzeit angeben"), isOn: $timed.animation(.soft)).tint(Palette.switchOn).font(Typo.body).foregroundStyle(Palette.ink).frame(minHeight: 44)
                        if timed { DatePicker("", selection: $time, displayedComponents: .hourAndMinute).labelsHidden().environment(\.locale, Locale(identifier: "de_DE")) }
                    }
                }
                FormRow(id: "where", symbol: "i3d-objekte", title: T("Wo?"), value: whereLine, open: $open) {
                    VStack(alignment: .leading, spacing: 10) {
                        if !state.sites.isEmpty {
                            WrapRow(spacing: 8) { ForEach(state.sites) { s in PickChip(s.name, on: site == s.name) { site = site == s.name ? "" : s.name } } }
                        }
                        TextField(T("Genauer Ort, z. B. Eingang"), text: $place).fieldStyle()
                    }
                }
                FormRow(id: "harmed", symbol: "i3d-team", title: T("Wem ist der Schaden entstanden?"), value: harmed, open: $open) {
                    TextField(T("Zum Beispiel der Kunde"), text: $harmed).fieldStyle()
                }
                FormRow(id: "amount", symbol: "i3d-geld", title: T("Geschätzte Höhe"), value: amount.isEmpty ? "" : amount + " €", open: $open) {
                    TextField(T("Betrag in Euro, wenn du ihn kennst"), text: $amount).keyboardType(.decimalPad).fieldStyle()
                }
                FormRow(id: "policy", symbol: "i3d-vertrag", title: T("Welche Versicherung?"), value: insurerLine, open: $open) {
                    VStack(alignment: .leading, spacing: 10) {
                        if !policies.isEmpty {
                            WrapRow(spacing: 8) {
                                ForEach(policies) { p in
                                    PickChip(p.name, on: policy == p.id) { policy = p.id; insurer = p.name; number = p.number ?? "" }
                                }
                            }
                        }
                        TextField(T("Versichert bei"), text: $insurer).autocorrectionDisabled().fieldStyle()
                        TextField(T("Vertragsnummer"), text: $number).textInputAutocapitalization(.characters).autocorrectionDisabled().fieldStyle()
                    }
                }
                FormRow(id: "photos", symbol: "camera", title: T("Fotos"), value: shots.isEmpty ? "" : (shots.count == 1 ? T("1 Foto") : T("%d Fotos", shots.count)), open: $open) {
                    VStack(alignment: .leading, spacing: 10) {
                        if !shots.isEmpty {
                            ScrollView(.horizontal, showsIndicators: false) {
                                HStack(spacing: 8) {
                                    ForEach(Array(shots.enumerated()), id: \.offset) { n, img in
                                        Image(uiImage: img).resizable().scaledToFill().frame(width: 84, height: 84).clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
                                            .overlay(alignment: .topTrailing) {
                                                Button { Haptics.tap(); shots.remove(at: n) } label: {
                                                    Image(systemName: "xmark").font(.mark(11, .bold)).foregroundStyle(Palette.ink).frame(width: 26, height: 26).background(Palette.lift, in: Circle()).padding(9).contentShape(Rectangle()).padding(-5)
                                                }
                                                .buttonStyle(PressStyle()).accessibilityLabel(T("Foto entfernen"))
                                            }
                                    }
                                }
                            }
                        }
                        if shots.count < 6 {
                            PhotosPicker(selection: $pick, maxSelectionCount: max(1, 6 - shots.count), matching: .images) {
                                Text(T("Fotos wählen")).font(Typo.strong).foregroundStyle(Palette.ink).frame(maxWidth: .infinity, minHeight: 44).background(Palette.fill, in: Capsule()).contentShape(Capsule())
                            }
                        }
                        Text(T("Fotos bleiben auf deinem Gerät und gehen beim Teilen der Meldung mit.")).font(Typo.small).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
                    }
                }
            }
            // Kurzer Rechtshinweis an der Stelle, an der es zählt: vor dem Speichern.
            Text(T("Die Angaben müssen stimmen und vollständig sein. Melde den Schaden so schnell wie möglich, die Frist steht in deinem Vertrag."))
                .font(Typo.small).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
        }
        .onChange(of: pick) { _, items in
            guard !items.isEmpty else { return }
            Task { await add(items) }
        }
        .onAppear { if policy.isEmpty, let p = policies.first(where: { $0.kind == "haftpflicht" }) ?? policies.first { policy = p.id; insurer = p.name; number = p.number ?? "" } }
    }

    private func add(_ items: [PhotosPickerItem]) async {
        for item in items {
            guard shots.count < 6 else { break }
            // Ein Bild, das sich nicht lesen lässt, fehlt nicht still.
            guard let data = try? await item.loadTransferable(type: Data.self), let img = UIImage(data: data) else { error = T("Das Foto konnte nicht gelesen werden."); continue }
            shots.append(img)
        }
        pick = []
    }

    private func send() {
        guard ready, !busy else { return }
        busy = true; error = nil
        var b: [String: Any] = ["action": "claim", "kind": kind, "what": what.trimmingCharacters(in: .whitespacesAndNewlines), "day": Fmt.dayKey(day),
                                "site": site, "where": place, "harmed": harmed, "amount": amount, "policyId": policy, "insurer": insurer, "policyNumber": number, "photos": shots.count]
        if timed { b["time"] = Self.clock.string(from: time) }
        let body = b
        Task {
            defer { busy = false }
            do {
                let r: ClaimAnswer = try await state.api.request("POST", "api/staff", body: body)
                Haptics.notify(.success)
                withAnimation(.schifta) { done = r }
            } catch { self.error = state.handle(error); Haptics.notify(.error) }
        }
    }
}

// MARK: - Ein Vorgang

/// Ein gespeicherter Vorgang, aus der Liste geöffnet.
struct ClaimSheet: View {
    @EnvironmentObject private var state: AppState
    let id: String
    @State private var data: ClaimAnswer?
    @State private var failed = false

    var body: some View {
        Group {
            if let d = data { ClaimBody(claim: d.claim, report: d.report, shots: []) { next in data = next } }
            else if failed { EmptyState(title: T("Gerade nicht erreichbar"), text: T("Schließ das Blatt und versuch es gleich noch einmal.")).sheetGround() }
            else { ProgressView().frame(maxWidth: .infinity, minHeight: 240).sheetGround() }
        }
        .task {
            do { let r: ClaimAnswer = try await state.api.get("api/staff", query: ["claim": id]); data = r } catch { failed = true }
        }
    }
}

/// Die fertige Meldung mit Teilen und Kopieren, darunter der Stand und sein Verlauf.
private struct ClaimBody: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let claim: ClaimItem
    let report: String
    /// Fotos von gerade eben: gehen beim Teilen mit, gespeichert werden sie nicht.
    let shots: [UIImage]
    let changed: (ClaimAnswer) -> Void
    @State private var sharing = false
    @State private var copied = false
    @State private var busy = false
    @State private var error: String?
    @State private var number = ""
    @State private var note = ""

    private var closed: Bool { claim.status == "reguliert" || claim.status == "abgelehnt" }
    /// Der Text zuerst, dahinter die Fotos von gerade eben.
    private var shareItems: [Any] {
        var items: [Any] = [report]
        for img in shots { items.append(img) }
        return items
    }

    var body: some View {
        FootScroll {
            VStack(alignment: .leading, spacing: 16) {
                HStack(alignment: .firstTextBaseline, spacing: 10) {
                    Text(ClaimSay.kind(claim.kind)).sheetTitle()
                    Spacer(minLength: 8)
                    ClaimTag(status: claim.status)
                }
                Text(report).font(.pt(15, .medium)).foregroundStyle(Palette.ink).lineSpacing(2).fixedSize(horizontal: false, vertical: true).textMenu(report)
                    .padding(16).frame(maxWidth: .infinity, alignment: .leading).background(Palette.fill, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
                if !shots.isEmpty {
                    Text(shots.count == 1 ? T("1 Foto geht beim Teilen mit.") : T("%d Fotos gehen beim Teilen mit.", shots.count)).font(Typo.small).foregroundStyle(Palette.soft)
                } else if let n = claim.photos, n > 0 {
                    Text(T("Die Fotos liegen auf dem Gerät, mit dem der Schaden aufgenommen wurde. Häng sie beim Weiterleiten selbst an.")).font(Typo.small).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
                }
                if !closed { stateBlock }
                if let h = claim.history, h.count > 1 { history(h) }
                if let error {
                    Text(error).font(.pt(15, .semibold)).foregroundStyle(Palette.danger).padding(14).frame(maxWidth: .infinity, alignment: .leading)
                        .background(Palette.danger.opacity(0.10), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                }
                Text(T("Die App schickt nichts an die Versicherung. Du leitest die Meldung selbst weiter.")).font(Typo.small).foregroundStyle(Palette.faint).fixedSize(horizontal: false, vertical: true)
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, Metrics.gripSpace).padding(.bottom, 12)
        } foot: {
            HStack(spacing: 10) {
                Button { Haptics.tap(); UIPasteboard.general.string = report; withAnimation(.soft) { copied = true } } label: {
                    Text(copied ? T("Kopiert") : T("Kopieren")).font(Typo.strong).foregroundStyle(Palette.ink).frame(maxWidth: .infinity, minHeight: 48).background(Palette.fill, in: Capsule()).contentShape(Capsule())
                }
                Button { Haptics.tap(); sharing = true } label: {
                    Text(T("Meldung teilen")).font(Typo.strong).foregroundStyle(Palette.keyGlyph).frame(maxWidth: .infinity, minHeight: 48).background(Palette.action, in: Capsule()).contentShape(Capsule())
                }
            }
            .buttonStyle(PressStyle())
        }
        .sheetGround()
        .sheet(isPresented: $sharing) { ShareSheet(items: shareItems).presentationDetents([.medium, .large]) }
        .onAppear { number = claim.claimNumber ?? "" }
    }

    /// Der nächste Stand, mit Schadennummer und einer kurzen Notiz.
    private var stateBlock: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(T("Stand")).font(.pt(15, .semibold)).foregroundStyle(Palette.soft)
            WrapRow(spacing: 8) {
                ForEach(ClaimSay.states, id: \.self) { s in
                    PickChip(ClaimSay.state(s), on: claim.status == s) { set(s) }
                }
            }
            .disabled(busy)
            TextField(T("Schadennummer der Versicherung"), text: $number).textInputAutocapitalization(.characters).autocorrectionDisabled().fieldStyle()
            TextField(T("Notiz zum Stand, wenn du magst"), text: $note).fieldStyle()
        }
    }

    private func history(_ steps: [ClaimItem.Step]) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(T("Verlauf")).font(.pt(15, .semibold)).foregroundStyle(Palette.soft)
            ForEach(Array(steps.enumerated()), id: \.offset) { _, s in
                HStack(alignment: .top, spacing: 10) {
                    Circle().fill(ClaimSay.tone(s.status)?.ink ?? Palette.faint).frame(width: 8, height: 8).padding(.top, 7)
                    VStack(alignment: .leading, spacing: 1) {
                        Text(ClaimSay.state(s.status)).font(.pt(15, .semibold)).foregroundStyle(Palette.ink)
                        Text([Say.stamp(s.at), s.byName ?? ""].filter { !$0.isEmpty }.joined(separator: ", ")).font(.pt(14, .medium)).foregroundStyle(Palette.soft)
                        if let n = s.note, !n.isEmpty { Text(n).font(.pt(14, .medium)).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true) }
                    }
                    Spacer(minLength: 0)
                }
            }
        }
    }

    private func set(_ status: String) {
        guard !busy, status != claim.status else { return }
        busy = true; error = nil
        let body: [String: Any] = ["action": "claimState", "id": claim.id, "status": status, "claimNumber": number.trimmingCharacters(in: .whitespaces), "note": note.trimmingCharacters(in: .whitespaces)]
        Task {
            defer { busy = false }
            do {
                let r: ClaimAnswer = try await state.api.request("POST", "api/staff", body: body)
                Haptics.notify(.success); note = ""
                withAnimation(.schifta) { changed(r) }
            } catch { self.error = state.handle(error); Haptics.notify(.error) }
        }
    }
}
