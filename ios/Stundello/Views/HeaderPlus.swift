import SwiftUI

/// Das „+“ rechts im Header, auf jeder Hauptseite gleich (Stefan, 15.12.2026).
enum PlusPlace { case home, team, plan, tasks, more }

struct PlusMenu: View {
    var place: PlusPlace = .home
    @EnvironmentObject private var state: AppState
    @State private var active: CreateKind?
    @State private var aven = false
    @State private var panel = false
    /// Was angetippt wurde. Läuft erst, wenn das Feld zu ist, sonst verschluckt iOS das nächste Fenster.
    @State private var after: (() -> Void)?

    /// Nur, was zur Seite gehört (Stefan, 16.12.2026): Im Team keine Aufgabe und kein Objekt, das gibt es auf ihren Seiten.
    private var order: [CreateKind] {
        guard state.lens == .admin else {
            switch place {
            case .plan: return [.absence]
            case .tasks: return [.task, .material]
            case .team: return [.message]
            case .home, .more: return [.task, .absence, .material, .message]
            }
        }
        switch place {
        case .team: return [.invite, .absence, .message]
        case .plan: return [.plan, .absence]
        case .tasks: return [.task, .material]
        // Ohne Objekt lässt sich noch nichts planen: erst Objekt und Team.
        case .home, .more: return state.sites.isEmpty ? [.site, .invite] : [.task, .plan, .site, .invite]
        }
    }

    private var calMembers: [CalMember] {
        (state.company?.members?.items ?? []).filter { $0.memberRole != "client" }.map { CalMember(name: $0.displayName, email: $0.email, role: $0.memberRole) }
    }

    var body: some View {
        if state.lens == .admin, state.selectedTab == 2 {
            siteMenu
        } else if state.lens != .client {
            opener { PlusPanel(nello: T("Mit Nello besprechen"), hint: T("Sag, was ansteht. Nello trägt es ein."), groups: [("", order.map(tile))], pick: pick) { state.avenDraft = nil; aven = true } }
            // Aven immer als ganze Seite, egal woher.
            .fullScreenCover(isPresented: $aven) { AvenAskSheet().environmentObject(state).preferredColorScheme(state.theme.scheme) }
            .sheet(item: $active) { kind in
                Group {
                    switch kind {
                    case .task: NewTaskSheet()
                    case .site: SiteEditorSheet()
                    case .invite: InviteSheet()
                    case .plan: CalendarNewEntrySheet(date: state.planDay ?? Date(), members: calMembers) { await state.refreshSchedule(); state.planTick += 1 }
                    case .material: MaterialNewSheet(onDone: {})
                    default: EmptyView()
                    }
                }
                .presentationDetents(Metrics.tall).schiftaSheet()
            }
        }
    }

    /// Das Plus öffnet ein Glas-Feld mit Kacheln wie im Schnellzugriff statt der Liste des Systems (Stefan, 26.12.2026, 12:33).
    private func opener<P: View>(@ViewBuilder _ content: @escaping () -> P) -> some View {
        Button { Haptics.tap(); panel = true } label: { HeadIcon("plus").rotationEffect(.degrees(panel ? 45 : 0)).animation(.spring(response: 0.35, dampingFraction: 0.7), value: panel) }
            .buttonStyle(.plain).accessibilityLabel(T("Neu"))
            .popover(isPresented: $panel, attachmentAnchor: .rect(.bounds), arrowEdge: .top) {
                content()
                    .environmentObject(state)
                    .presentationCompactAdaptation(.popover)
                    .onDisappear { let run = after; after = nil; run?() }
            }
    }
    private func pick(_ run: @escaping () -> Void) { Haptics.tap(); after = run; panel = false }

    private func tile(_ k: CreateKind) -> PlusPanel.Tile {
        let run = { go(k) }
        switch k {
        case .task: return .init("checklist", T("Aufgabe"), Spark.pink, run)
        case .plan: return .init("calendar.badge.plus", T("Einsatz planen"), Spark.blue, run)
        case .site: return .init("building.2", T("Neues Objekt"), Spark.amber, run)
        case .invite: return .init("person.badge.plus", T("Einladen"), Spark.teal, run)
        case .absence: return .init("airplane", T("Abwesenheit"), Spark.blue, run)
        case .material: return .init("shippingbox", T("Material"), Spark.teal, run)
        case .message: return .init("bubble.left", T("Nachricht"), Spark.violet, run)
        case .ai: return .init("bubble.left", T("Nello"), Spark.slate, run)
        }
    }

    /// Auf „Objekte" nur, was Objekte betrifft (Stefan, 16.12.2026).
    private var siteMenu: some View {
        var own: [PlusPanel.Tile] = [.init("building.2", T("Neues Objekt"), Spark.amber) { state.noteTarget = .site }]
        if !state.sites.isEmpty {
            own.append(.init("checklist", T("Aufgabe"), Spark.pink) { state.noteTarget = .task })
            own.append(.init("checkmark.seal", T("Kontrollen"), Spark.teal) { state.noteTarget = .inspections })
        }
        let take: [PlusPanel.Tile] = [
            .init("square.and.arrow.down", T("App oder Excel"), Spark.blue) { state.noteTarget = .importSites },
            .init("link", T("Claude, ChatGPT"), Spark.violet) { state.noteTarget = .connectors },
        ]
        return opener { PlusPanel(nello: T("Mit Nello anlegen"), hint: T("Ein Satz oder ein Foto genügt."), groups: [("", own), (T("Übernehmen aus"), take)], pick: pick) { state.noteTarget = .siteAven } }
    }

    private func go(_ k: CreateKind) {
        switch k {
        case .absence: state.selectedTab = 0; state.homeRoute = .absences
        case .message: state.openChat()
        case .ai: aven = true
        default: active = k
        }
    }
}

/// Das Feld unter dem Plus: oben Nello als breite Taste, darunter farbige Strichzeichen in Kacheln.
struct PlusPanel: View {
    struct Tile: Identifiable {
        let id = UUID(); let symbol: String; let title: String; let tone: Color; let run: () -> Void
        init(_ symbol: String, _ title: String, _ tone: Color, _ run: @escaping () -> Void) { self.symbol = symbol; self.title = title; self.tone = tone; self.run = run }
    }
    let nello: String
    let hint: String
    let groups: [(String, [Tile])]
    let pick: (@escaping () -> Void) -> Void
    let talk: () -> Void
    @Environment(\.accessibilityReduceMotion) private var calm
    @State private var shown = false

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Button { pick(talk) } label: {
                HStack(spacing: 12) {
                    AvenIris(size: 38).allowsHitTesting(false).frame(width: 40, height: 40)
                    VStack(alignment: .leading, spacing: 0) {
                        Text(nello).font(.pt(17, .semibold)).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.85)
                        Text(hint).font(.pt(14, .medium)).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.8)
                    }
                    Spacer(minLength: 0)
                }
                .padding(.horizontal, 12).frame(minHeight: 66)
                .background(Palette.action.opacity(0.13), in: RoundedRectangle(cornerRadius: 20, style: .continuous)).contentShape(Rectangle())
            }
            .buttonStyle(PressStyle()).modifier(Rise(on: shown || calm, step: 0))
            ForEach(Array(groups.enumerated()), id: \.offset) { g, group in
                if !group.0.isEmpty { Text(group.0).sectionHead().padding(.leading, 6).padding(.top, 8) }
                grid(group.1, from: 1 + g * 3)
            }
        }
        .padding(12)
        .frame(width: 316)
        .onAppear { withAnimation(.spring(response: 0.45, dampingFraction: 0.8)) { shown = true } }
    }

    /// Zwei nebeneinander; bleibt eine übrig, geht sie über die ganze Breite.
    private func grid(_ tiles: [Tile], from: Int) -> some View {
        VStack(spacing: 8) {
            ForEach(Array(stride(from: 0, to: tiles.count, by: 2)), id: \.self) { i in
                HStack(spacing: 8) {
                    cell(tiles[i], wide: i + 1 == tiles.count)
                    if i + 1 < tiles.count { cell(tiles[i + 1], wide: false) }
                }
                .modifier(Rise(on: shown || calm, step: from + i / 2))
            }
        }
    }

    private func cell(_ t: Tile, wide: Bool) -> some View {
        Button { pick(t.run) } label: {
            Group {
                if wide {
                    HStack(spacing: 12) {
                        Image(systemName: t.symbol).font(.mark(20, .regular)).foregroundStyle(t.tone).frame(width: 28)
                        Text(t.title).font(.pt(15, .semibold)).foregroundStyle(Palette.ink).lineLimit(1)
                        Spacer(minLength: 0)
                    }
                    .padding(.horizontal, 14).frame(minHeight: 54)
                } else {
                    VStack(alignment: .leading, spacing: 0) {
                        Image(systemName: t.symbol).font(.mark(20, .regular)).foregroundStyle(t.tone).frame(height: 24)
                        Spacer(minLength: 8)
                        Text(t.title).font(.pt(15, .semibold)).tracking(-0.2).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.8)
                    }
                    .padding(13).frame(maxWidth: .infinity, minHeight: 84, alignment: .leading)
                }
            }
            .background(Palette.ink.opacity(0.05), in: RoundedRectangle(cornerRadius: 20, style: .continuous)).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
    }

    private struct Rise: ViewModifier {
        let on: Bool, step: Int
        func body(content: Content) -> some View {
            content.opacity(on ? 1 : 0).offset(y: on ? 0 : 10).animation(.spring(response: 0.4, dampingFraction: 0.82).delay(Double(step) * 0.035), value: on)
        }
    }
}

/// Aufgabe anlegen: Titel, Bereiche (einer pro Zeile), Tag, Person (Leitung) und Objekt.
/// Server: `POST /api/tasks`.
struct NewTaskSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    @State private var title = ""
    @State private var areasText = ""
    @State private var date = Date()
    var presetSite: String = ""
    var presetTitle: String = ""
    @State private var whoSet: Set<String> = []
    @State private var site = ""
    @State private var days = 1
    @State private var note = ""
    @State private var busy = false
    @State private var error: String?
    // Mit Aven: Satz sprechen oder schreiben, Aven füllt die Felder darunter aus.
    @State private var told = ""
    @State private var hearing = false
    @State private var reading = false
    @FocusState private var tellFocus: Bool

    private var isLead: Bool { state.lens == .admin }
    private var people: [Member] {
        (state.company?.members?.items ?? []).filter { $0.memberRole != "client" && $0.accessState != "ausstehend" }
    }
    /// Ohne eigene Bereiche zählt der Titel selbst als einziger Bereich.
    private var areaLabels: [String] {
        let list = allAreas
        return list.isEmpty ? [title.trimmingCharacters(in: .whitespaces)].filter { !$0.isEmpty } : list
    }
    /// Eine Zeile = eine Aufgabe; so legt man zehn Aufgaben in einem Rutsch an.
    private var titles: [String] {
        title.split(whereSeparator: \.isNewline).map { $0.trimmingCharacters(in: .whitespaces).replacingOccurrences(of: "^[-•*]\\s*", with: "", options: .regularExpression) }.filter { !$0.isEmpty }
    }
    private var targets: [String] { isLead ? Array(whoSet) : [""] }
    private var total: Int { titles.count * max(1, targets.count) * days }
    private var canSave: Bool { !titles.isEmpty && (!isLead || !whoSet.isEmpty) }

    @State private var newArea = ""
    @State private var areas: [String] = []

    private var allAreas: [String] {
        var list = areas
        let typed = newArea.trimmingCharacters(in: .whitespaces)
        if !typed.isEmpty { list.append(typed) }
        return list
    }

    private func addArea() {
        let typed = newArea.trimmingCharacters(in: .whitespaces)
        guard !typed.isEmpty else { return }
        withAnimation(.schifta) { areas.append(typed); newArea = "" }
    }

    @State private var open = ""

    private var whenText: String {
        let c = Calendar.current
        let d = c.isDateInToday(date) ? T("Heute") : c.isDateInTomorrow(date) ? T("Morgen") : Fmt.dayShort(date)
        return days > 1 ? T("%@, %d Tage", d, days) : d
    }
    private var whoText: String {
        if whoSet.isEmpty { return T("Auswählen") }
        if whoSet.count > 1 { return T("%d Personen", whoSet.count) }
        return people.first { whoSet.contains($0.email) }?.displayName ?? T("1 Person")
    }
    private var moreText: String {
        let n = allAreas.count + (note.trimmingCharacters(in: .whitespaces).isEmpty ? 0 : 1)
        return n == 0 ? "" : "\(n)"
    }

    var body: some View {
        FormSheet(title: T("Aufgabe anlegen"), button: total > 1 ? T("%d Aufgaben anlegen", total) : T("Anlegen"), ready: canSave, busy: busy, error: error, go: save) {
            AvenTalkBox(text: $told, hint: T("Morgen Fenster putzen in der Praxis Sommer, für Anna"), button: T("Ausfüllen"), busy: reading, live: $hearing, focus: $tellFocus, go: tell) { EmptyView() }
            if !hearing {
            FormHero(hint: T("Was ist zu tun?"), text: $title)
            FormCard {
                FormRow(id: "when", symbol: "calendar", title: T("Wann"), value: whenText, open: $open) { whenPick }
                if isLead {
                    FormRow(id: "who", symbol: "person.fill", title: T("Für wen"), value: whoText, missing: whoSet.isEmpty, open: $open) { whoPick }
                }
                if !state.sites.isEmpty {
                    FormRow(id: "site", symbol: "building.2.fill", title: T("Objekt"), value: site.isEmpty ? T("Ohne") : site, open: $open) { sitePick }
                }
                FormRow(id: "more", symbol: "ellipsis", title: T("Mehr"), value: moreText, open: $open) { morePick }
            }
            }
        }
        .onAppear {
            if title.isEmpty, !presetTitle.isEmpty { title = presetTitle }
            if site.isEmpty, !presetSite.isEmpty { site = presetSite }
            if !isLead { whoSet = [] }
            else if whoSet.isEmpty, people.count == 1, let only = people.first { whoSet = [only.email] }
        }
    }

    private var whenPick: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 8) {
                PickChip(T("Heute"), on: Calendar.current.isDateInToday(date)) { date = Date() }
                PickChip(T("Morgen"), on: Calendar.current.isDateInTomorrow(date)) { date = Calendar.current.date(byAdding: .day, value: 1, to: Date()) ?? Date() }
                DatePicker("", selection: $date, displayedComponents: .date).labelsHidden()
            }
            HStack(spacing: 8) {
                PickChip(T("Einmal"), on: days == 1) { days = 1 }
                PickChip(T("5 Tage"), on: days == 5) { days = 5 }
                PickChip(T("7 Tage"), on: days == 7) { days = 7 }
            }
        }
    }
    private var whoPick: some View {
        WrapRow(spacing: 8) {
            ForEach(people) { p in
                let on = whoSet.contains(p.email)
                PickChip(title: p.displayName, on: on, go: { if on { whoSet.remove(p.email) } else { whoSet.insert(p.email) } }) {
                    Avatar(name: p.displayName, size: 28, email: p.email, url: p.avatarUrl).padding(.leading, -8)
                }
            }
        }
    }
    private var sitePick: some View {
        WrapRow(spacing: 8) {
            PickChip(T("Ohne"), on: site.isEmpty) { site = "" }
            ForEach(state.sites) { s in
                PickChip(title: s.name, on: site == s.name, go: { site = s.name }) { SitePhotoBadge(name: s.name, size: 28).padding(.leading, -8) }
            }
        }
    }
    private var morePick: some View {
        VStack(alignment: .leading, spacing: 10) {
            ForEach(Array(areas.enumerated()), id: \.offset) { index, area in
                HStack(spacing: 12) {
                    Image(systemName: "circle").font(.mark(17, .semibold)).foregroundStyle(Palette.faint)
                    Text(area).font(Typo.body).foregroundStyle(Palette.ink)
                    Spacer(minLength: 0)
                    Button { withAnimation(.schifta) { _ = areas.remove(at: index) } } label: {
                        Image(systemName: "xmark").font(.mark(13, .bold)).foregroundStyle(Palette.faint).frame(width: 40, height: 40).contentShape(Rectangle())
                    }
                    .accessibilityLabel(T("Entfernen"))
                }
            }
            HStack(spacing: 8) {
                TextField(T("Bereich hinzufügen"), text: $newArea).submitLabel(.done).onSubmit(addArea).fieldStyle()
                if !newArea.trimmingCharacters(in: .whitespaces).isEmpty {
                    Button(action: addArea) {
                        Image(systemName: "plus").font(.mark(18, .bold)).foregroundStyle(Palette.startGlyph).frame(width: 50, height: 50).background(Palette.action, in: Circle())
                    }
                    .buttonStyle(PressStyle()).accessibilityLabel(T("Bereich hinzufügen"))
                }
            }
            TextField(T("Notiz"), text: $note, axis: .vertical).lineLimit(1...5).fieldStyle()
        }
    }

    private struct TaskDraft: Decodable {
        struct D: Decodable { var titles: [String]?; var day: String?; var days: Int?; var site: String?; var who: [String]? }
        var draft: D?
    }

    /// Ein Satz an Aven: Aufgaben, Tag, Objekt und Personen werden unten eingetragen. Angelegt wird erst mit der Taste.
    private func tell() {
        guard !reading else { return }
        let said = told.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !said.isEmpty else { return }
        reading = true; error = nil; tellFocus = false
        Haptics.firm()
        Task {
            defer { reading = false }
            let body: [String: Any] = ["text": said, "sites": state.sites.map(\.name), "people": people.map(\.displayName)]
            do {
                let (data, _) = try await state.api.raw("POST", "api/ai/task", body: body, timeout: 45)
                guard let d = try JSONDecoder().decode(TaskDraft.self, from: data).draft else { return }
                withAnimation(.schifta) {
                    if let t = d.titles, !t.isEmpty { title = t.joined(separator: "\n") }
                    let c = Calendar.current
                    switch d.day { case "morgen": date = c.date(byAdding: .day, value: 1, to: Date()) ?? Date()
                    case "übermorgen": date = c.date(byAdding: .day, value: 2, to: Date()) ?? Date()
                    case "heute": date = Date()
                    default: break }
                    if let n = d.days, [5, 7].contains(n) { days = n }
                    if let sName = d.site, !sName.isEmpty, state.sites.contains(where: { $0.name == sName }) { site = sName }
                    if isLead, let w = d.who, !w.isEmpty {
                        let mails = people.filter { p in w.contains { $0.lowercased() == p.displayName.lowercased() } }.map(\.email)
                        if !mails.isEmpty { whoSet = Set(mails) }
                    }
                    told = ""
                }
                Haptics.notify(.success)
            } catch { self.error = state.handle(error) }
        }
    }

    private func save() {
        guard canSave, !busy else { return }
        busy = true
        error = nil
        let n = note.trimmingCharacters(in: .whitespacesAndNewlines)
        let list = titles
        let shared = areas
        let people = targets
        let dayCount = days
        Task {
            var made = 0
            do {
                for d in 0..<dayCount {
                    let day = Calendar.current.date(byAdding: .day, value: d, to: date) ?? date
                    for person in people {
                        for t in list {
                            var body: [String: Any] = [
                                "title": t,
                                "areas": (list.count == 1 && !shared.isEmpty ? shared : [t]).map { ["label": $0] },
                                "date": Fmt.dayKey(day),
                            ]
                            if !person.isEmpty { body["forEmail"] = person }
                            if !site.isEmpty { body["siteName"] = site }
                            if !n.isEmpty { body["note"] = n }
                            _ = try await state.api.raw("POST", "api/tasks", body: body)
                            made += 1
                        }
                    }
                }
                Haptics.notify(.success)
                await state.refreshTasks()
                dismiss()
            } catch {
                self.error = (made > 0 ? T("%d angelegt, dann Fehler: ", made) : "") + state.handle(error)
                await state.refreshTasks()
            }
            busy = false
        }
    }
}


/// „+“ rechts im Kopf als runder Knopf, ohne Glas-Oval darum (iOS 26).
struct PlusToolbar: ToolbarContent {
    var place: PlusPlace = .home
    var body: some ToolbarContent {
        // Das Glas kommt vom System, siehe HeadIcon.
        HeadItem(.topBarTrailing) { PlusMenu(place: place) }
    }
}


/// Profilbild links oben: Antippen öffnet das Profil-Blatt, langes Drücken bietet Foto ändern
/// und Konto bearbeiten. Der Pro-Ring sitzt innerhalb der Fläche, nichts wird abgeschnitten.
struct AvatarToolbar: ToolbarContent {
    var body: some ToolbarContent {
        if #available(iOS 26.0, *) {
            ToolbarItem(placement: .topBarLeading) { AvatarButton() }
                .sharedBackgroundVisibility(.hidden)
        } else {
            ToolbarItem(placement: .topBarLeading) { AvatarButton() }
        }
    }
}

struct AvatarButton: View {
    @EnvironmentObject private var state: AppState
    private var moreTab: Int { state.lens == .client ? 2 : 4 }
    /// Nello steht nicht mehr am Profilbild (Stefan, 25.12.2026, 18:06: „Aven rausmachen beim Profilbild"). Erreichbar bleibt Nello über das Plus und das Hochziehen.
    private var withNello: Bool { false }

    var body: some View {
        HStack(spacing: -8) {
            Button { Haptics.tap(); state.profileOpen = true } label: {
                Avatar(name: state.me?.name ?? state.me?.email ?? "", size: 44, email: state.me?.email, ring: true, live: false)
                    // Genau so groß wie das Plus gegenüber (44 pt).
                    .frame(width: 44, height: 44)
                    .fixedSize()
                    .contentShape(Circle())
            }
            .buttonStyle(PressStyle())
            .zIndex(1)
            // Mit Ultra schwebt Nello rechts hinter dem Bild, wie in der mobilen Web-App. Ein Tipp öffnet das Gespräch (Stefan, 25.12.2026).
            if withNello {
                Button { Haptics.tap(); AvenGate.shared.open = true } label: {
                    AvenIris(size: 30, count: 240, mood: .idle, morphs: false)
                        .frame(width: 40, height: 44)
                        .contentShape(Rectangle())
                }
                .buttonStyle(PressStyle())
                .accessibilityLabel(T("Nello fragen"))
            }
        }
        .contextMenu {
            Button { state.selectedTab = moreTab; state.pickAvatarRequest = true } label: {
                Label(T("Profilbild ändern"), systemImage: "camera")
            }
            Button { state.profileOpen = true } label: {
                Label(T("Konto bearbeiten"), systemImage: "person.crop.circle")
            }
            Button { state.selectedTab = moreTab } label: {
                Label(T("Einstellungen"), systemImage: "gearshape")
            }
        }
        .accessibilityLabel(T("Profil"))
    }
}

struct EditAccountSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    @State private var name = ""
    @State private var busy = false
    @State private var error: String?

    var body: some View {
        NavigationStack {
            VStack(alignment: .leading, spacing: 18) {
                Text(T("Konto bearbeiten")).sheetTitle()
                Text(T("Name")).font(.pt(14, .heavy)).foregroundStyle(Palette.faint)
                TextField(T("Dein Name"), text: $name).fieldStyle()
                Text(T("E-Mail")).font(.pt(14, .heavy)).foregroundStyle(Palette.faint)
                Text(state.me?.email ?? "").font(Typo.body).foregroundStyle(Palette.soft)
                if let error { Text(error).font(.pt(15, .semibold)).foregroundStyle(Palette.danger) }
                Spacer(minLength: 0)
                Button { save() } label: {
                    Group { if busy { ProgressView().tint(.white) } else { Text(T("Speichern")) } }
                        .font(.pt(19, .heavy)).foregroundStyle(Palette.keyGlyph)
                        .frame(maxWidth: .infinity, minHeight: 48)
                        .background(name.trimmingCharacters(in: .whitespaces).isEmpty ? AnyShapeStyle(Palette.faint.opacity(0.55)) : Palette.key, in: Capsule())
                }
                .buttonStyle(PressStyle())
                .disabled(busy || name.trimmingCharacters(in: .whitespaces).isEmpty)
            }
            .padding(.horizontal, Metrics.pagePadding)
            .padding(.top, 20).padding(.bottom, 24)
            .pageBackground()
            .onAppear { name = state.me?.name ?? "" }
        }
    }

    private struct Res: Decodable { struct Me: Decodable { let name: String? }; let me: Me? }

    private func save() {
        busy = true; error = nil
        Task {
            do {
                let res: Res = try await state.api.request("PATCH", "api/profile", body: ["name": name.trimmingCharacters(in: .whitespaces)])
                if var me = state.me, let n = res.me?.name { me.name = n; state.me = me }
                await state.refreshCompany()
                dismiss()
            } catch { self.error = state.handle(error) }
            busy = false
        }
    }
}
