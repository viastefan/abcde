import Combine
import SwiftUI

// „Heute" selbst zusammenstellen (E3, Stefan, 28.12.2026, 17:37: „alles anpinnbar und verschiebbar bei Heute, eigenes UI bauen können"):
// jeder Abschnitt lässt sich oben anpinnen, verschieben und ausblenden. Gemerkt je Konto und je Sicht (Leitung, Kraft), am Handy sofort und
// auf dem Server (`PATCH api/profile { home }`), damit es auf dem nächsten Gerät genauso aussieht. Meldungen, Ausfälle und wartende
// Einträge gehören nicht dazu: die stehen immer oben.

// MARK: - Abschnitte

/// Die Abschnitte von „Heute". Die Kürzel liegen auf dem Server: nie umbenennen.
enum HomePart: String, CaseIterable, Identifiable {
    case schicht, ki, aufgaben, schnell, team, objekte, vorort, firma, geplant, punkte
    /// Ausfälle und Fälliges der Leitung. Nicht verschiebbar: steht immer gleich unter dem ersten Abschnitt.
    case hinweise
    var id: String { rawValue }

    /// Übliche Reihenfolge (Stefan, 15.12.2026: Heute, Aufgaben, Schnellzugriff, Team).
    static func usual(lead: Bool) -> [HomePart] {
        lead ? [.schicht, .ki, .aufgaben, .schnell, .team, .objekte, .geplant] : [.schicht, .ki, .aufgaben, .schnell, .objekte, .vorort, .firma, .punkte]
    }

    /// Die Kraft braucht ihre Schicht immer, die Leitung arbeitet oft nicht selbst mit.
    func canHide(lead: Bool) -> Bool { self != .schicht || lead }

    @MainActor var title: String {
        switch self {
        case .schicht: return T("Meine Schicht")
        case .ki: return T("Von deiner KI")
        case .aufgaben: return T("Aufgaben")
        case .schnell: return T("Schnellzugriff")
        case .team: return T("Team heute")
        case .objekte: return T("Objekte")
        case .vorort: return T("Vor Ort")
        case .firma: return T("Arbeitgeber")
        case .geplant: return T("Heute geplant")
        case .punkte: return T("Punkte")
        case .hinweise: return T("Wieder dran")
        }
    }

    /// Name aus den Zeichen der App, ohne „i3d-".
    var icon: String {
        switch self {
        case .schicht: return "uhr"
        case .ki: return "chat"
        case .aufgaben: return "aufgaben"
        case .schnell: return "home"
        case .team: return "team"
        case .objekte: return "objekte"
        case .vorort: return "schluessel"
        case .firma: return "rolle-betrieb"
        case .geplant: return "kalender"
        case .punkte: return "pokal"
        case .hinweise: return "glocke"
        }
    }
}

// MARK: - Was gemerkt wird

/// Eine Ordnung. Liest nachsichtig: ein kaputter Eintrag darf nie die Anmeldung stören, er steckt in der Antwort von `api/auth/me`.
struct HomeLayout: Codable, Equatable {
    var order: [String] = []
    var pinned: [String] = []
    var hidden: [String] = []
    /// Wann geändert. Immer dieselbe Schreibweise, darum lassen sich zwei Zeiten als Text vergleichen.
    var at: String = ""

    private enum CodingKeys: String, CodingKey { case order, pinned, hidden, at }
    init() {}
    init(from decoder: Decoder) throws {
        guard let c = try? decoder.container(keyedBy: CodingKeys.self) else { return }
        order = (try? c.decode([String].self, forKey: .order)) ?? []
        pinned = (try? c.decode([String].self, forKey: .pinned)) ?? []
        hidden = (try? c.decode([String].self, forKey: .hidden)) ?? []
        at = (try? c.decode(String.self, forKey: .at)) ?? ""
    }
}

struct HomeLayouts: Codable, Equatable {
    var leitung: HomeLayout?
    var kraft: HomeLayout?

    private enum CodingKeys: String, CodingKey { case leitung, kraft }
    init(from decoder: Decoder) throws {
        guard let c = try? decoder.container(keyedBy: CodingKeys.self) else { return }
        leitung = try? c.decode(HomeLayout.self, forKey: .leitung)
        kraft = try? c.decode(HomeLayout.self, forKey: .kraft)
    }
}

// MARK: - Stand

@MainActor
final class HomeBoard: ObservableObject {
    static let shared = HomeBoard()

    @Published private(set) var layout = HomeLayout()
    /// Das Blatt „Heute anpassen" ist offen.
    @Published var editing = false
    private(set) var lead = true
    private var mail = ""
    private let api = APIClient.shared
    private var watch: AnyCancellable?

    init() {
        // Schaltet die Leitung Punkte ein oder aus, ordnet sich „Heute" mit (RewardsGate).
        watch = RewardsGate.shared.objectWillChange.sink { [weak self] _ in
            Task { @MainActor [weak self] in self?.objectWillChange.send() }
        }
    }

    // Abgeleitet: alle Abschnitte in der eigenen Folge, davon angepinnt, normal und ausgeblendet.

    /// „Punkte" gehört nur dazu, wenn die Leitung sie eingeschaltet hat: sonst steht das Wort auch nicht im Blatt „Heute anpassen".
    private var usual: [HomePart] { HomePart.usual(lead: lead).filter { $0 != .punkte || RewardsGate.shared.on == true } }

    /// Eigene Reihenfolge; was darin fehlt (neuer Abschnitt nach einem Update), steht hinter seinem üblichen Vorgänger.
    private var full: [HomePart] {
        var out: [HomePart] = []
        for raw in layout.order { if let p = HomePart(rawValue: raw), usual.contains(p), !out.contains(p) { out.append(p) } }
        for (i, p) in usual.enumerated() where !out.contains(p) {
            if let at = usual[..<i].last(where: { out.contains($0) }).flatMap({ out.firstIndex(of: $0) }) { out.insert(p, at: at + 1) }
            else { out.insert(p, at: 0) }
        }
        return out
    }
    var hidden: [HomePart] { full.filter { layout.hidden.contains($0.rawValue) && $0.canHide(lead: lead) } }
    var pinned: [HomePart] {
        let away = hidden
        var out: [HomePart] = []
        for raw in layout.pinned { if let p = HomePart(rawValue: raw), usual.contains(p), !away.contains(p), !out.contains(p) { out.append(p) } }
        return out
    }
    var rest: [HomePart] {
        let away = hidden, top = pinned
        return full.filter { !away.contains($0) && !top.contains($0) }
    }
    var isUsual: Bool { pinned.isEmpty && hidden.isEmpty && full == usual }

    /// Was auf „Heute" steht. `must`: läuft eine Schicht oder fehlt noch das erste Objekt, steht die Schicht da, auch wenn sie ausgeblendet ist.
    func shown(must: Bool) -> [HomePart] {
        var list = pinned + rest
        if must, !list.contains(.schicht) { list.insert(.schicht, at: 0) }
        if lead { list.insert(.hinweise, at: min(1, list.count)) }
        return list
    }

    // Ändern

    func pin(_ p: HomePart) {
        if pinned.contains(p) { change { $0.pinned = self.pinned.filter { $0 != p }.map(\.rawValue) } }
        else { change { $0.pinned = (self.pinned + [p]).map(\.rawValue); $0.hidden.removeAll { $0 == p.rawValue } } }
    }
    func hide(_ p: HomePart) {
        guard p.canHide(lead: lead) else { return }
        change { $0.hidden = (self.hidden + [p]).map(\.rawValue); $0.pinned.removeAll { $0 == p.rawValue } }
    }
    func show(_ p: HomePart) { change { $0.hidden = self.hidden.filter { $0 != p }.map(\.rawValue) } }
    func movePinned(_ from: IndexSet, _ to: Int) {
        var list = pinned
        list.move(fromOffsets: from, toOffset: to)
        change { $0.pinned = list.map(\.rawValue) }
    }
    /// Angepinntes und Ausgeblendetes behält seinen Platz in der Reihe, damit es beim Lösen dorthin zurückkehrt.
    func moveRest(_ from: IndexSet, _ to: Int) {
        let before = rest
        var list = before
        list.move(fromOffsets: from, toOffset: to)
        var next = list.makeIterator()
        let all = full.map { p -> HomePart in before.contains(p) ? (next.next() ?? p) : p }
        change { $0.order = all.map(\.rawValue) }
    }
    func reset() { change { $0 = HomeLayout() } }

    private func change(_ edit: (inout HomeLayout) -> Void) {
        var next = layout
        edit(&next)
        // Zwei Tipps in derselben Millisekunde gibt es nicht: die Zeit ist zugleich die Fassung.
        next.at = ISODate.string(Date())
        withAnimation(.schifta) { layout = next }
        write(next, unsent: true)
    }

    // Merken

    private var view: String { lead ? "leitung" : "kraft" }
    private var slot: String { "heute-ordnung." + mail + "." + view }
    private func read() -> HomeLayout? {
        guard let d = UserDefaults.standard.data(forKey: slot) else { return nil }
        return try? JSONDecoder().decode(HomeLayout.self, from: d)
    }
    private func write(_ l: HomeLayout, unsent: Bool) {
        guard !mail.isEmpty else { return }
        if let d = try? JSONEncoder().encode(l) { UserDefaults.standard.set(d, forKey: slot) }
        UserDefaults.standard.set(unsent, forKey: slot + ".offen")
    }

    /// Beim Öffnen, beim Wechsel von Konto oder Sicht: die jüngere Fassung gilt, die vom Handy oder die vom Server.
    func use(_ state: AppState) {
        mail = (state.me?.email ?? "").lowercased()
        lead = state.lens == .admin
        // Einmal je Konto und Firma nachsehen, ob die Leitung Punkte eingeschaltet hat; davor gilt der gemerkte Stand.
        Task { await RewardsGate.shared.load(state) }
        let here = read(), there = lead ? state.me?.home?.leitung : state.me?.home?.kraft
        var next = here ?? HomeLayout()
        if let there, there.at > next.at { next = there; write(there, unsent: false) }
        if next != layout { layout = next }
        // Ohne Netz geändert oder nicht angekommen: jetzt nachreichen.
        if UserDefaults.standard.bool(forKey: slot + ".offen") { send() }
    }

    /// Auf den Server legen, einmal beim Schließen des Blatts statt bei jedem Tipp. Klappt es nicht, gilt die Ordnung auf diesem Handy
    /// trotzdem, und beim nächsten Öffnen wird sie nachgereicht.
    func send() {
        let key = slot, sent = layout, name = view
        guard !mail.isEmpty, UserDefaults.standard.bool(forKey: key + ".offen") else { return }
        let body: [String: Any] = ["order": sent.order, "pinned": sent.pinned, "hidden": sent.hidden, "at": sent.at]
        struct Answer: Decodable { struct Me: Decodable { var home: HomeLayouts? }; var me: Me? }
        Task {
            guard let r: Answer = try? await api.request("PATCH", "api/profile", body: ["home": [name: body]]) else { return }
            // Ein älterer Server übergeht das Feld still. Erst wenn er es zurückgibt, gilt es als angekommen.
            guard (name == "leitung" ? r.me?.home?.leitung : r.me?.home?.kraft) != nil else { return }
            if key == slot, layout == sent { UserDefaults.standard.set(false, forKey: key + ".offen") }
        }
    }
}

// MARK: - Bausteine

/// Stapel, in dem ein Abschnitt ohne Inhalt auch keinen Abstand hat. Vorher trug jeder Abschnitt seinen Abstand selbst, das ging nur in
/// einer festen Reihenfolge, und an manchen Stellen blieb eine Lücke (M31) oder zwei Karten klebten aneinander.
struct GapStack: Layout {
    struct Before: LayoutValueKey { static let defaultValue: CGFloat = Metrics.sectionGap }
    struct After: LayoutValueKey { static let defaultValue: CGFloat = .infinity }

    private func run(_ subviews: Subviews, _ width: CGFloat, _ place: (LayoutSubview, CGFloat) -> Void) -> CGFloat {
        var y: CGFloat = 0
        var after: CGFloat?
        for s in subviews {
            let h = s.sizeThatFits(ProposedViewSize(width: width, height: nil)).height
            if h > 0.5 {
                if let after { y += min(after, s[Before.self]) }
                after = s[After.self]
            }
            place(s, y)
            y += h
        }
        return y
    }

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let given = proposal.width ?? .infinity
        let width = given.isFinite ? given : (subviews.map { $0.sizeThatFits(.unspecified).width }.max() ?? 0)
        return CGSize(width: width, height: run(subviews, width) { _, _ in })
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        _ = run(subviews, bounds.width) { s, y in
            s.place(at: CGPoint(x: bounds.minX, y: bounds.minY + y), anchor: .topLeading, proposal: ProposedViewSize(width: bounds.width, height: nil))
        }
    }
}

extension View {
    /// Abstand zum Abschnitt darüber, wenn es nicht der übliche ist.
    func gapBefore(_ v: CGFloat) -> some View { layoutValue(key: GapStack.Before.self, value: v) }
    /// Höchstens so viel Abstand zum Abschnitt darunter.
    func gapAfter(_ v: CGFloat) -> some View { layoutValue(key: GapStack.After.self, value: v) }
    /// Überschrift eines Abschnitts auf „Heute": Halten öffnet das Menü des Systems.
    func homeHead(_ part: HomePart) -> some View { modifier(HomeHead(part: part)) }
}

private struct HomeHead: ViewModifier {
    @ObservedObject private var board = HomeBoard.shared
    let part: HomePart
    func body(content: Content) -> some View {
        content.contextMenu {
            Button { Haptics.select(); board.pin(part); board.send() } label: {
                if board.pinned.contains(part) { Label(T("Lösen"), systemImage: "pin.slash") } else { Label(T("Oben anpinnen"), systemImage: "pin") }
            }
            if part.canHide(lead: board.lead) {
                Button {
                    Haptics.select(); board.hide(part); board.send()
                    AppState.current?.notice = T("Ausgeblendet. Unten auf „Heute“ holst du es zurück.")
                } label: { Label(T("Ausblenden"), systemImage: "eye.slash") }
            }
            Button { board.editing = true } label: { Label(T("Heute anpassen"), systemImage: "slider.horizontal.3") }
        }
    }
}

/// Ganz unten auf „Heute": der Weg in das Blatt.
struct HomeEditKey: View {
    var body: some View {
        Button { Haptics.tap(); HomeBoard.shared.editing = true } label: {
            HStack(spacing: 8) {
                Image(systemName: "slider.horizontal.3").font(.mark(15, .semibold))
                Text(T("Heute anpassen")).font(.pt(15, .semibold)).lineLimit(1)
            }
            .foregroundStyle(Palette.soft).padding(.horizontal, 18).frame(minHeight: 44).background(Palette.fill, in: Capsule()).contentShape(Capsule())
        }
        .buttonStyle(PressStyle())
        .frame(maxWidth: .infinity)
    }
}

// MARK: - Das Blatt

/// „Heute anpassen": oben Angepinntes, darunter die Reihenfolge, unten Ausgeblendetes. Gezogen wird am Griff des Systems, jeder Tipp
/// gilt sofort, „Heute" dahinter ordnet sich mit.
struct HomeEditSheet: View {
    @Environment(\.dismiss) private var dismiss
    @ObservedObject private var board = HomeBoard.shared

    private var height: CGFloat {
        let groups = [board.pinned, board.rest, board.hidden].filter { !$0.isEmpty }
        let rows = groups.reduce(0) { $0 + $1.count }
        return min(780, 190 + CGFloat(rows) * 54 + CGFloat(groups.count) * 46 + (board.isUsual ? 0 : 58))
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(T("Heute anpassen")).sheetTitle().padding(.horizontal, Metrics.pagePadding).padding(.top, 10)
            List {
                let top = board.pinned, rest = board.rest, away = board.hidden
                if !top.isEmpty {
                    Section {
                        ForEach(top) { row($0, pinned: true) }.onMove { board.movePinned($0, $1); Haptics.select() }
                    } header: { head(T("Oben angepinnt")) }
                }
                if !rest.isEmpty {
                    Section {
                        ForEach(rest) { row($0, pinned: false) }.onMove { board.moveRest($0, $1); Haptics.select() }
                    } header: { head(T("Reihenfolge")) }
                }
                if !away.isEmpty {
                    Section {
                        ForEach(away) { hiddenRow($0) }
                    } header: { head(T("Ausgeblendet")) }
                }
            }
            .listStyle(.insetGrouped)
            .listSectionSpacing(6)
            .scrollContentBackground(.hidden)
            .contentMargins(.horizontal, Metrics.pagePadding, for: .scrollContent)
            .contentMargins(.top, 4, for: .scrollContent)
            .environment(\.defaultMinListRowHeight, 54)
            .environment(\.editMode, .constant(.active))
            .scrollBounceBehavior(.basedOnSize)
            .safeAreaInset(edge: .bottom, spacing: 0) {
                VStack(spacing: 10) {
                    PrimaryButton(title: T("Fertig"), solid: true) { dismiss() }
                    if !board.isUsual { QuietButton(title: T("Zurücksetzen")) { Haptics.tap(); board.reset() } }
                }
                .padding(.horizontal, Metrics.pagePadding).padding(.top, 16).padding(.bottom, 4)
                .background {
                    LinearGradient(stops: [.init(color: Palette.paper.opacity(0), location: 0), .init(color: Palette.paper.opacity(0.94), location: 0.24)], startPoint: .top, endPoint: .bottom)
                        .ignoresSafeArea(edges: .bottom).allowsHitTesting(false)
                }
            }
        }
        .sheetGround()
        .presentationDetents([.height(height)])
        .onDisappear { board.send() }
    }

    private func head(_ text: String) -> some View {
        Text(text).sectionHead().textCase(nil).listRowInsets(EdgeInsets(top: 14, leading: 0, bottom: 8, trailing: 0))
    }

    private func row(_ p: HomePart, pinned: Bool) -> some View {
        HStack(spacing: 10) {
            name(p)
            key(pinned ? "pin.fill" : "pin", pinned ? T("%@ lösen", p.title) : T("%@ oben anpinnen", p.title)) { board.pin(p) }
            if p.canHide(lead: board.lead) { key("eye", T("%@ ausblenden", p.title)) { board.hide(p) } }
        }
        .modifier(HomeRowFace())
    }

    private func hiddenRow(_ p: HomePart) -> some View {
        HStack(spacing: 10) {
            name(p).opacity(0.55)
            key("eye.slash", T("%@ einblenden", p.title)) { board.show(p) }
        }
        .modifier(HomeRowFace())
    }

    private func name(_ p: HomePart) -> some View {
        HStack(spacing: 12) {
            GlowIcon(name: p.icon, size: 26)
            Text(p.title).font(.pt(17, .semibold)).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.8)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func key(_ symbol: String, _ label: String, _ go: @escaping () -> Void) -> some View {
        Button { Haptics.select(); go() } label: {
            Image(systemName: symbol).font(.mark(17, .medium)).foregroundStyle(Palette.soft).frame(width: 40, height: 44).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle()).accessibilityLabel(label)
    }
}

/// Eine Zeile im Blatt: grau auf Weiß, ohne Trennstrich, links und rechts gleich viel Luft.
private struct HomeRowFace: ViewModifier {
    func body(content: Content) -> some View {
        content
            .listRowInsets(EdgeInsets(top: 0, leading: 14, bottom: 0, trailing: 6))
            .listRowSeparator(.hidden)
            .listRowBackground(Palette.surface)
    }
}
