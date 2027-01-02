import SwiftUI

/// „Standort bei Schichten" (Stefan, 29.12.2026: „viel zu viel, zu unübersichtlich"): kurz. Oben der Stand dieses iPhones und wer
/// den Ort sieht, darunter für die Leitung eine Auswahl, wo eine Schicht starten darf (lib/startgate). Team und Umkreise klappen auf.
/// `api/location-visibility`, `api/company`.
struct LocationSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.openURL) private var openURL
    @ObservedObject var location: LocationManager
    @Binding var required: Bool
    let saveRequired: (Bool) -> Void

    private struct Who: Decodable { var visibility: String?; var companyDefault: String?; var isAdmin: Bool?; var solo: Bool?; var members: LossyList<Member>? }
    private struct Member: Decodable, Identifiable { var name: String; var email: String; var visibility: String?; var chosen: Bool?; var id: String { email } }
    private struct Saved: Decodable { var ok: Bool? }
    @State private var who: Who?
    @State private var mine = "admin"
    @State private var preset = "admin"
    @State private var rule = "km"
    @State private var free = false
    @State private var radius: [String: Int] = [:]
    @State private var showTeam = false
    @State private var showCircles = false
    @State private var asking = false
    @State private var error: String?

    private var lead: Bool { state.lens == .admin && state.company?.company != nil }
    private static let steps = [50, 100, 150, 200, 300, 500, 1000]

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 24) {
                VStack(alignment: .leading, spacing: 6) {
                    Text(T("Standort bei Schichten")).sheetTitle()
                    Text(T("Nur beim Start und Ende. Nie im Hintergrund.")).font(.pt(17, .medium)).foregroundStyle(Palette.soft)
                }
                .fixedSize(horizontal: false, vertical: true)
                VStack(spacing: 10) {
                    phone
                    if who != nil, who?.solo != true { seen }
                }
                if let error { Text(error).font(Typo.small).foregroundStyle(Palette.danger) }
                if lead {
                    VStack(alignment: .leading, spacing: 12) {
                        SectionTitle(text: T("Für die ganze Firma"))
                        VStack(spacing: 10) {
                            startRule
                            if who != nil, who?.solo != true { teamPreset }
                            if !state.sites.isEmpty { circles }
                        }
                    }
                }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 14).padding(.bottom, 32)
            .animation(.schifta, value: showTeam)
            .animation(.schifta, value: showCircles)
        }
        .sheetGround()
        .task {
            let c = state.company?.company
            rule = c?.startRule ?? (c?.locationRequired == false ? "frei" : "km")
            free = c?.startFree == true
            await load()
        }
        .sheet(isPresented: $asking) {
            LocationIntroSheet { asking = false; Task { await location.requestAuthorization() } }
        }
    }

    /// Auswahl mit gleitender Fläche: drei kurze Wörter statt drei Absätze.
    private func segments(_ items: [(id: String, name: String)], _ value: String, _ pick: @escaping (String) -> Void) -> some View {
        HStack(spacing: 0) {
            ForEach(items, id: \.id) { item in
                let on = item.id == value
                Button { pick(item.id) } label: {
                    Text(item.name).font(.pt(15, .semibold)).foregroundStyle(on ? Palette.ink : Palette.soft).lineLimit(1).minimumScaleFactor(0.8)
                        .frame(maxWidth: .infinity, minHeight: 38)
                        .background { if on { Capsule().fill(Palette.lift).shadow(color: .black.opacity(0.1), radius: 2, y: 1) } }
                        .contentShape(Capsule())
                }
                .buttonStyle(.plain).accessibilityAddTraits(on ? .isSelected : [])
            }
        }
        .padding(3).background(Palette.fill, in: Capsule())
    }

    // MARK: Wo eine Schicht starten darf

    private static func ruleText(_ v: String) -> String {
        v == "objekt" ? T("Start nur am Objekt.")
            : v == "frei" ? T("Start überall, weit weg wird markiert.")
            : T("Start bis 1 km ums Objekt.")
    }
    private var startRule: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(T("Start erlaubt")).font(Typo.strong).foregroundStyle(Palette.ink)
            segments([("objekt", T("Am Objekt")), ("km", T("Bis 1 km")), ("frei", T("Überall"))], rule) { v in
                guard v != rule else { return }
                let before = rule
                Haptics.select(); withAnimation(.schifta) { rule = v; required = v != "frei" }
                send("api/company", ["action": "update", "startRule": v]) { rule = before; required = before != "frei" }
                Task { try? await Task.sleep(for: .milliseconds(900)); await state.refreshCompany() }
            }
            Text(Self.ruleText(rule)).font(.pt(15, .medium)).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true).contentTransition(.opacity)
            // Angestellte starten nur, was geplant ist (Stefan, 02.01.2027). Wer es lockerer will, stellt es hier um.
            Text(T("Ohne geplanten Einsatz")).font(Typo.strong).foregroundStyle(Palette.ink).padding(.top, 8)
            segments([("nein", T("Leitung fragen")), ("ja", T("Frei starten"))], free ? "ja" : "nein") { v in
                let on = v == "ja"
                guard on != free else { return }
                Haptics.select(); withAnimation(.schifta) { free = on }
                send("api/company", ["action": "update", "startFree": on]) { free = !on }
                Task { try? await Task.sleep(for: .milliseconds(900)); await state.refreshCompany() }
            }
            Text(free ? T("Dein Team startet auch ohne Einsatz im Plan.") : T("Ohne Einsatz im Plan fragt dein Team kurz bei dir nach.")).font(.pt(15, .medium)).foregroundStyle(Palette.soft)
                .fixedSize(horizontal: false, vertical: true).contentTransition(.opacity)
        }
        .padding(18).frame(maxWidth: .infinity, alignment: .leading).cardGround(24)
    }

    // MARK: Dieses iPhone

    private var phone: some View {
        let on = location.isAllowed
        return Button {
            Haptics.tap()
            if location.isUndecided { asking = true } else if let url = URL(string: UIApplication.openSettingsURLString) { openURL(url) }
        } label: {
            HStack(spacing: 12) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(on ? T("Auf diesem iPhone erlaubt") : location.isUndecided ? T("Noch nicht gefragt") : T("Auf diesem iPhone aus")).font(Typo.strong).foregroundStyle(Palette.ink)
                    Text(on ? T("Nur bei offener App.") : state.mustLocate ? T("Zum Starten nötig.") : T("Geht auch ohne."))
                        .font(.pt(15, .medium)).foregroundStyle(Palette.soft)
                }
                .multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                Spacer(minLength: 8)
                Text(on ? T("Ändern") : location.isUndecided ? T("Erlauben") : T("Öffnen")).font(.pt(15, .semibold)).foregroundStyle(on ? Palette.ink : Palette.keyGlyph).fixedSize()
                    .padding(.horizontal, 16).frame(height: 38).background(on ? Palette.fill : Palette.action, in: Capsule())
            }
            .padding(.leading, 18).padding(.trailing, 14).padding(.vertical, 16).cardGround(24).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
    }

    // MARK: Wer sieht es

    private static func name(_ v: String) -> String { v == "team" ? T("Team") : v == "none" ? T("Niemand") : T("Leitung") }
    private static func text(_ v: String) -> String {
        v == "team" ? T("Alle sehen dein Objekt.") : v == "none" ? T("Nur der Startpunkt im Protokoll.") : T("Das Team sieht nur: im Einsatz.")
    }

    private var seen: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(T("Wer sieht dich")).font(Typo.strong).foregroundStyle(Palette.ink)
            segments(["team", "admin", "none"].map { ($0, Self.name($0)) }, mine) { pick($0) }
            Text(Self.text(mine)).font(.pt(15, .medium)).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true).contentTransition(.opacity)
        }
        .padding(18).frame(maxWidth: .infinity, alignment: .leading).cardGround(24)
    }

    /// Vorgabe fürs Team in einer Zeile. Was jede Person gewählt hat, klappt darunter auf.
    private var teamPreset: some View {
        VStack(spacing: 0) {
            Menu {
                ForEach(["team", "admin", "none"], id: \.self) { v in
                    Button { choose(v) } label: { if preset == v { Label(Self.name(v), systemImage: "checkmark") } else { Text(Self.name(v)) } }
                }
            } label: {
                line(T("Vorgabe fürs Team"), T("Bis jemand selbst wählt."), Self.name(preset)).padding(.vertical, 14)
            }
            if let m = who?.members?.items, !m.isEmpty {
                fold(T("Was das Team gewählt hat"), "\(m.count)", $showTeam)
                if showTeam {
                    VStack(spacing: 0) {
                        ForEach(m) { p in
                            HStack(spacing: 12) {
                                Avatar(name: p.name, size: 32, email: p.email)
                                Text(p.name).font(.pt(16, .medium)).foregroundStyle(Palette.ink)
                                Spacer(minLength: 8)
                                Text(Self.name(p.visibility ?? "admin")).font(.pt(15, .medium)).foregroundStyle(Palette.soft)
                            }
                            .lineLimit(1).minimumScaleFactor(0.85).padding(.horizontal, 18).padding(.vertical, 8)
                        }
                    }
                    .padding(.bottom, 8).transition(.opacity)
                }
            }
        }
        .cardGround(24)
    }

    /// Zeile, die einen Abschnitt auf- und zuklappt.
    private func fold(_ title: String, _ value: String, _ open: Binding<Bool>) -> some View {
        Button { Haptics.select(); open.wrappedValue.toggle() } label: {
            HStack(spacing: 10) {
                Text(title).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1)
                Spacer(minLength: 8)
                Text(value).font(.pt(16, .medium)).monospacedDigit().foregroundStyle(Palette.soft)
                Image(systemName: "chevron.down").font(.mark(12, .semibold)).foregroundStyle(Palette.faint).rotationEffect(.degrees(open.wrappedValue ? 180 : 0))
            }
            .padding(.horizontal, 18).frame(minHeight: 52).contentShape(Rectangle())
        }
        .buttonStyle(.plain).accessibilityAddTraits(open.wrappedValue ? .isSelected : [])
    }

    private func line(_ title: String, _ text: String?, _ value: String) -> some View {
        HStack(spacing: 10) {
            VStack(alignment: .leading, spacing: 2) {
                Text(title).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1)
                if let text { Text(text).font(.pt(15, .medium)).foregroundStyle(Palette.soft).multilineTextAlignment(.leading) }
            }
            Spacer(minLength: 8)
            Text(value).font(.pt(16, .medium)).monospacedDigit().foregroundStyle(Palette.soft).lineLimit(1).fixedSize()
            Image(systemName: "chevron.up.chevron.down").font(.mark(12, .semibold)).foregroundStyle(Palette.faint)
        }
        .padding(.horizontal, 18).contentShape(Rectangle())
    }

    // MARK: Umkreis

    private var circles: some View {
        VStack(spacing: 0) {
            fold(T("Umkreis je Objekt"), "\(state.sites.count)", $showCircles)
            if showCircles {
                VStack(alignment: .leading, spacing: 0) {
                    ForEach(state.sites) { s in
                        let now = radius[s.name] ?? Int(s.radiusM ?? 200)
                        Menu {
                            ForEach(Self.steps, id: \.self) { m in
                                Button { widen(s.name, m) } label: { if m == now { Label(T("%d m", m), systemImage: "checkmark") } else { Text(T("%d m", m)) } }
                            }
                        } label: { line(s.name, nil, T("%d m", now)).frame(minHeight: 48) }
                    }
                    Text(T("Innerhalb zählt als am Objekt.")).font(.pt(15, .medium)).foregroundStyle(Palette.soft)
                        .fixedSize(horizontal: false, vertical: true).padding(.horizontal, 18).padding(.top, 6).padding(.bottom, 16)
                }
                .transition(.opacity)
            }
        }
        .cardGround(24)
    }

    // MARK: Laden und Sichern

    private func load() async {
        guard let r: Who = try? await state.api.get("api/location-visibility", cacheKey: "standort-sicht") else { return }
        withAnimation(.schifta) { who = r; mine = r.visibility ?? "admin"; preset = r.companyDefault ?? "admin" }
    }
    private func send(_ path: String, _ body: [String: Any], undo: @escaping () -> Void) {
        error = nil
        Task {
            do { _ = try await state.api.raw("POST", path, body: body) } catch { withAnimation(.schifta) { undo() }; self.error = state.handle(error); Haptics.notify(.error) }
        }
    }
    private func pick(_ v: String) {
        guard v != mine else { return }
        let before = mine
        Haptics.select(); withAnimation(.schifta) { mine = v }
        send("api/location-visibility", ["visibility": v]) { mine = before }
    }
    private func choose(_ v: String) {
        let before = preset
        Haptics.select(); withAnimation(.schifta) { preset = v }
        send("api/location-visibility", ["companyDefault": v]) { preset = before }
    }
    private func widen(_ site: String, _ m: Int) {
        let before = radius[site]
        Haptics.select(); withAnimation(.schifta) { radius[site] = m }
        send("api/company", ["action": "site.radius", "site": site, "radiusM": m]) { radius[site] = before }
    }
}
