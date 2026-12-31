import CoreLocation
import SceneKit
import SwiftUI

// Rundgang nativ (Stefan, 15.12.2026): Objekt wird am Standort erkannt, das Haus steht in 3D da,
// jeder Punkt ist eine Nadel daran. Foto, kurzer Satz, weiter. `GET/POST/PATCH /api/walkthroughs`.

struct WalkItem: Decodable, Identifiable, Equatable {
    struct Entry: Decodable, Identifiable, Equatable { var id: String; var note: String; var category: String; var photoUrl: String?; var at: String?; var room: String?; var prio: Int? }
    struct Report: Decodable, Equatable { struct Counts: Decodable, Equatable { var ok: Int?; var mangel: Int?; var dringend: Int? }; var summary: String?; var counts: Counts?; var sentTo: String? }
    struct Signed: Decodable, Equatable { var name: String?; var imageUrl: String?; var signedAt: String? }
    var id: String
    var title: String
    var status: String?
    var startedAt: String?
    var endedAt: String?
    var entries: [Entry]
    var report: Report?
    /// Unterschrift der Arbeitskraft und des Kunden, beide nach dem Beenden.
    var signature: Signed?
    var clientSignature: Signed?
    /// Nur in der Team-Liste der Leitung: wer gegangen ist.
    var byName: String?
    var byEmail: String?
    var isLive: Bool { status != "done" }
}

enum WalkGrade: String, CaseIterable, Identifiable {
    case ok, mangel, dringend
    var id: String { rawValue }
    var title: String { self == .ok ? T("In Ordnung") : self == .mangel ? T("Zu verbessern") : T("Dringend") }
    /// Kurz für die drei Tasten nebeneinander: die langen Wörter liefen über den Rand (Stefan, 26.12.2026, 07:03).
    var short: String { self == .ok ? T("Gut") : self == .mangel ? T("Verbessern") : T("Dringend") }
    var hex: UInt32 { self == .ok ? 0x1F7AF0 : self == .mangel ? 0xE0981F : 0xD4462B }
    var symbol: String { self == .ok ? "checkmark" : self == .mangel ? "wrench.adjustable.fill" : "exclamationmark" }
}

struct WalkNativeView: View {
    @EnvironmentObject private var state: AppState
    @State private var walks: [WalkItem] = []
    /// Beendete Rundgänge des Teams, nur bei der Leitung.
    @State private var team: [WalkItem] = []
    @State private var loaded = false
    @State private var failed = false
    @State private var site = ""
    @State private var found = false
    @State private var busy = false
    @State private var live: WalkItem?
    @State private var report: WalkItem?
    @State private var askStop = false
    @State private var askEnd = false
    /// Räume des gewählten Objekts nach Priorität: sie geben den Weg vor (Stefan, 26.12.2026, 11:57).
    @StateObject private var plan = RoomsModel()

    private struct R: Decodable { var walks: LossyList<WalkItem>? }
    private struct One: Decodable { var walk: WalkItem }

    private var running: WalkItem? { walks.first { $0.isLive } }
    private var past: [WalkItem] { walks.filter { !$0.isLive } }
    /// Objekt, das das Haus zeigt. Beim Tippen eines eigenen Namens bleibt es stehen, statt sich je Buchstabe neu zu bauen.
    private var shownSite: String { running?.title ?? (state.sites.isEmpty ? "" : site) }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 22) {
                start
                // Ohne Netz und ohne gemerkten Stand: das sagen, statt so zu tun, als gäbe es keine Rundgänge.
                if failed, past.isEmpty {
                    VStack(spacing: 12) {
                        Text(T("Keine Verbindung. Bitte prüfe dein Netz.")).font(.pt(15, .semibold)).foregroundStyle(Palette.danger)
                            .frame(maxWidth: .infinity, alignment: .leading).padding(14)
                            .background(Palette.danger.opacity(0.1), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                        QuietButton(title: T("Noch einmal")) { Task { await load() } }
                    }
                }
                else if past.isEmpty, team.isEmpty, loaded {
                    Text(T("Beendete Rundgänge stehen danach hier als Bericht. Dann kannst du auch einen neuen starten."))
                        .font(.pt(15, .medium)).foregroundStyle(Palette.soft).multilineTextAlignment(.center).frame(maxWidth: .infinity).padding(.horizontal, 12)
                }
                if !past.isEmpty {
                    SectionTitle(text: T("Frühere Rundgänge"))
                    VStack(spacing: 10) {
                        ForEach(past.prefix(20)) { w in
                            Button { Haptics.tap(); report = w } label: { row(w) }.buttonStyle(PressStyle())
                        }
                    }
                }
                // Was das Team gefunden hat: bis zum 31.12.2026 kam davon bei der Leitung nur eine kurze Meldung an.
                if !team.isEmpty {
                    SectionTitle(text: T("Rundgänge im Team"))
                    VStack(spacing: 10) {
                        ForEach(team.prefix(20)) { w in
                            Button { Haptics.tap(); report = w } label: { row(w) }.buttonStyle(PressStyle())
                        }
                    }
                }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 8).padding(.bottom, 32)
        }
        .pageBackground()
        .pageTitle(T("Rundgang"))
        .refreshable { await load() }
        .task { await load(); openWanted(); await locate() }
        .onChange(of: state.walkWanted) { _, _ in openWanted() }
        .fullScreenCover(item: $live, onDismiss: { Task { await load() } }) { w in
            WalkLiveView(walk: w) { done in
                live = nil
                // Erst schließt der Rundgang, dann öffnet der Bericht.
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.55) { report = done }
            }
        }
        .sheet(item: $report, onDismiss: { Task { await load() } }) { w in
            WalkReportSheet(walk: w).presentationDetents(Metrics.tall).schiftaSheet()
        }
        .confirmationDialog(T("Rundgang beenden?"), isPresented: $askEnd, titleVisibility: .visible) {
            if let r = running { Button(T("Beenden und Bericht ansehen")) { end(r) } }
            Button(T("Weitergehen"), role: .cancel) {}
        }
    }

    private var start: some View {
        VStack(spacing: 18) {
            HouseScene(name: shownSite, color: UIColor(SiteIconStore.shared.color(for: shownSite)), grades: (running?.entries ?? []).compactMap { WalkGrade(rawValue: $0.category) })
                .frame(height: 250).accessibilityHidden(true)
            if let r = running {
                Text(r.title).font(.pt(28, .heavy)).tracking(-0.7).foregroundStyle(Palette.ink).multilineTextAlignment(.center)
                    .lineLimit(1).minimumScaleFactor(0.7)
                // Was gerade ist und wo es liegt (Stefan, 26.12.2026, 08:08): sonst weiß niemand, ob etwas verloren geht.
                VStack(spacing: 2) {
                    Text(T("Begonnen: %@", Fmt.stamp(iso: r.startedAt)) + ", " + (r.entries.count == 1 ? T("1 Punkt") : T("%d Punkte", r.entries.count)))
                        .font(.pt(15, .semibold)).foregroundStyle(Palette.ink)
                    Text(T("Jeder Punkt wird sofort gespeichert.")).font(.pt(14, .medium)).foregroundStyle(Palette.soft)
                }
                .multilineTextAlignment(.center)
                PrimaryButton(title: T("Weitergehen"), isLoading: busy) { live = r }
                HStack(spacing: 8) {
                    side(T("Abbrechen"), danger: true) { askStop = true }
                    // Ohne Punkt gibt es noch keinen Bericht, dann bleibt nur Weitergehen oder Abbrechen.
                    if !r.entries.isEmpty { side(T("Beenden"), danger: false) { askEnd = true } }
                }
                .disabled(busy)
                .confirmationDialog(T("Rundgang abbrechen?"), isPresented: $askStop, titleVisibility: .visible) {
                    Button(T("Rundgang verwerfen"), role: .destructive) { stop(r) }
                    Button(T("Weitergehen"), role: .cancel) {}
                } message: { Text(r.entries.isEmpty ? T("Es ist noch nichts aufgenommen.") : T("Alle Punkte und Fotos dieses Rundgangs werden gelöscht.")) }
            } else {
                VStack(spacing: 4) {
                    Text(state.sites.isEmpty || site.isEmpty ? T("Wo gehst du durch?") : site).font(.pt(28, .heavy)).tracking(-0.7).foregroundStyle(Palette.ink).multilineTextAlignment(.center)
                        .lineLimit(1).minimumScaleFactor(0.6).contentTransition(.opacity)
                    if found { Label(T("Du bist hier"), systemImage: "location.fill").font(.pt(15, .bold)).foregroundStyle(Palette.live) }
                }
                // Noch kein Objekt angelegt: der Name genügt. Vorher blieb „Losgehen" dann für immer grau.
                if state.sites.isEmpty {
                    TextField(T("Name des Objekts"), text: $site).submitLabel(.done).fieldStyle()
                } else if state.sites.count > 1 || site.isEmpty {
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            ForEach(state.sites) { s in
                                Button { Haptics.select(); withAnimation(.schifta) { site = s.name; found = false } } label: {
                                    HStack(spacing: 9) {
                                        SitePhotoBadge(name: s.name, size: 34)
                                        Text(s.name).font(.pt(15, .bold)).foregroundStyle(site == s.name ? Palette.pickedInk : Palette.ink)
                                    }
                                    .padding(.leading, 7).padding(.trailing, 16).frame(height: 48).background(site == s.name ? Palette.picked : Palette.fill, in: Capsule())
                                }
                                .buttonStyle(PressStyle()).accessibilityAddTraits(site == s.name ? .isSelected : [])
                            }
                        }
                        .padding(.horizontal, 22)
                    }
                    .padding(.horizontal, -22)
                }
                if !site.isEmpty, plan.site == site, !plan.rooms.isEmpty { WalkPath(rooms: plan.rooms, seen: [], now: nil).transition(.opacity) }
                PrimaryButton(title: T("Losgehen"), isLoading: busy, isEnabled: !site.trimmingCharacters(in: .whitespaces).isEmpty) { begin() }
            }
        }
        .padding(22)
        .cardGround(26).environment(\.onCard, true)
        .task(id: running?.title ?? site) { let s = running?.title ?? site; if !s.isEmpty, state.sites.contains(where: { $0.name == s }) { plan.info = nil; plan.rooms = []; await plan.load(s) } }
    }

    private func side(_ title: String, danger: Bool, go: @escaping () -> Void) -> some View {
        Button { Haptics.tap(); go() } label: {
            Text(title).font(.pt(15, .semibold)).foregroundStyle(danger ? Palette.danger : Palette.ink)
                .frame(maxWidth: .infinity).frame(height: 44)
                .background(danger ? Palette.danger.opacity(0.1) : Palette.fill, in: Capsule()).contentShape(Capsule())
        }
        .buttonStyle(PressStyle())
    }

    private func stop(_ w: WalkItem) {
        guard !busy else { return }
        busy = true
        Task {
            do {
                struct Gone: Decodable { var ok: Bool? }
                let _: Gone = try await state.api.request("PATCH", "api/walkthroughs", body: ["id": w.id, "action": "delete"])
                Haptics.notify(.success)
                withAnimation(.schifta) { walks.removeAll { $0.id == w.id }; site = w.title }
                await load()
            } catch { state.notice = state.handle(error) }
            busy = false
        }
    }

    private func end(_ w: WalkItem) {
        guard !busy else { return }
        busy = true
        Task {
            do {
                let r: One = try await state.api.request("PATCH", "api/walkthroughs", body: ["id": w.id, "action": "finish"])
                Haptics.notify(.success)
                await load()
                report = r.walk
            } catch { state.notice = state.handle(error) }
            busy = false
        }
    }

    private func row(_ w: WalkItem) -> some View {
        Card(padding: 14) {
            HStack(spacing: 14) {
                SitePhotoBadge(name: w.title, size: 52, mark: true)
                VStack(alignment: .leading, spacing: 3) {
                    Text(w.title).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1)
                    Text([w.byName.map { Who.short($0, w.byEmail, among: team.compactMap(\.byName)) } ?? "", Fmt.stamp(iso: w.startedAt)].filter { !$0.isEmpty }.joined(separator: ", "))
                        .font(Typo.small).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.85)
                }
                Spacer(minLength: 0)
                HStack(spacing: 5) {
                    ForEach(WalkGrade.allCases.reversed()) { g in
                        let n = w.entries.filter { $0.category == g.rawValue }.count
                        if n > 0 { Text("\(n)").font(.pt(14, .heavy)).foregroundStyle(.white).frame(minWidth: 28, minHeight: 28).background(Color(hex: g.hex), in: Circle()).accessibilityLabel("\(n) " + g.title) }
                    }
                }
            }
        }
    }

    private func load() async {
        do {
            let r: R = try await state.api.get("api/walkthroughs", cacheKey: "walks")
            withAnimation(.schifta) { walks = r.walks?.items ?? [] }
            failed = false
        } catch {
            guard !(error is CancellationError) else { return }
            if walks.isEmpty, let r = state.api.cached(R.self, key: "walks") { walks = r.walks?.items ?? [] }
            failed = walks.isEmpty
            state.handle(error)
        }
        // Der ältere Server kennt `team` nicht und schickt die eigenen: die stehen schon darüber.
        if state.lens == .admin, let r: R = try? await state.api.get("api/walkthroughs", query: ["team": "1"]) {
            withAnimation(.schifta) { team = (r.walks?.items ?? []).filter { $0.byEmail != nil } }
        }
        loaded = true
    }

    /// Aus einer Mitteilung gekommen: genau diesen Bericht öffnen.
    private func openWanted() {
        guard let id = state.walkWanted, let w = (team + walks).first(where: { $0.id == id && !$0.isLive }) else { return }
        state.walkWanted = nil
        report = w
    }

    /// Das nächste Objekt ist schon gewählt, wenn man davorsteht.
    private func locate() async {
        guard site.isEmpty, running == nil else { return }
        if state.sites.count == 1 { site = state.sites[0].name }
        guard let p = await state.location.currentPoint(), let lat = p["lat"] as? Double, let lng = p["lng"] as? Double else { return }
        let here = CLLocation(latitude: lat, longitude: lng)
        let near = state.sites.compactMap { s -> (String, Double)? in
            guard let a = s.lat, let b = s.lng, !(a == 0 && b == 0) else { return nil }
            return (s.name, here.distance(from: CLLocation(latitude: a, longitude: b)))
        }.min { $0.1 < $1.1 }
        if let near, near.1 < 400 { withAnimation(.schifta) { site = near.0; found = true } }
    }

    private func begin() {
        guard !busy, !site.isEmpty else { return }
        busy = true
        Task {
            do {
                let r: One = try await state.api.request("POST", "api/walkthroughs", body: ["title": site.trimmingCharacters(in: .whitespaces)])
                Haptics.notify(.success)
                live = r.walk
            } catch { state.notice = state.handle(error) }
            busy = false
        }
    }
}

/// Unterwegs: oben Haus und Zeit, darunter die Punkte, unten groß „Foto" und die Bewertung.
struct WalkLiveView: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    @State var walk: WalkItem
    let finished: (WalkItem) -> Void
    @State private var grade: WalkGrade = .ok
    @State private var note = ""
    @State private var shot: UIImage?
    @State private var camera = false
    @State private var busy = false
    @State private var ask = false
    @State private var askDrop = false
    @State private var error: String?
    @FocusState private var typing: Bool
    private struct One: Decodable { var walk: WalkItem }
    @StateObject private var plan = RoomsModel()
    /// Der Raum, in dem man gerade steht. Ohne Räume am Objekt bleibt alles wie früher.
    @State private var room: String?
    private var seen: Set<String> { Set(walk.entries.compactMap { $0.room?.lowercased() }) }
    private var missing: [RoomItem] { plan.rooms.filter { !seen.contains($0.name.lowercased()) } }

    private var canAdd: Bool { shot != nil || !note.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }

    var body: some View {
        ZStack(alignment: .bottom) {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    HouseScene(name: walk.title, color: UIColor(SiteIconStore.shared.color(for: walk.title)), grades: walk.entries.compactMap { WalkGrade(rawValue: $0.category) })
                        .frame(height: typing ? 120 : 230).animation(.schifta, value: typing).accessibilityHidden(true)
                    if walk.entries.isEmpty {
                        Text(T("Geh los. Mach ein Foto von allem, was auffällt, auch von dem, was gut ist.")).font(Typo.section).foregroundStyle(Palette.soft).multilineTextAlignment(.center).frame(maxWidth: .infinity)
                    }
                    ForEach(walk.entries.reversed()) { e in WalkEntryCard(entry: e).transition(.move(edge: .bottom).combined(with: .opacity)) }
                }
                .padding(.horizontal, Metrics.pagePadding).padding(.top, 70).padding(.bottom, 260)
            }
            .scrollDismissesKeyboard(.interactively)
            composer
        }
        .background(Palette.paper.ignoresSafeArea())
        .overlay(alignment: .top) { head }
        .fullScreenCover(isPresented: $camera) {
            // Live-Scan (Stefan, 30.12.2026, 19:46: „auch beim Rundgang"): Farbe und Gegenstand stehen schon im Bild. Beim Übernehmen
            // kommt das Foto mit, und ist die Notiz noch leer, steht darin, was erkannt wurde (z. B. „Tuch, Lila").
            LiveScanView(hint: T("Dann übernehmen.")) { i, found in
                guard let i else { return }
                withAnimation(.schifta) {
                    shot = i
                    if note.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty, let c = found { note = [c.thing.map { T($0) }, T(c.name)].compactMap { $0 }.joined(separator: ", ") }
                }
            }
        }
        .confirmationDialog(T("Rundgang beenden?"), isPresented: $ask, titleVisibility: .visible) {
            if !walk.entries.isEmpty || canAdd { Button(T("Beenden und Bericht ansehen")) { finish() } }
            Button(T("Später weitermachen")) { leave() }
            // Mit Punkten fragt die App noch einmal: weg heißt hier wirklich weg.
            Button(T("Rundgang verwerfen"), role: .destructive) {
                if walk.entries.isEmpty { drop() } else { DispatchQueue.main.asyncAfter(deadline: .now() + 0.45) { askDrop = true } }
            }
            Button(T("Weitergehen"), role: .cancel) {}
        } message: {
            // Wer etwas ausgelassen hat, erfährt es vor dem Bericht, das Wichtigste zuerst.
            if !missing.isEmpty, !walk.entries.isEmpty { Text(T("Noch nicht angesehen: %@", missing.prefix(4).map(\.name).joined(separator: ", "))) }
        }
        .task {
            await plan.load(walk.title)
            withAnimation(.schifta) { room = missing.first?.name }
        }
        .interactiveDismissDisabled()
        .alert(T("Rundgang verwerfen?"), isPresented: $askDrop) {
            Button(T("Abbrechen"), role: .cancel) {}
            Button(T("Verwerfen"), role: .destructive) { drop() }
        } message: { Text(T("Alle Punkte und Fotos dieses Rundgangs werden gelöscht.")) }
    }

    /// Kurz weglegen: was schon im Feld steht, wird vorher als Punkt gespeichert, sonst wäre es weg.
    private func leave() {
        guard canAdd else { dismiss(); return }
        Task { if await save() { dismiss() } }
    }

    private var head: some View {
        HStack(spacing: 12) {
            Button { leave() } label: { HeadDisc("chevron.down") }.buttonStyle(PressStyle()).accessibilityLabel(T("Kurz weglegen"))
            VStack(alignment: .leading, spacing: 0) {
                Text(walk.title).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1)
                HStack(spacing: 6) {
                    StatusDot(size: 8)
                    TimelineView(.periodic(from: .now, by: 1)) { ctx in
                        Text(Fmt.clock(ms: max(0, ctx.date.timeIntervalSince(ISODate.parse(walk.startedAt) ?? ctx.date)) * 1000)).font(.pt(15, .semibold)).monospacedDigit().foregroundStyle(Palette.live)
                    }
                }
            }
            Spacer(minLength: 0)
            Button { ask = true } label: {
                Text(T("Fertig")).font(Typo.strong).foregroundStyle(Palette.smallKeyGlyph).padding(.horizontal, 20).frame(height: 44).background(Palette.smallKey, in: Capsule())
            }
            .buttonStyle(PressStyle()).disabled(busy)
        }
        .padding(.horizontal, Metrics.pagePadding).padding(.vertical, 8)
        .background { Rectangle().fill(.regularMaterial).overlay(Palette.paper.opacity(0.7)).ignoresSafeArea(edges: .top).mask(LinearGradient(stops: [.init(color: .black, location: 0.75), .init(color: .clear, location: 1)], startPoint: .top, endPoint: .bottom)) }
    }

    private var composer: some View {
        VStack(spacing: 12) {
            // Direkt über dem Feld: in der Liste darüber stand die Meldung oft unter dem Rand.
            if let error, !error.isEmpty {
                Text(error).font(.pt(15, .semibold)).foregroundStyle(Palette.danger).fixedSize(horizontal: false, vertical: true)
                    .frame(maxWidth: .infinity, alignment: .leading).padding(12)
                    .background(Palette.danger.opacity(0.1), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            }
            if !plan.rooms.isEmpty {
                WalkPath(rooms: plan.rooms, seen: seen, now: room) { r in Haptics.select(); withAnimation(.schifta) { room = room == r.name ? nil : r.name } }
            }
            HStack(spacing: 8) {
                ForEach(WalkGrade.allCases) { g in
                    Button { Haptics.select(); withAnimation(.snappy(duration: 0.25)) { grade = g } } label: {
                        HStack(spacing: 6) {
                            Image(systemName: g.symbol).font(.mark(13, .heavy))
                            Text(g.short).font(.pt(15, .bold)).lineLimit(1).minimumScaleFactor(0.92)
                        }
                        .padding(.horizontal, 8)
                        .foregroundStyle(grade == g ? .white : Color(hex: g.hex)).frame(maxWidth: .infinity, minHeight: 46)
                        .accessibilityLabel(g.title)
                        .background(grade == g ? Color(hex: g.hex) : Color(hex: g.hex).opacity(0.14), in: Capsule())
                    }
                    .buttonStyle(PressStyle()).accessibilityAddTraits(grade == g ? .isSelected : [])
                }
            }
            HStack(alignment: .bottom, spacing: 10) {
                Button { Haptics.firm(); camera = true } label: {
                    Group {
                        if let shot { Image(uiImage: shot).resizable().scaledToFill() } else { Image(systemName: "camera.fill").font(.mark(22, .bold)).foregroundStyle(Palette.ink) }
                    }
                    .frame(width: 58, height: 58).background(Palette.fill).clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
                }
                .buttonStyle(PressStyle()).accessibilityLabel(shot == nil ? T("Foto aufnehmen") : T("Foto ersetzen"))
                TextField(T("Was siehst du?"), text: $note, axis: .vertical).lineLimit(2...8).focused($typing).font(Typo.body).foregroundStyle(Palette.ink)
                    .padding(.horizontal, 18).padding(.vertical, 17).background(Palette.fill, in: RoundedRectangle(cornerRadius: 26, style: .continuous))
                if canAdd {
                    Button { add() } label: {
                        Group { if busy { ProgressView().tint(Palette.startGlyph) } else { Image(systemName: "arrow.up").font(.mark(20, .heavy)).foregroundStyle(Palette.startGlyph) } }
                            .frame(width: 58, height: 58).background(Palette.calm, in: Circle())
                    }
                    .buttonStyle(PressStyle()).disabled(busy).accessibilityLabel(T("Punkt hinzufügen")).transition(.scale.combined(with: .opacity))
                }
            }
        }
        .animation(.snappy(duration: 0.3), value: canAdd)
        .padding(16)
        .background { RoundedRectangle(cornerRadius: 26, style: .continuous).fill(.regularMaterial).overlay(RoundedRectangle(cornerRadius: 26, style: .continuous).fill(Palette.surface.opacity(0.75))).shadow(color: .black.opacity(0.06), radius: 5, y: 2) }
        .padding(.horizontal, 10).padding(.bottom, 6)
    }

    private func add() { Task { await save() } }

    /// Speichert den Punkt im Feld. `false`: ging nicht, Text und Foto bleiben stehen.
    @discardableResult
    private func save() async -> Bool {
        guard !busy, canAdd else { return false }
        busy = true; error = nil
        defer { busy = false }
        let text = note.trimmingCharacters(in: .whitespacesAndNewlines)
        var body: [String: Any] = ["id": walk.id, "action": "addEntry", "note": text.isEmpty ? grade.title : text, "category": grade.rawValue]
        if let shot {
            guard let u = PhotoEncoder.dataURL(from: shot, maxSide: 1280) else { error = T("Das Foto ließ sich nicht speichern."); return false }
            body["photo"] = u
        }
        if let p = await state.location.currentPoint() { body["geo"] = p }
        if let room, let i = plan.rooms.firstIndex(where: { $0.name == room }) { body["room"] = room; body["prio"] = min(i, 5) }
        do {
            let r: One = try await state.api.request("PATCH", "api/walkthroughs", body: body)
            Haptics.notify(.success)
            // War hier alles in Ordnung, geht es von selbst zum nächsten offenen Raum. Bei einem Mangel bleibt man, oft folgt noch einer.
            let onward = grade == .ok
            withAnimation(.spring(response: 0.5, dampingFraction: 0.8)) { walk = r.walk; note = ""; shot = nil; grade = .ok }
            if onward, room != nil, let next = missing.first { withAnimation(.schifta) { room = next.name } }
            typing = false
            return true
        } catch {
            self.error = state.handle(error)
            Haptics.notify(.error)
            return false
        }
    }

    /// Verwerfen löscht Punkte und Fotos dieses Rundgangs, danach steht die Seite wieder auf „Losgehen".
    private func drop() {
        guard !busy else { return }
        busy = true
        Task {
            do {
                struct Gone: Decodable { var ok: Bool? }
                let _: Gone = try await state.api.request("PATCH", "api/walkthroughs", body: ["id": walk.id, "action": "delete"])
                Haptics.notify(.success)
                dismiss()
            } catch { self.error = state.handle(error) }
            busy = false
        }
    }

    private func finish() {
        guard !busy else { return }
        Task {
            // Steht noch ein Punkt im Feld, geht er mit in den Bericht.
            if canAdd { guard await save() else { return } }
            busy = true
            do {
                let r: One = try await state.api.request("PATCH", "api/walkthroughs", body: ["id": walk.id, "action": "finish"])
                Haptics.notify(.success)
                finished(r.walk)
            } catch { self.error = state.handle(error) }
            busy = false
        }
    }
}

/// Der Weg durchs Objekt nach Priorität: A zuerst. Ein Haken heißt gesehen, der gefüllte Raum ist der jetzige.
struct WalkPath: View {
    let rooms: [RoomItem]
    let seen: Set<String>
    let now: String?
    var pick: ((RoomItem) -> Void)? = nil
    var body: some View {
        ScrollViewReader { reader in
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 6) {
                    ForEach(Array(rooms.enumerated()), id: \.element.id) { i, r in
                        let done = seen.contains(r.name.lowercased()), here = now == r.name
                        Button { pick?(r) } label: {
                            HStack(spacing: 7) {
                                if done { Image(systemName: "checkmark").font(.mark(11, .heavy)).foregroundStyle(here ? Palette.pickedInk : Palette.link).frame(width: 24, height: 24) }
                                else { PrioTag(index: i, size: 24) }
                                Text(r.name).font(.pt(15, .medium)).foregroundStyle(here ? Palette.pickedInk : done ? Palette.soft : Palette.ink).lineLimit(1).fixedSize()
                            }
                            .padding(.leading, 7).padding(.trailing, 13).frame(height: 38)
                            .background(here ? Palette.picked : Palette.fill, in: Capsule()).contentShape(Capsule())
                        }
                        .buttonStyle(PressStyle()).disabled(pick == nil).id(r.name)
                        .accessibilityLabel(r.name + ", " + T("Priorität %@", RoomPriority.letter(i)) + (done ? ", " + T("angesehen") : ""))
                        .accessibilityAddTraits(here ? .isSelected : [])
                    }
                }
            }
            .scrollClipDisabled()
            .onChange(of: now) { _, n in if let n { withAnimation(.schifta) { reader.scrollTo(n, anchor: .leading) } } }
        }
    }
}

struct WalkEntryCard: View {
    let entry: WalkItem.Entry
    @State private var viewer: AreaPhoto?
    var body: some View {
        let g = WalkGrade(rawValue: entry.category) ?? .ok
        VStack(alignment: .leading, spacing: 0) {
            if let u = entry.photoUrl, !u.isEmpty {
                // Zugeschnitten in der Karte, ein Tipp zeigt das ganze Bild.
                Button { Haptics.tap(); viewer = AreaPhoto(id: entry.id, url: u) } label: {
                    Color.clear.frame(height: 210).overlay { LinkPhoto(url: u) }.background(Palette.fill).clipped().contentShape(Rectangle())
                }
                .buttonStyle(PressStyle()).accessibilityLabel(T("Foto ansehen"))
            }
            HStack(alignment: .top, spacing: 12) {
                Image(systemName: g.symbol).font(.mark(14, .heavy)).foregroundStyle(.white).frame(width: 34, height: 34).background(Color(hex: g.hex), in: Circle()).accessibilityLabel(g.title)
                VStack(alignment: .leading, spacing: 2) {
                    Text(entry.note).font(Typo.strong).foregroundStyle(Palette.ink).fixedSize(horizontal: false, vertical: true).textMenu(entry.note)
                    Text([entry.room, T("%@ Uhr", Fmt.time(iso: entry.at))].compactMap { $0 }.joined(separator: " · ")).font(Typo.small).foregroundStyle(Palette.soft)
                }
                Spacer(minLength: 0)
                if let p = entry.prio { PrioTag(index: p, size: 28) }
            }
            .accessibilityElement(children: .combine)
            .padding(16)
        }
        .background(Palette.surface).clipShape(RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous))
        .fullScreenCover(item: $viewer) { PhotoViewer(photo: $0) }
    }
}

/// Der Bericht: Zahlen, alle Punkte, Unterschriften. Senden an Kunde oder Team, teilen, löschen.
struct WalkReportSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    @State var walk: WalkItem
    @State private var mail = ""
    @State private var sent = ""
    @State private var problem = ""
    @State private var busy = false
    @State private var signing: Signer?
    @State private var askDelete = false

    enum Signer: String, Identifiable { case me, client; var id: String { rawValue } }

    /// Rundgang aus dem Team: die Leitung liest ihn, ändern kann ihn nur, wer gegangen ist.
    private var foreign: Bool { walk.byEmail != nil }
    private var people: [Member] { (state.company?.members?.items ?? []).filter { !$0.email.isEmpty } }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                head
                counts
                ForEach(walk.entries) { WalkEntryCard(entry: $0) }
                if !foreign || walk.signature != nil || walk.clientSignature != nil { signatures }
                if !foreign { sending }
                if let s = walk.report?.summary {
                    ShareLink(item: s) { Label(T("Als Text teilen"), systemImage: "square.and.arrow.up").font(Typo.strong).foregroundStyle(Palette.ink).frame(maxWidth: .infinity, minHeight: 48).background(Palette.smallKey, in: Capsule()) }
                }
                if !foreign {
                    Button { Haptics.tap(); askDelete = true } label: {
                        Text(T("Rundgang löschen")).font(.pt(15, .semibold)).foregroundStyle(Palette.danger).frame(maxWidth: .infinity, minHeight: 44).contentShape(Rectangle())
                    }
                    .buttonStyle(PressStyle()).disabled(busy)
                }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 34).padding(.bottom, 32)
        }
        .sheetGround()
        .scrollDismissesKeyboard(.interactively)
        .sheet(item: $signing) { who in
            WalkSignSheet(walk: walk, client: who == .client) { new in withAnimation(.schifta) { walk = new } }
                .presentationDetents([.height(600)]).schiftaSheet()
        }
        .alert(T("Rundgang löschen?"), isPresented: $askDelete) {
            Button(T("Abbrechen"), role: .cancel) {}
            Button(T("Löschen"), role: .destructive) { remove() }
        } message: { Text(T("Alle Punkte und Fotos dieses Rundgangs werden gelöscht.")) }
    }

    private var head: some View {
        HStack(spacing: 16) {
            SitePhotoBadge(name: walk.title, size: 66, mark: true)
            VStack(alignment: .leading, spacing: 2) {
                Text(walk.title).font(.pt(26, .heavy)).tracking(-0.6).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.6)
                Text([walk.byName ?? "", Fmt.stamp(iso: walk.startedAt)].filter { !$0.isEmpty }.joined(separator: ", ")).font(Typo.body).foregroundStyle(Palette.soft)
            }
        }
    }

    private var counts: some View {
        HStack(spacing: 8) {
            ForEach(WalkGrade.allCases) { g in
                let n = walk.entries.filter { $0.category == g.rawValue }.count
                VStack(alignment: .leading, spacing: 2) {
                    Text("\(n)").font(.pt(32, .heavy)).foregroundStyle(Color(hex: g.hex))
                    Text(g.short).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.8)
                }
                .padding(14).frame(maxWidth: .infinity, alignment: .leading).background(Color(hex: g.hex).opacity(0.11), in: RoundedRectangle(cornerRadius: 26, style: .continuous))
                .accessibilityElement(children: .ignore).accessibilityLabel("\(n) " + g.title)
            }
        }
    }

    /// Beide Unterschriften auf einen Blick. Wer noch nicht unterschrieben hat, bekommt eine ruhige Taste.
    private var signatures: some View {
        Card(padding: 18) {
            VStack(alignment: .leading, spacing: 14) {
                Text(T("Unterschriften")).font(Typo.section).foregroundStyle(Palette.ink)
                signLine(foreign ? walk.byName ?? T("Arbeitskraft") : T("Ich"), walk.signature, .me)
                signLine(T("Kunde"), walk.clientSignature, .client)
            }
        }
    }

    @ViewBuilder private func signLine(_ title: String, _ s: WalkItem.Signed?, _ who: Signer) -> some View {
        if let s {
            HStack(spacing: 14) {
                VStack(alignment: .leading, spacing: 1) {
                    Text(s.name ?? title).font(.pt(15, .semibold)).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.8)
                    Text(title + ", " + Fmt.stamp(iso: s.signedAt)).font(.pt(14, .medium)).foregroundStyle(Palette.soft).lineLimit(2)
                }
                Spacer(minLength: 0)
                // Die Tinte ist dunkel: das Feld bleibt auch im Dunkeln hell wie Papier.
                LinkPhoto(url: s.imageUrl ?? "", fill: false).frame(width: 104, height: 46).padding(6)
                    .background(Color.white, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                    .accessibilityLabel(T("Unterschrift von %@", s.name ?? title))
            }
        } else if !foreign {
            HStack(spacing: 14) {
                Text(title).font(.pt(15, .semibold)).foregroundStyle(Palette.ink)
                Spacer(minLength: 0)
                Button { Haptics.tap(); signing = who } label: {
                    Text(T("Unterschreiben")).font(.pt(15, .semibold)).foregroundStyle(Palette.smallKeyGlyph).lineLimit(1).fixedSize()
                        .padding(.horizontal, 18).frame(height: 40).background(Palette.smallKey, in: Capsule())
                }
                .buttonStyle(PressStyle())
                .accessibilityLabel(title + ", " + T("Unterschreiben"))
            }
        }
    }

    private var sending: some View {
        Card(padding: 18) {
            VStack(alignment: .leading, spacing: 12) {
                Text(T("Bericht senden")).font(Typo.section).foregroundStyle(Palette.ink)
                if !people.isEmpty {
                    let names = people.map(\.displayName)
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            ForEach(people) { p in
                                Button { Haptics.select(); mail = p.email } label: {
                                    HStack(spacing: 8) { Avatar(name: p.displayName, size: 32, email: p.email, opens: false, live: false); Text(Who.short(p.displayName, p.email, among: names)).font(.pt(15, .bold)) }
                                        .foregroundStyle(mail == p.email ? Palette.pickedInk : Palette.ink).padding(.leading, 6).padding(.trailing, 14).frame(height: 44).background(mail == p.email ? Palette.picked : Palette.fill, in: Capsule())
                                }
                                .buttonStyle(PressStyle()).accessibilityAddTraits(mail == p.email ? .isSelected : [])
                            }
                        }
                    }
                }
                TextField(T("E-Mail"), text: $mail).keyboardType(.emailAddress).textContentType(.emailAddress).textInputAutocapitalization(.never).autocorrectionDisabled().fieldStyle()
                PrimaryButton(title: T("Senden"), isLoading: busy, isEnabled: mail.contains("@")) { send() }
                if !problem.isEmpty {
                    Text(problem).font(.pt(15, .semibold)).foregroundStyle(Palette.danger).fixedSize(horizontal: false, vertical: true)
                        .frame(maxWidth: .infinity, alignment: .leading).padding(14)
                        .background(Palette.danger.opacity(0.1), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                } else if !sent.isEmpty { Text(sent).font(.pt(15, .semibold)).foregroundStyle(Palette.soft) }
                else if let to = walk.report?.sentTo { Text(T("An %@ verschickt", to)).font(.pt(15, .medium)).foregroundStyle(Palette.soft) }
            }
        }
    }

    private func send() {
        guard !busy else { return }
        busy = true; problem = ""; sent = ""
        let to = mail.trimmingCharacters(in: .whitespacesAndNewlines)
        Task {
            do {
                _ = try await state.api.raw("POST", "api/walkthroughs/send", body: ["id": walk.id, "to": to])
                sent = T("An %@ verschickt", to)
                Haptics.notify(.success)
            } catch { problem = state.handle(error); Haptics.notify(.error) }
            busy = false
        }
    }

    private func remove() {
        guard !busy else { return }
        busy = true
        Task {
            do {
                _ = try await state.api.raw("PATCH", "api/walkthroughs", body: ["id": walk.id, "action": "delete"])
                Haptics.notify(.success)
                dismiss()
            } catch { state.notice = state.handle(error) }
            busy = false
        }
    }
}

/// Unterschreiben nach dem Rundgang (Prüfung 31.12.2026, 5.7): wer gegangen ist oder der Kunde vor Ort, mit dem Finger auf diesem iPhone.
/// Der Bericht steht fest, bevor jemand unterschreibt, und jede Unterschrift gibt es nur einmal.
private struct WalkSignSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let walk: WalkItem
    let client: Bool
    let done: (WalkItem) -> Void
    @State private var name = ""
    @State private var strokes: [[CGPoint]] = []
    @State private var busy = false
    @State private var error: String?
    private struct One: Decodable { var walk: WalkItem }

    private var ready: Bool { !name.trimmingCharacters(in: .whitespaces).isEmpty && SignaturePadView.length(strokes) > 60 }

    var body: some View {
        FormSheet(title: client ? T("Unterschrift des Kunden") : T("Deine Unterschrift"), button: T("Unterschreiben"), ready: ready, busy: busy, error: error, go: send) {
            TextField(client ? T("Name des Kunden") : T("Dein Name"), text: $name).textContentType(.name).submitLabel(.done).fieldStyle()
            SignaturePadView(strokes: $strokes).frame(height: 210)
            HStack {
                Spacer()
                Button { Haptics.tap(); strokes = [] } label: {
                    Text(T("Neu")).font(Typo.strong).foregroundStyle(Palette.ink).padding(.horizontal, 22).frame(minHeight: 40).background(Palette.fill, in: Capsule())
                }
                .buttonStyle(PressStyle()).disabled(strokes.isEmpty).opacity(strokes.isEmpty ? 0.45 : 1)
            }
            .padding(.top, -10)
        }
        .onAppear { if !client, name.isEmpty { name = state.me?.name ?? "" } }
    }

    private func send() {
        guard ready, !busy else { return }
        busy = true; error = nil
        let body: [String: Any] = ["id": walk.id, "action": "sign", "who": client ? "kunde" : "selbst",
                                   "name": name.trimmingCharacters(in: .whitespaces), "image": SignaturePadView.png(strokes)]
        Task {
            do {
                let r: One = try await state.api.request("PATCH", "api/walkthroughs", body: body)
                Haptics.notify(.success)
                done(r.walk)
                dismiss()
            } catch { self.error = state.handle(error); Haptics.notify(.error) }
            busy = false
        }
    }
}

/// Das Objekt als Haus in echtem 3D, in seiner Farbe. Jeder Punkt des Rundgangs wird eine Nadel.
struct HouseScene: UIViewRepresentable {
    let name: String
    let color: UIColor
    let grades: [WalkGrade]
    @Environment(\.colorScheme) private var scheme

    func makeCoordinator() -> RoomsScene.Coordinator { RoomsScene.Coordinator { _ in } }

    func makeUIView(context: Context) -> SCNView {
        let v = SCNView()
        v.backgroundColor = .clear
        v.antialiasingMode = .multisampling4X
        v.scene = SCNScene()
        let cam = SCNNode()
        cam.camera = SCNCamera()
        cam.camera?.fieldOfView = 32
        cam.position = SCNVector3(x: 0, y: 3.6, z: 8.6)
        cam.look(at: SCNVector3(x: 0, y: 0.95, z: 0))
        v.scene?.rootNode.addChildNode(cam)
        let sun = SCNNode()
        sun.light = SCNLight()
        sun.light?.type = .directional
        sun.light?.intensity = 900
        // Das Haus wirft einen weichen Schatten auf das Podest, dadurch steht es sichtbar darauf.
        sun.light?.castsShadow = true
        sun.light?.shadowColor = UIColor.black.withAlphaComponent(0.26)
        sun.light?.shadowRadius = 6
        sun.light?.shadowSampleCount = 16
        sun.light?.shadowMapSize = CGSize(width: 1024, height: 1024)
        sun.light?.orthographicScale = 4
        sun.eulerAngles = SCNVector3(x: -0.8, y: 0.8, z: 0)
        v.scene?.rootNode.addChildNode(sun)
        let sky = SCNNode()
        sky.light = SCNLight()
        sky.light?.type = .ambient
        sky.light?.intensity = 620
        v.scene?.rootNode.addChildNode(sky)
        let pan = UIPanGestureRecognizer(target: context.coordinator, action: #selector(RoomsScene.Coordinator.turn(_:)))
        pan.delegate = context.coordinator
        v.addGestureRecognizer(pan)
        return v
    }

    func updateUIView(_ v: SCNView, context: Context) {
        let house = "h" + name + (scheme == .dark ? "d" : "l") + "|"
        let key = house + grades.map(\.rawValue).joined(separator: ",")
        let c = context.coordinator
        guard c.key != key, let root = v.scene?.rootNode else { return }
        let pins = c.plate?.childNodes(passingTest: { n, _ in n.name == "pin" }).count ?? 0
        let sameHouse = c.key.hasPrefix(house) && c.plate != nil && pins <= grades.count
        let before = sameHouse ? pins : 0
        c.key = key
        if !sameHouse {
            let fresh = build()
            fresh.eulerAngles.y = c.plate?.eulerAngles.y ?? -0.5
            c.plate?.removeFromParentNode()
            root.addChildNode(fresh)
            c.plate = fresh
            if !UIAccessibility.isReduceMotionEnabled { fresh.runAction(SCNAction.repeatForever(SCNAction.rotateBy(x: 0, y: CGFloat.pi * 2, z: 0, duration: 46))) }
        }
        guard let plate = c.plate, grades.count > before else { return }
        for i in before..<grades.count {
            let pin = self.pin(i, grades[i])
            plate.addChildNode(pin)
            let end = pin.scale
            pin.scale = SCNVector3(x: 0.01, y: 0.01, z: 0.01)
            let grow = SCNAction.customAction(duration: 0.45) { n, t in
                let k: Float = min(1, Float(t) / 0.45)
                let s: Float = 1 + 0.35 * sin(k * Float.pi) * (1 - k)
                n.scale = SCNVector3(x: end.x * k * s, y: end.y * k * s, z: end.z * k * s)
            }
            pin.runAction(grow)
        }
    }

    private func material(_ c: UIColor) -> SCNMaterial {
        let m = SCNMaterial()
        m.diffuse.contents = c
        m.roughness.contents = 0.7
        m.lightingModel = .physicallyBased
        return m
    }

    private static let W: Float = 2.3, H: Float = 2.5, D: Float = 1.9

    /// Genau die Figur „haus" aus `scripts/figuren` (Stefan, 26.12.2026, 22:54: „viel cleaner, weniger Einzelheiten"): ein glatter Körper mit
    /// ausgeschnittenen Fenstern und Tür. Die Form liegt als Datensatz `haus-modell` bei (bauen.mjs mit MODELL=1): je Teil die Zahl der
    /// Ecken, dann Ort und Richtung als ganze Zahlen. Farbe tragen allein Fenster, Tür und die Nadeln des Rundgangs.
    private func build() -> SCNNode {
        let node = SCNNode()
        let night = scheme == .dark
        func tone(_ light: UInt32, _ dark: UInt32) -> SCNMaterial { let m = material(UIColor(hex: night ? dark : light)); m.roughness.contents = 0.62; return m }
        let tones = [tone(0xE6E8EC, 0x343A42), tone(0x9CCBFA, 0x3273C2), tone(0xF0E0BF, 0x8C7550)]
        for (i, part) in Self.parts.enumerated() where i < tones.count {
            let g = SCNGeometry(sources: [SCNGeometrySource(vertices: part.spots), SCNGeometrySource(normals: part.normals)],
                                elements: [SCNGeometryElement(indices: Array(0..<Int32(part.spots.count)), primitiveType: .triangles)])
            g.materials = [tones[i]]
            node.addChildNode(SCNNode(geometry: g))
        }

        // Kein Podest mehr (Stefan, 26.12.2026, 12:18): ein weicher Schatten setzt das Haus direkt in die Seite.
        let floor = SCNPlane(width: 5.0, height: 4.2), shade = SCNMaterial()
        shade.lightingModel = .constant
        shade.diffuse.contents = Self.shadow(night)
        shade.writesToDepthBuffer = false
        shade.isDoubleSided = true
        floor.materials = [shade]
        let ground = SCNNode(geometry: floor)
        ground.eulerAngles.x = -Float.pi / 2
        ground.position.y = -0.005
        ground.castsShadow = false
        node.addChildNode(ground)
        return node
    }

    private struct Part { var spots: [SCNVector3]; var normals: [SCNVector3] }
    /// Einmal gelesen, für jedes Haus genutzt.
    private static let parts: [Part] = {
        guard let data = NSDataAsset(name: "haus-modell")?.data else { return [] }
        var out: [Part] = [], at = 0
        while at + 4 <= data.count {
            let n = Int(data.subdata(in: at..<at + 4).withUnsafeBytes { $0.loadUnaligned(as: UInt32.self) }); at += 4
            guard n > 0, at + n * 12 <= data.count else { break }
            let v = data.subdata(in: at..<at + n * 12).withUnsafeBytes { Array($0.bindMemory(to: Int16.self)) }; at += n * 12
            var p = Part(spots: [], normals: [])
            for i in 0..<n {
                let k = i * 6
                p.spots.append(SCNVector3(x: Float(v[k]) / 8000, y: Float(v[k + 1]) / 8000, z: Float(v[k + 2]) / 8000))
                p.normals.append(SCNVector3(x: Float(v[k + 3]) / 32000, y: Float(v[k + 4]) / 32000, z: Float(v[k + 5]) / 32000))
            }
            out.append(p)
        }
        return out
    }()

    private static func shadow(_ night: Bool) -> UIImage {
        let side: CGFloat = 256, c = CGPoint(x: side / 2, y: side / 2)
        return UIGraphicsImageRenderer(size: CGSize(width: side, height: side)).image { ctx in
            let steps = 10, strong: CGFloat = night ? 0.6 : 0.26
            let colors = (0...steps).map { i -> CGColor in
                UIColor(hex: night ? 0x000000 : 0x46505C).withAlphaComponent(strong * pow(1 - CGFloat(i) / CGFloat(steps), 1.5)).cgColor
            }
            let spots = (0...steps).map { CGFloat($0) / CGFloat(steps) }
            guard let g = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(), colors: colors as CFArray, locations: spots) else { return }
            ctx.cgContext.drawRadialGradient(g, startCenter: c, startRadius: 0, endCenter: c, endRadius: side / 2, options: [])
        }
    }

    private func pin(_ i: Int, _ g: WalkGrade) -> SCNNode {
        let ball = SCNSphere(radius: 0.17)
        let m = material(UIColor(hex: g.hex))
        m.emission.contents = UIColor(hex: g.hex).withAlphaComponent(0.35)
        ball.materials = [m]
        let n = SCNNode(geometry: ball)
        n.name = "pin"
        // Gleichmäßig verteilt: eine Seite nach der anderen, nie übereinander.
        let side = i % 4, wide = side % 2 == 0
        let span = (wide ? Self.W : Self.D) * 0.8, depth = (wide ? Self.D : Self.W) / 2 + 0.14
        let x = (Float(i) * 0.618).truncatingRemainder(dividingBy: 1) * span - span / 2
        let y = 0.4 + (Float(i) * 0.37).truncatingRemainder(dividingBy: 1) * (Self.H - 0.7)
        let a = Float(side) * .pi / 2
        n.position = SCNVector3(x: x * cos(a) + depth * sin(a), y: y, z: -x * sin(a) + depth * cos(a))
        return n
    }
}
