import SwiftUI

/// Das „+“ rechts im Header, auf jeder Hauptseite gleich (Stefan, 15.12.2026).
enum PlusPlace { case home, team, plan, tasks, more }

struct PlusMenu: View {
    var place: PlusPlace = .home
    @EnvironmentObject private var state: AppState
    @State private var active: CreateKind?
    @State private var aven = false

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
        if state.lens == .client {
            Menu {
                Button { state.avenDraft = nil; aven = true } label: { avenLabel(T("Mit Nello besprechen")) }
                // Was Auftraggeber im Browser schon konnten: kontrollieren und bewerten.
                if !state.sites.isEmpty {
                    Button { state.noteTarget = .inspections } label: { Label(T("Kontrollen"), systemImage: "checkmark.seal") }
                    Button { state.noteTarget = .ratings } label: { Label(T("Bewerten"), systemImage: "star") }
                }
                if state.leadPerson != nil {
                    Button { state.writeLead() } label: { Label(T("Nachricht an %@", state.leadFirstName), systemImage: "bubble.left") }
                }
            } label: {
                HeadIcon("plus")
            }
            .menuOrder(.fixed)
            .accessibilityLabel(T("Neu"))
            .fullScreenCover(isPresented: $aven) { AvenAskSheet().environmentObject(state).preferredColorScheme(state.theme.scheme) }
        } else if state.lens == .admin, state.selectedTab == 2 {
            siteMenu
        } else {
            // Immer das Menü des Systems, kein eigenes Feld mit Kacheln (Stefan, 16.12.2026 und wieder 26.12.2026, 22:13: „sofort wieder wie davor").
            Menu {
                Button { state.avenDraft = nil; aven = true } label: { avenLabel(T("Mit Nello besprechen")) }
                // Ohne Trennstrich (Stefan, 25.12.2026).
                ForEach(order) { entry($0) }
            } label: {
                HeadIcon("plus")
            }
            .menuOrder(.fixed)
            .accessibilityLabel(T("Neu"))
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
                .modifier(SiteFitDetents()).schiftaSheet()
            }
        }
    }

    /// Vor Aven steht immer ihre echte Iris, kein Symbol.
    private func avenLabel(_ title: String) -> some View {
        Label { Text(title) } icon: { Image("AvenMenu").renderingMode(.original) }
    }

    private func entry(_ k: CreateKind) -> some View {
        Button { go(k) } label: {
            switch k {
            case .task: Label(T("Aufgabe"), systemImage: "checklist")
            case .plan: Label(T("Einsatz planen"), systemImage: "calendar.badge.plus")
            case .site: Label(T("Neues Objekt"), systemImage: "building.2")
            case .invite: Label(T("Mitarbeiter einladen"), systemImage: "person.badge.plus")
            case .absence: Label(T("Abwesenheit"), systemImage: "airplane")
            case .material: Label(T("Material"), systemImage: "shippingbox")
            case .message: Label(T("Nachricht"), systemImage: "bubble.left")
            case .ai: avenLabel(T("Nello"))
            }
        }
    }

    /// Auf „Objekte": das Menü des Systems (ab iOS 26 Liquid Glass), nur mit dem, was Objekte betrifft (Stefan, 16.12.2026).
    private var siteMenu: some View {
        Menu {
            Button { state.noteTarget = .site } label: { Label(T("Neues Objekt"), systemImage: "building.2") }
            Button { state.noteTarget = .siteAven } label: { avenLabel(T("Mit Nello anlegen")) }
            Section(T("Importieren")) {
                Button { state.noteTarget = .importSites } label: { Label(T("Aus anderer App oder Excel"), systemImage: "square.and.arrow.down") }
                Button { state.noteTarget = .connectors } label: { Label(T("Über Claude oder ChatGPT"), systemImage: "link") }
            }
            if !state.sites.isEmpty {
                Button { state.noteTarget = .task } label: { Label(T("Aufgabe am Objekt"), systemImage: "checklist") }
                Button { state.noteTarget = .inspections } label: { Label(T("Kontrollen"), systemImage: "checkmark.seal") }
            }
        } label: {
            HeadIcon("plus")
        }
        .accessibilityLabel(T("Neu"))
    }

    private func go(_ k: CreateKind) {
        switch k {
        case .absence: state.selectedTab = 0; state.homeRoute = .absences
        case .message: state.openChat(compose: true)
        case .ai: aven = true
        default: active = k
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
    /// Abgeben geht nur mit Foto (Stefan, 26.12.2026, 22:48).
    @State private var needsPhoto = false
    /// Zuerst erledigen. Nello setzt es, wenn im Satz „dringend" oder „wichtig" steht.
    @State private var high = false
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
    /// Sobald ein Titel steht, lässt sich „Anlegen" drücken. Fehlt noch die Person, klappt „Für wen" auf, statt dass die Taste
    /// stumm grau bleibt (Stefan, 30.12.2026, 03:56: „Wieso kann ich hier noch nicht anlegen, ist doch ausgefüllt").
    private var canSave: Bool { !titles.isEmpty }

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
                if isLead {
                    Toggle(isOn: $needsPhoto) {
                        HStack(spacing: 12) {
                            Image(systemName: "camera").font(.mark(18, .semibold)).foregroundStyle(Palette.ink).frame(width: 28)
                            Text(T("Foto verlangen")).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1)
                        }
                    }
                    .tint(Palette.switchOn).padding(.horizontal, 22).frame(minHeight: 62)
                    Toggle(isOn: $high) {
                        HStack(spacing: 12) {
                            Image(systemName: "flag").font(.mark(18, .semibold)).foregroundStyle(Palette.ink).frame(width: 28)
                            Text(T("Wichtig")).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1)
                        }
                    }
                    .tint(Palette.switchOn).padding(.horizontal, 22).frame(minHeight: 62)
                }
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
                    Avatar(name: p.displayName, size: 28, email: p.email, url: p.avatarUrl, opens: false).padding(.leading, -8)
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
                        Image(systemName: "plus").font(.mark(18, .bold)).foregroundStyle(Palette.ink).frame(width: 50, height: 50).background(SoftFill(), in: Circle())
                    }
                    .buttonStyle(PressStyle()).accessibilityLabel(T("Bereich hinzufügen"))
                }
            }
            TextField(T("Notiz"), text: $note, axis: .vertical).lineLimit(2...8).fieldStyle()
        }
    }

    private struct TaskDraft: Decodable {
        struct D: Decodable { var titles: [String]?; var day: String?; var days: Int?; var site: String?; var who: [String]?; var urgent: Bool? }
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
                    if isLead, d.urgent == true { high = true }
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
        if isLead, whoSet.isEmpty {
            Haptics.notify(.warning)
            error = T("Für wen ist die Aufgabe?")
            withAnimation(.schifta) { open = "who" }
            return
        }
        busy = true
        error = nil
        let n = note.trimmingCharacters(in: .whitespacesAndNewlines)
        let list = titles
        let shared = areas
        let people = targets
        let dayCount = days
        let proof = needsPhoto && isLead
        let first = high && isLead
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
                            if proof { body["needsPhoto"] = true }
                            if first { body["priority"] = "hoch" }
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
                Avatar(name: state.me?.name ?? state.me?.email ?? "", size: 44, email: state.me?.email, opens: false, ring: true, live: false)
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
