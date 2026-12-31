import SwiftUI

/// Die ersten Schritte als EINE schwebende Glas-Karte unten auf „Heute" (Stefan, 26.12.2026, 11:15, nach dem Vorbild): ein Zeichen,
/// ein Satz, ein Tipp. Welche Schritte kommen, richtet sich nach der Rolle: Die Leitung holt alte Daten herüber, lädt ihr Team ein und
/// verbindet ihre KI; wer putzt, schaltet Erinnerungen ein, erlaubt den Standort und zeigt sein Gesicht. Erledigtes fällt von selbst weg,
/// das X legt einen Schritt für immer beiseite. Während einer Schicht steht nichts im Weg.
struct SetupDock: View {
    @EnvironmentObject private var state: AppState
    @ObservedObject private var bar = BarState.shared
    @ObservedObject private var reminders = Reminders.shared
    @AppStorage("schifta.setup.weg") private var skipped = ""
    @State private var imported: Bool?
    @State private var linked: Bool?
    @Environment(\.accessibilityReduceMotion) private var calm

    private struct Step: Identifiable { let id: String; let symbol: String; let title: String; let text: String; let run: () -> Void }

    private var key: String { (state.me?.email ?? "").lowercased() }
    private var gone: Set<String> { Set(skipped.split(separator: ",").map(String.init)) }

    private var steps: [Step] {
        if ProcessInfo.processInfo.arguments.contains("-bild") || ProcessInfo.processInfo.arguments.contains("-rein") { return [] }
        var out: [Step] = []
        if state.lens == .admin {
            let mine = key
            let team = (state.company?.members?.items ?? []).contains { $0.email.lowercased() != mine }
            if imported == false { out.append(Step(id: "import", symbol: "square.and.arrow.down", title: T("Alte Daten übernehmen"), text: T("Schick Fotos, PDF oder Excel aus deiner alten App. Nello trägt alles ein."), run: { state.noteTarget = .importSites })) }
            if !team, state.company?.company != nil { out.append(Step(id: "team", symbol: "person.badge.plus", title: T("Hol dein Team dazu"), text: T("Eine E-Mail oder ein Link genügt, das Konto entsteht von selbst."), run: { state.noteTarget = .invite })) }
            if linked == false { out.append(Step(id: "ki", symbol: "point.3.connected.trianglepath.dotted", title: T("Verbinde deine KI"), text: T("Claude, ChatGPT oder Gemini planen dann direkt mit deinen echten Daten."), run: { state.noteTarget = .connectors })) }
        } else {
            if state.location.isUndecided, !state.sites.isEmpty { out.append(Step(id: "ort", symbol: "location", title: T("Standort beim Starten"), text: T("So steht der Einsatzort bei deiner Zeit. Nur beim Start und am Ende, nie dazwischen."), run: { Task { await state.location.requestAuthorization() } })) }
            if state.me != nil, (state.me?.avatarUrl ?? "").isEmpty { out.append(Step(id: "bild", symbol: "person.crop.circle", title: T("Zeig dein Gesicht"), text: T("Mit einem Bild erkennt dich dein Team sofort."), run: { state.profileOpen = true })) }
        }
        if !reminders.prefs.on, !reminders.denied { out.append(Step(id: "klingel", symbol: "bell", title: T("Lass dich erinnern"), text: T("Zehn Minuten vor jeder Schicht, mit Ort und Uhrzeit."), run: { Task { await reminders.setOn(true) } })) }
        return out.filter { !gone.contains(key + "|" + $0.id) }
    }

    var body: some View {
        let list = steps
        ZStack {
            if let s = list.first, state.activeShift == nil, !bar.compact, imported != nil || state.lens != .admin {
                card(s, count: list.count).id(s.id)
                    .transition(calm ? .opacity : .asymmetric(insertion: .move(edge: .bottom).combined(with: .opacity), removal: .scale(scale: 0.96).combined(with: .opacity)))
            }
        }
        .animation(.spring(response: 0.5, dampingFraction: 0.84), value: list.first?.id)
        .animation(.spring(response: 0.4, dampingFraction: 0.86), value: bar.compact)
        .task(id: key + "\(state.sites.count)|\(state.noteTarget == nil)") { await look() }
    }

    private func card(_ s: Step, count: Int) -> some View {
        Button { Haptics.tap(); s.run() } label: {
            VStack(alignment: .leading, spacing: 0) {
                Image(systemName: s.symbol).font(.mark(20, .medium)).foregroundStyle(Palette.soft).frame(height: 28).padding(.bottom, 12)
                Text(s.title).font(.pt(21, .heavy)).tracking(-0.4).foregroundStyle(Palette.ink)
                Text(s.text).font(.pt(17, .medium)).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true).multilineTextAlignment(.leading).padding(.top, 1)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(22).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
        .glassCard(34)
        .overlay(alignment: .topTrailing) {
            HStack(spacing: 2) {
                if count > 1 { Text(T("noch %d", count)).font(.pt(14, .medium)).foregroundStyle(Palette.faint).contentTransition(.numericText()) }
                Button { Haptics.tap(); skipped += (skipped.isEmpty ? "" : ",") + key + "|" + s.id } label: {
                    Image(systemName: "xmark").font(.mark(13, .bold)).foregroundStyle(Palette.soft).frame(width: 44, height: 44).contentShape(Rectangle())
                }
                .buttonStyle(PressStyle()).accessibilityLabel(T("Nicht mehr zeigen"))
            }
            .padding(.top, 13).padding(.trailing, 10)
        }
        .padding(.horizontal, 12)
    }

    private func look() async {
        guard state.lens == .admin else { return }
        struct Batches: Decodable { struct B: Decodable { var undoneAt: String? }; var batches: [B]? }
        struct Links: Decodable { struct K: Decodable {}; var tokens: [K]? }
        // Wer schon mehrere Objekte hat, braucht keinen Umzug mehr. Schlägt eine Abfrage fehl, bleibt der Schritt weg statt zu raten.
        if state.sites.count >= 3 { imported = true }
        else if let r: Batches = try? await state.api.get("api/admin/import") { imported = (r.batches ?? []).contains { $0.undoneAt == nil } }
        else { imported = true }
        if let r: Links = try? await state.api.get("api/connectors") { linked = !(r.tokens ?? []).isEmpty }
    }
}
