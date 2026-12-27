import SwiftUI

/// „Standort bei Schichten" als eigenes Fenster (Stefan, 26.12.2026, 23:04: „größer ausbauen, als eigenes Pop-up, mit allen wichtigen Infos und
/// Einstellungen"): oben der Umkreis ums Objekt als Bild, darunter der Stand dieses iPhones, die Pflicht beim Start, wer etwas sieht
/// und wie groß der Umkreis je Objekt ist. `api/location-visibility`, `api/company`.
struct LocationSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.openURL) private var openURL
    @Environment(\.accessibilityReduceMotion) private var still
    @ObservedObject var location: LocationManager
    @Binding var required: Bool
    let saveRequired: (Bool) -> Void

    private struct Who: Decodable { var visibility: String?; var companyDefault: String?; var isAdmin: Bool?; var solo: Bool?; var members: LossyList<Member>? }
    private struct Member: Decodable, Identifiable { var name: String; var email: String; var visibility: String?; var chosen: Bool?; var id: String { email } }
    private struct Saved: Decodable { var ok: Bool? }
    @State private var who: Who?
    @State private var mine = "admin"
    @State private var preset = "admin"
    @State private var radius: [String: Int] = [:]
    @State private var beat = false
    @State private var asking = false
    @State private var error: String?

    private var lead: Bool { state.lens == .admin && state.company?.company != nil }
    private static let steps = [50, 100, 150, 200, 300, 500, 1000]

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 32) {
                VStack(alignment: .leading, spacing: 8) {
                    Text(T("Standort bei Schichten")).font(.pt(30, .heavy)).tracking(-0.8).foregroundStyle(Palette.ink).accessibilityAddTraits(.isHeader)
                    Text(T("Ein Punkt beim Start und einer beim Ende. Dazwischen nur, wenn du den Live-Standort einschaltest. Danach nichts.")).font(.pt(17, .medium)).foregroundStyle(Palette.soft)
                }
                .fixedSize(horizontal: false, vertical: true)
                VStack(spacing: 10) {
                    stage
                    phone
                    if lead { duty }
                }
                if let error { Text(error).font(Typo.small).foregroundStyle(Palette.danger) }
                if who != nil, who?.solo != true { seen }
                if lead, !state.sites.isEmpty { circles }
                facts
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 34).padding(.bottom, 40)
        }
        .sheetGround()
        .task { await load() }
        .sheet(isPresented: $asking) {
            LocationIntroSheet { asking = false; Task { await location.requestAuthorization() } }
        }
    }

    // MARK: Bild

    /// Das Objekt in seinem Umkreis: der Kreis atmet ruhig, solange der Standort erlaubt ist.
    private var stage: some View {
        ZStack {
            ForEach(0..<3, id: \.self) { i in
                Circle().fill(Palette.calm.opacity(location.isAllowed ? 0.10 : 0.04)).frame(width: 118 + CGFloat(i) * 62)
                    .scaleEffect(beat ? 1.05 : 0.97)
                    .animation(still ? nil : .easeInOut(duration: 2.6).repeatForever(autoreverses: true).delay(Double(i) * 0.22), value: beat)
            }
            DotHouse(size: 104, forms: [.tower], calm: true)
        }
        .frame(maxWidth: .infinity).frame(height: 224).clipped()
        .background { RoundedRectangle(cornerRadius: 28, style: .continuous).fill(Palette.surface) }
        .clipShape(RoundedRectangle(cornerRadius: 28, style: .continuous))
        .onAppear { beat = !still }
        .accessibilityHidden(true)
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
                    Text(on ? T("Nur während du die App nutzt.") : state.mustLocate ? T("Zum Starten einer Schicht wird er gebraucht.") : T("Ohne Standort arbeitet die App genauso."))
                        .font(.pt(15, .medium)).foregroundStyle(Palette.soft)
                }
                .multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                Spacer(minLength: 8)
                Text(on ? T("Ändern") : location.isUndecided ? T("Erlauben") : T("Öffnen")).font(.pt(15, .semibold)).foregroundStyle(on ? Palette.ink : Palette.startGlyph).fixedSize()
                    .padding(.horizontal, 16).frame(height: 38).background(on ? Palette.fill : Palette.calm, in: Capsule())
            }
            .padding(.leading, 18).padding(.trailing, 14).padding(.vertical, 16).cardGround(24).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
    }

    private var duty: some View {
        Toggle(isOn: Binding(get: { required }, set: { on in Haptics.select(); withAnimation(.schifta) { required = on }; saveRequired(on) })) {
            VStack(alignment: .leading, spacing: 2) {
                Text(T("Beim Schichtstart verlangen")).font(Typo.strong).foregroundStyle(Palette.ink)
                Text(required ? T("Angestellte starten nur mit erlaubtem Standort.") : T("Alle können auch ohne Standort starten.")).font(.pt(15, .medium)).foregroundStyle(Palette.soft).contentTransition(.opacity)
            }
            .fixedSize(horizontal: false, vertical: true)
        }
        .tint(Palette.switchOn)
        .padding(.horizontal, 18).padding(.vertical, 16).cardGround(24)
    }

    // MARK: Wer sieht es

    private static func name(_ v: String) -> String { v == "team" ? T("Mein Team") : v == "none" ? T("Niemand") : T("Nur die Leitung") }
    private static func text(_ v: String) -> String {
        v == "team" ? T("Alle sehen, an welchem Objekt du gerade bist.") : v == "none" ? T("Nur der Startpunkt bleibt für die Leitung im Protokoll.") : T("Kolleginnen und Kollegen sehen nur, dass du im Einsatz bist.")
    }

    private var seen: some View {
        VStack(alignment: .leading, spacing: 12) {
            SectionTitle(text: T("Wer sieht deinen Ort"))
            VStack(spacing: 0) {
                ForEach(["team", "admin", "none"], id: \.self) { v in
                    Button { pick(v) } label: {
                        HStack(spacing: 12) {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(Self.name(v)).font(Typo.strong).foregroundStyle(Palette.ink)
                                Text(Self.text(v)).font(.pt(15, .medium)).foregroundStyle(Palette.soft)
                            }
                            .multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                            Spacer(minLength: 8)
                            Image(systemName: "checkmark").font(.mark(17, .bold)).foregroundStyle(Palette.calm).opacity(mine == v ? 1 : 0).scaleEffect(mine == v ? 1 : 0.4)
                        }
                        .padding(.horizontal, 18).padding(.vertical, 13).contentShape(Rectangle())
                    }
                    .buttonStyle(.plain).accessibilityAddTraits(mine == v ? .isSelected : [])
                }
            }
            .padding(.vertical, 6).cardGround(24)
            if lead {
                Menu {
                    ForEach(["team", "admin", "none"], id: \.self) { v in
                        Button { choose(v) } label: { if preset == v { Label(Self.name(v), systemImage: "checkmark") } else { Text(Self.name(v)) } }
                    }
                } label: {
                    line(T("Vorgabe fürs Team"), T("Gilt, bis jemand selbst wählt."), Self.name(preset)).padding(.vertical, 14).cardGround(24)
                }
                if let m = who?.members?.items, !m.isEmpty {
                    VStack(spacing: 0) {
                        ForEach(m) { p in
                            HStack(spacing: 12) {
                                Avatar(name: p.name, size: 36, email: p.email)
                                Text(p.name).font(Typo.strong).foregroundStyle(Palette.ink)
                                Spacer(minLength: 8)
                                Text(Self.name(p.visibility ?? "admin")).font(.pt(15, .medium)).foregroundStyle(Palette.soft)
                            }
                            .lineLimit(1).minimumScaleFactor(0.85).padding(.horizontal, 18).padding(.vertical, 9)
                        }
                    }
                    .padding(.vertical, 8).cardGround(24)
                }
            }
        }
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
        VStack(alignment: .leading, spacing: 12) {
            SectionTitle(text: T("Umkreis je Objekt"))
            VStack(spacing: 0) {
                ForEach(state.sites) { s in
                    let now = radius[s.name] ?? Int(s.radiusM ?? 200)
                    Menu {
                        ForEach(Self.steps, id: \.self) { m in
                            Button { widen(s.name, m) } label: { if m == now { Label(T("%d m", m), systemImage: "checkmark") } else { Text(T("%d m", m)) } }
                        }
                    } label: { line(s.name, nil, T("%d m", now)).frame(minHeight: 52) }
                }
            }
            .padding(.vertical, 8).cardGround(24)
            Text(T("Startet jemand weiter weg, bekommst du einen Hinweis. Die Schicht läuft trotzdem.")).font(.pt(15, .medium)).foregroundStyle(Palette.soft).padding(.horizontal, 4).fixedSize(horizontal: false, vertical: true)
        }
    }

    // MARK: Gut zu wissen

    private var facts: some View {
        VStack(alignment: .leading, spacing: 12) {
            SectionTitle(text: T("Gut zu wissen"))
            VStack(alignment: .leading, spacing: 16) {
                fact(T("Nie im Hintergrund"), T("Die App fragt den Ort nur beim Tippen auf Start und Ende ab."))
                fact(T("Im Protokoll nachvollziehbar"), T("Start- und Endpunkt stehen bei der Schicht. Du siehst sie in deinen eigenen Schichten."))
                fact(T("Deine Wahl zählt"), T("Wer deinen Ort sieht, bestimmst nur du. Jede Änderung wird festgehalten."))
            }
            .padding(18).frame(maxWidth: .infinity, alignment: .leading).cardGround(24)
        }
    }
    private func fact(_ a: String, _ b: String) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(a).font(Typo.strong).foregroundStyle(Palette.ink)
            Text(b).font(.pt(15, .medium)).foregroundStyle(Palette.soft)
        }
        .fixedSize(horizontal: false, vertical: true).accessibilityElement(children: .combine)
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
