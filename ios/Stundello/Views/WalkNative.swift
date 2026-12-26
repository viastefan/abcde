import CoreLocation
import SceneKit
import SwiftUI

// Rundgang nativ (Stefan, 15.12.2026): Objekt wird am Standort erkannt, das Haus steht in 3D da,
// jeder Punkt ist eine Nadel daran. Foto, kurzer Satz, weiter. `GET/POST/PATCH /api/walkthroughs`.

struct WalkItem: Decodable, Identifiable, Equatable {
    struct Entry: Decodable, Identifiable, Equatable { var id: String; var note: String; var category: String; var photoUrl: String?; var at: String?; var room: String?; var prio: Int? }
    struct Report: Decodable, Equatable { struct Counts: Decodable, Equatable { var ok: Int?; var mangel: Int?; var dringend: Int? }; var summary: String?; var counts: Counts? }
    var id: String
    var title: String
    var status: String?
    var startedAt: String?
    var endedAt: String?
    var entries: [Entry]
    var report: Report?
    var isLive: Bool { status != "done" }
}

enum WalkGrade: String, CaseIterable, Identifiable {
    case ok, mangel, dringend
    var id: String { rawValue }
    var title: String { self == .ok ? T("In Ordnung") : self == .mangel ? T("Zu verbessern") : T("Dringend") }
    /// Kurz für die drei Tasten nebeneinander: die langen Wörter liefen über den Rand (Stefan, 26.12.2026, 07:03).
    var short: String { self == .ok ? T("Gut") : self == .mangel ? T("Verbessern") : T("Dringend") }
    var hex: UInt32 { self == .ok ? 0x41556A : self == .mangel ? 0xE0981F : 0xD4462B }
    var symbol: String { self == .ok ? "checkmark" : self == .mangel ? "wrench.adjustable.fill" : "exclamationmark" }
}

struct WalkNativeView: View {
    @EnvironmentObject private var state: AppState
    @State private var walks: [WalkItem] = []
    @State private var loaded = false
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

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 22) {
                start
                if past.isEmpty, loaded {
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
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 8).padding(.bottom, 32)
        }
        .pageBackground()
        .pageTitle(T("Rundgang"))
        .refreshable { await load() }
        .task { await load(); await locate() }
        .fullScreenCover(item: $live, onDismiss: { Task { await load() } }) { w in
            WalkLiveView(walk: w) { done in
                live = nil
                // Erst schließt der Rundgang, dann öffnet der Bericht.
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.55) { report = done }
            }
        }
        .sheet(item: $report) { w in
            WalkReportSheet(walk: w).presentationDetents(Metrics.tall).schiftaSheet()
        }
        .confirmationDialog(T("Rundgang beenden?"), isPresented: $askEnd, titleVisibility: .visible) {
            if let r = running { Button(T("Beenden und Bericht ansehen")) { end(r) } }
            Button(T("Weitergehen"), role: .cancel) {}
        }
    }

    private var start: some View {
        VStack(spacing: 18) {
            HouseScene(name: running?.title ?? site, color: UIColor(SiteIconStore.shared.color(for: running?.title ?? site)), grades: (running?.entries ?? []).compactMap { WalkGrade(rawValue: $0.category) })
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
                    Text(site.isEmpty ? T("Wo gehst du durch?") : site).font(.pt(28, .heavy)).tracking(-0.7).foregroundStyle(Palette.ink).multilineTextAlignment(.center)
                        .contentTransition(.opacity)
                    if found { Label(T("Du bist hier"), systemImage: "location.fill").font(.pt(15, .bold)).foregroundStyle(Palette.live) }
                }
                if state.sites.count > 1 || site.isEmpty {
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            ForEach(state.sites) { s in
                                Button { Haptics.select(); withAnimation(.schifta) { site = s.name; found = false } } label: {
                                    HStack(spacing: 9) {
                                        SitePhotoBadge(name: s.name, size: 34)
                                        Text(s.name).font(.pt(15, .bold)).foregroundStyle(site == s.name ? Palette.startGlyph : Palette.ink)
                                    }
                                    .padding(.leading, 7).padding(.trailing, 16).frame(height: 48).background(site == s.name ? Palette.action : Palette.fill, in: Capsule())
                                }
                                .buttonStyle(PressStyle())
                            }
                        }
                        .padding(.horizontal, 22)
                    }
                    .padding(.horizontal, -22)
                }
                if !site.isEmpty, plan.site == site, !plan.rooms.isEmpty { WalkPath(rooms: plan.rooms, seen: [], now: nil).transition(.opacity) }
                PrimaryButton(title: T("Losgehen"), isLoading: busy, isEnabled: !site.isEmpty) { begin() }
            }
        }
        .padding(22)
        .cardGround(26).environment(\.onCard, true)
        .task(id: running?.title ?? site) { let s = running?.title ?? site; if !s.isEmpty { plan.info = nil; plan.rooms = []; await plan.load(s) } }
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
                    Text(Fmt.stamp(iso: w.startedAt)).font(Typo.small).foregroundStyle(Palette.soft)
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
        if let r: R = try? await state.api.get("api/walkthroughs", cacheKey: "walks") { withAnimation(.schifta) { walks = r.walks?.items ?? [] } }
        loaded = true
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
                let r: One = try await state.api.request("POST", "api/walkthroughs", body: ["title": site])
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
                    if let error { Text(error).font(.pt(15, .semibold)).foregroundStyle(Palette.danger) }
                }
                .padding(.horizontal, Metrics.pagePadding).padding(.top, 70).padding(.bottom, 260)
            }
            .scrollDismissesKeyboard(.interactively)
            composer
        }
        .background(Palette.paper.ignoresSafeArea())
        .overlay(alignment: .top) { head }
        .fullScreenCover(isPresented: $camera) {
            CameraView { i, _ in withAnimation(.schifta) { shot = i } }.ignoresSafeArea()
        }
        .confirmationDialog(T("Rundgang beenden?"), isPresented: $ask, titleVisibility: .visible) {
            if !walk.entries.isEmpty { Button(T("Beenden und Bericht ansehen")) { finish() } }
            Button(T("Später weitermachen")) { dismiss() }
            Button(T("Rundgang verwerfen"), role: .destructive) { drop() }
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
    }

    private var head: some View {
        HStack(spacing: 12) {
            Button { dismiss() } label: { HeadDisc("chevron.down") }.buttonStyle(PressStyle()).accessibilityLabel(T("Kurz weglegen"))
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
                TextField(T("Was siehst du?"), text: $note, axis: .vertical).lineLimit(1...4).focused($typing).font(Typo.body).foregroundStyle(Palette.ink)
                    .padding(.horizontal, 18).padding(.vertical, 17).background(Palette.fill, in: RoundedRectangle(cornerRadius: 26, style: .continuous))
                if canAdd {
                    Button { add() } label: {
                        Group { if busy { ProgressView().tint(Palette.startGlyph) } else { Image(systemName: "arrow.up").font(.mark(20, .heavy)).foregroundStyle(Palette.startGlyph) } }
                            .frame(width: 58, height: 58).background(Palette.action, in: Circle())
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

    private func add() {
        guard !busy, canAdd else { return }
        busy = true; error = nil
        let text = note.trimmingCharacters(in: .whitespacesAndNewlines)
        let image = shot
        Task {
            var body: [String: Any] = ["id": walk.id, "action": "addEntry", "note": text.isEmpty ? grade.title : text, "category": grade.rawValue]
            if let image, let u = PhotoEncoder.dataURL(from: image, maxSide: 1280) { body["photo"] = u }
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
            } catch { self.error = state.handle(error); Haptics.notify(.error) }
            busy = false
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
        busy = true
        Task {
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
                                if done { Image(systemName: "checkmark").font(.mark(11, .heavy)).foregroundStyle(here ? Palette.startGlyph : Palette.link).frame(width: 24, height: 24) }
                                else { PrioTag(index: i, size: 24) }
                                Text(r.name).font(.pt(15, .medium)).foregroundStyle(here ? Palette.startGlyph : done ? Palette.soft : Palette.ink).lineLimit(1).fixedSize()
                            }
                            .padding(.leading, 7).padding(.trailing, 13).frame(height: 38)
                            .background(here ? Palette.action : Palette.fill, in: Capsule()).contentShape(Capsule())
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
    var body: some View {
        let g = WalkGrade(rawValue: entry.category) ?? .ok
        VStack(alignment: .leading, spacing: 0) {
            if let u = absoluteURL(entry.photoUrl) {
                Color.clear.frame(height: 210).overlay { AsyncImage(url: u) { $0.image?.resizable().scaledToFill() } }.background(Palette.fill).clipped()
            }
            HStack(alignment: .top, spacing: 12) {
                Image(systemName: g.symbol).font(.mark(14, .heavy)).foregroundStyle(.white).frame(width: 34, height: 34).background(Color(hex: g.hex), in: Circle()).accessibilityLabel(g.title)
                VStack(alignment: .leading, spacing: 2) {
                    Text(entry.note).font(Typo.strong).foregroundStyle(Palette.ink).fixedSize(horizontal: false, vertical: true)
                    Text([entry.room, T("%@ Uhr", Fmt.time(iso: entry.at))].compactMap { $0 }.joined(separator: " · ")).font(Typo.small).foregroundStyle(Palette.soft)
                }
                Spacer(minLength: 0)
                if let p = entry.prio { PrioTag(index: p, size: 28) }
            }
            .padding(16)
        }
        .background(Palette.surface).clipShape(RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous))
        .accessibilityElement(children: .combine)
    }
}

/// Der Bericht: Zahlen, Text, alle Punkte. Senden an Kunde oder Team, teilen.
struct WalkReportSheet: View {
    @EnvironmentObject private var state: AppState
    let walk: WalkItem
    @State private var mail = ""
    @State private var sent = ""
    @State private var busy = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                HStack(spacing: 16) {
                    SitePhotoBadge(name: walk.title, size: 66, mark: true)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(walk.title).font(.pt(26, .heavy)).tracking(-0.6).foregroundStyle(Palette.ink)
                        Text(Fmt.stamp(iso: walk.startedAt)).font(Typo.body).foregroundStyle(Palette.soft)
                    }
                }
                HStack(spacing: 8) {
                    ForEach(WalkGrade.allCases) { g in
                        let n = walk.entries.filter { $0.category == g.rawValue }.count
                        VStack(alignment: .leading, spacing: 2) {
                            Text("\(n)").font(.pt(32, .heavy)).foregroundStyle(Color(hex: g.hex))
                            Text(g.title).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.92)
                        }
                        .padding(14).frame(maxWidth: .infinity, alignment: .leading).background(Color(hex: g.hex).opacity(0.11), in: RoundedRectangle(cornerRadius: 26, style: .continuous))
                        .accessibilityElement(children: .combine)
                    }
                }
                ForEach(walk.entries) { WalkEntryCard(entry: $0) }
                Card(padding: 18) {
                    VStack(alignment: .leading, spacing: 12) {
                        Text(T("Bericht senden")).font(Typo.section).foregroundStyle(Palette.ink)
                        let people = (state.company?.members?.items ?? []).filter { !$0.email.isEmpty }
                        if !people.isEmpty {
                            ScrollView(.horizontal, showsIndicators: false) {
                                HStack(spacing: 8) {
                                    ForEach(people) { p in
                                        Button { Haptics.select(); mail = p.email } label: {
                                            HStack(spacing: 8) { Avatar(name: p.name ?? p.email, size: 32, email: p.email); Text((p.name ?? p.email).components(separatedBy: " ").first ?? "").font(.pt(15, .bold)) }
                                                .foregroundStyle(mail == p.email ? Palette.startGlyph : Palette.ink).padding(.leading, 6).padding(.trailing, 14).frame(height: 44).background(mail == p.email ? Palette.action : Palette.fill, in: Capsule())
                                        }
                                        .buttonStyle(PressStyle())
                                    }
                                }
                            }
                        }
                        TextField(T("E-Mail"), text: $mail).keyboardType(.emailAddress).textInputAutocapitalization(.never).autocorrectionDisabled().fieldStyle()
                        PrimaryButton(title: T("Senden"), isLoading: busy) { send() }.disabled(!mail.contains("@")).opacity(mail.contains("@") ? 1 : 0.4)
                        if !sent.isEmpty { Text(sent).font(.pt(15, .semibold)).foregroundStyle(Palette.soft) }
                    }
                }
                if let s = walk.report?.summary {
                    ShareLink(item: s) { Label(T("Als Text teilen"), systemImage: "square.and.arrow.up").font(Typo.strong).foregroundStyle(Palette.ink).frame(maxWidth: .infinity, minHeight: 52) }
                }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 34).padding(.bottom, 32)
        }
        .sheetGround()
        .scrollDismissesKeyboard(.interactively)
    }

    private func send() {
        guard !busy else { return }
        busy = true
        Task {
            do {
                _ = try await state.api.raw("POST", "api/walkthroughs/send", body: ["id": walk.id, "to": mail])
                sent = T("Ist unterwegs.")
                Haptics.notify(.success)
            } catch { sent = state.handle(error) }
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

    private static let W: Float = 2.9, H: Float = 2.2, D: Float = 1.9

    /// Ein Quader mit weicher Kante, gleich an seinem Platz.
    @discardableResult
    private func box(_ w: Float, _ h: Float, _ d: Float, _ r: CGFloat, _ m: SCNMaterial, _ x: Float, _ y: Float, _ z: Float, in parent: SCNNode) -> SCNNode {
        let g = SCNBox(width: CGFloat(w), height: CGFloat(h), length: CGFloat(d), chamferRadius: min(r, CGFloat(min(w, h, d)) / 2))
        g.chamferSegmentCount = r > 0.025 ? 5 : 2
        g.materials = [m]
        let n = SCNNode(geometry: g)
        n.position = SCNVector3(x: x, y: y, z: z)
        parent.addChildNode(n)
        return n
    }
    private func tube(_ r: CGFloat, _ h: CGFloat, _ m: SCNMaterial, _ x: Float, _ y: Float, _ z: Float, in parent: SCNNode) {
        let g = SCNCylinder(radius: r, height: h)
        g.materials = [m]
        let n = SCNNode(geometry: g)
        n.position = SCNVector3(x: x, y: y, z: z)
        parent.addChildNode(n)
    }

    /// Das Haus im Detail (Stefan, 26.12.2026, 09:57: „verfeinern"): Sockel, Gesims, Attika mit Aufbau, Fenster mit Rahmen,
    /// Sprossen und Bank, Eingang mit Vordach und Stufe. Maße wie in `scripts/figuren/szene.html`, dort lässt es sich ansehen.
    private func build() -> SCNNode {
        let node = SCNNode()
        let night = scheme == .dark
        let ink = UIColor(hex: 0x0A132A)
        let W = Self.W, H = Self.H, D = Self.D
        // Ruhiges Steingrau mit einem Hauch der Objektfarbe, wie die übrigen Figuren (Stefan, 26.12.2026, 11:58).
        let color = self.color.mixed(with: UIColor(hex: night ? 0x7D8FA8 : 0x98A5B3), 0.78)
        let wall = material(color.mixed(with: .white, 0.34)), trim = material(color.mixed(with: .white, 0.84))
        let dark = material(color.mixed(with: ink, 0.3)), base = material(color.mixed(with: ink, 0.14)), flat = material(color.mixed(with: ink, 0.12))
        let glass = material(color.mixed(with: .white, 0.72))
        glass.roughness.contents = 0.2
        let lit = material(UIColor(hex: 0xFFE9B8))
        lit.emission.contents = UIColor(hex: 0xFFD98A).withAlphaComponent(night ? 0.75 : 0.3)

        box(W + 0.14, 0.16, D + 0.14, 0.05, base, 0, 0.08, 0, in: node)
        box(W, H, D, 0.06, wall, 0, H / 2 + 0.04, 0, in: node)
        box(W + 0.2, 0.12, D + 0.2, 0.05, trim, 0, H + 0.04, 0, in: node)
        box(W + 0.1, 0.2, D + 0.1, 0.05, dark, 0, H + 0.18, 0, in: node)
        box(W - 0.12, 0.06, D - 0.12, 0.02, flat, 0, H + 0.27, 0, in: node)
        box(0.62, 0.3, 0.5, 0.05, trim, 0.72, H + 0.42, -0.2, in: node)
        box(0.7, 0.05, 0.58, 0.02, dark, 0.72, H + 0.58, -0.2, in: node)
        tube(0.055, 0.3, trim, -0.85, H + 0.4, 0.25, in: node)
        tube(0.085, 0.05, dark, -0.85, H + 0.56, 0.25, in: node)
        tube(0.055, 0.22, trim, -0.6, H + 0.36, 0.25, in: node)
        tube(0.085, 0.05, dark, -0.6, H + 0.48, 0.25, in: node)

        for side in 0..<4 {
            let wide = side % 2 == 0, cols = wide ? 5 : 3
            let span = wide ? W : D, depth = (wide ? D : W) / 2
            let holder = SCNNode(), face = SCNNode()
            holder.eulerAngles.y = Float(side) * .pi / 2
            for y: Float in [0.79, 1.45] { box(span + 0.03, 0.035, 0.04, 0.012, trim, 0, y, depth, in: face) }
            for row in 0..<3 {
                // Vorne unten in der Mitte sitzt der Eingang.
                for col in 0..<cols where !(side == 0 && row == 0 && col == 2) {
                    let x = (Float(col) + 0.5) / Float(cols) * span - span / 2, y = 0.5 + Float(row) * 0.66
                    let on = (row * 5 + col * 3 + side) % 4 == 0
                    box(0.36, 0.46, 0.05, 0.02, trim, x, y, depth + 0.012, in: face)
                    box(0.28, 0.38, 0.05, 0.012, on ? lit : glass, x, y, depth + 0.022, in: face)
                    box(0.28, 0.022, 0.03, 0.008, trim, x, y + 0.03, depth + 0.045, in: face)
                    box(0.022, 0.38, 0.03, 0.008, trim, x, y, depth + 0.045, in: face)
                    box(0.42, 0.045, 0.1, 0.015, trim, x, y - 0.25, depth + 0.035, in: face)
                }
            }
            // Die vielen kleinen Teile je Seite werden zu einem: das Drehen bleibt flüssig.
            holder.addChildNode(face.flattenedClone())
            node.addChildNode(holder)
        }

        let front = D / 2
        box(0.56, 0.66, 0.06, 0.03, trim, 0, 0.42, front + 0.015, in: node)
        for x: Float in [-0.12, 0.12] {
            box(0.21, 0.55, 0.05, 0.015, dark, x, 0.4, front + 0.035, in: node)
            box(0.13, 0.3, 0.03, 0.01, lit, x, 0.46, front + 0.056, in: node)
        }
        box(0.86, 0.07, 0.42, 0.03, dark, 0, 0.82, front + 0.18, in: node)
        box(0.74, 0.07, 0.4, 0.03, trim, 0, 0.035, front + 0.2, in: node)
        let leaf = material(night ? color.mixed(with: ink, 0.1) : color.mixed(with: UIColor(hex: 0xD5DADE), 0.55))
        let bushes: [(Float, Float, Float)] = [(-1.1, 0.32, 0.2), (-0.8, 0.38, 0.14), (1.12, 0.32, 0.18), (0.84, 0.4, 0.13)]
        for (x, z, r) in bushes {
            let ball = SCNSphere(radius: CGFloat(r))
            ball.segmentCount = 32
            ball.materials = [leaf]
            let n = SCNNode(geometry: ball)
            n.position = SCNVector3(x: x, y: r * 0.82, z: front + z)
            node.addChildNode(n)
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
