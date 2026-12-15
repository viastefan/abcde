import SwiftUI

/// Das „+“ rechts im Header, auf jeder Hauptseite gleich (Stefan, 15.12.2026).
struct PlusMenu: View {
    @EnvironmentObject private var state: AppState
    @State private var newTask = false
    @State private var newSite = false
    @State private var invite = false

    var body: some View {
        if state.lens != .client {
            Menu {
                Button { newTask = true } label: { Label(T("Aufgabe anlegen"), systemImage: "checklist") }
                if state.lens == .admin {
                    Button { newSite = true } label: { Label(T("Objekt anlegen"), systemImage: "building.2") }
                    Button { invite = true } label: { Label(T("Mitarbeiter einladen"), systemImage: "person.badge.plus") }
                }
                Button { state.selectedTab = 0; state.homeRoute = .absences } label: { Label(T("Abwesenheit melden"), systemImage: "airplane") }
                Button { state.selectedTab = 3 } label: { Label(T("Nachricht schreiben"), systemImage: "bubble.left") }
            } label: {
                Image(systemName: "plus")
                    .font(.system(size: 16, weight: .bold))
                    .foregroundStyle(Palette.ink)
                    .frame(width: 36, height: 36)
                    .background(Palette.fill, in: Circle())
                    .contentShape(Circle())
            }
            .accessibilityLabel(T("Neu"))
            .sheet(isPresented: $newSite) { SiteEditorSheet().presentationDetents([.large]).presentationDragIndicator(.visible).presentationCornerRadius(40) }
            .sheet(isPresented: $invite) { InviteSheet().presentationDetents([.large]).presentationDragIndicator(.visible).presentationCornerRadius(40) }
            .sheet(isPresented: $newTask) {
                NewTaskSheet()
                    .presentationDetents([.large])
                    .presentationDragIndicator(.visible)
                    .presentationCornerRadius(40)
            }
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
    @State private var who = ""
    @State private var site = ""
    @State private var note = ""
    @State private var busy = false
    @State private var error: String?

    private var isLead: Bool { state.lens == .admin }
    private var people: [Member] {
        (state.company?.members?.items ?? []).filter { $0.memberRole != "client" && $0.accessState != "ausstehend" }
    }
    /// Ohne eigene Bereiche zählt der Titel selbst als einziger Bereich.
    private var areaLabels: [String] {
        let list = allAreas
        return list.isEmpty ? [title.trimmingCharacters(in: .whitespaces)].filter { !$0.isEmpty } : list
    }
    private var canSave: Bool { !title.trimmingCharacters(in: .whitespaces).isEmpty && (!isLead || !who.isEmpty) }

    @State private var newArea = ""
    @State private var areas: [String] = []

    private var allAreas: [String] {
        var list = areas
        let typed = newArea.trimmingCharacters(in: .whitespaces)
        if !typed.isEmpty { list.append(typed) }
        return list
    }

    private func chip(_ title: String, selected: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(title)
                .font(Typo.strong)
                .foregroundStyle(selected ? .white : Palette.ink)
                .padding(.horizontal, 16).padding(.vertical, 10)
                .background(selected ? Palette.ink : Palette.fill, in: Capsule())
        }
        .buttonStyle(PressStyle())
    }

    private func label(_ text: String) -> some View {
        Text(text).font(.system(size: 13, weight: .heavy)).textCase(.uppercase).foregroundStyle(Palette.faint)
    }

    private func addArea() {
        let typed = newArea.trimmingCharacters(in: .whitespaces)
        guard !typed.isEmpty else { return }
        withAnimation(.schifta) { areas.append(typed); newArea = "" }
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 22) {
                    Text(T("Aufgabe anlegen"))
                        .font(Typo.largeTitle)
                        .foregroundStyle(Palette.ink)

                    VStack(alignment: .leading, spacing: 10) {
                        label(T("Was ist zu tun?"))
                        TextField(T("Titel"), text: $title).fieldStyle()
                    }

                    VStack(alignment: .leading, spacing: 10) {
                        label(T("Bereiche (optional)"))
                        if !areas.isEmpty {
                            VStack(spacing: 8) {
                                ForEach(Array(areas.enumerated()), id: \.offset) { index, area in
                                    HStack(spacing: 12) {
                                        Image(systemName: "square").foregroundStyle(Palette.faint)
                                        Text(area).font(Typo.body).foregroundStyle(Palette.ink)
                                        Spacer(minLength: 0)
                                        Button { withAnimation(.schifta) { _ = areas.remove(at: index) } } label: {
                                            Image(systemName: "xmark.circle.fill").foregroundStyle(Palette.faint)
                                        }
                                    }
                                    .padding(.horizontal, 14).padding(.vertical, 12)
                                    .background(Palette.fill, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                                }
                            }
                        }
                        HStack(spacing: 10) {
                            TextField(T("Bereich hinzufügen"), text: $newArea)
                                .submitLabel(.done)
                                .onSubmit(addArea)
                                .fieldStyle()
                            Button(action: addArea) {
                                Image(systemName: "plus").font(.system(size: 18, weight: .bold)).foregroundStyle(.white)
                                    .frame(width: 50, height: 50).background(Palette.ink, in: Circle())
                            }
                            .buttonStyle(PressStyle())
                            .disabled(newArea.trimmingCharacters(in: .whitespaces).isEmpty)
                            .opacity(newArea.trimmingCharacters(in: .whitespaces).isEmpty ? 0.35 : 1)
                        }
                    }

                    VStack(alignment: .leading, spacing: 10) {
                        label(T("Wann"))
                        ScrollView(.horizontal, showsIndicators: false) {
                            HStack(spacing: 8) {
                                chip(T("Heute"), selected: Calendar.current.isDateInToday(date)) { date = Date() }
                                chip(T("Morgen"), selected: Calendar.current.isDateInTomorrow(date)) {
                                    date = Calendar.current.date(byAdding: .day, value: 1, to: Date()) ?? Date()
                                }
                                DatePicker("", selection: $date, displayedComponents: .date).labelsHidden()
                            }
                        }
                    }

                    if isLead {
                        VStack(alignment: .leading, spacing: 10) {
                            label(T("Für wen"))
                            ScrollView(.horizontal, showsIndicators: false) {
                                HStack(spacing: 10) {
                                    ForEach(people) { p in
                                        Button { who = p.email } label: {
                                            HStack(spacing: 8) {
                                                Avatar(name: p.displayName, size: 28, email: p.email, url: p.avatarUrl)
                                                Text(p.displayName).font(Typo.strong).foregroundStyle(who == p.email ? .white : Palette.ink)
                                            }
                                            .padding(.leading, 6).padding(.trailing, 14).padding(.vertical, 6)
                                            .background(who == p.email ? Palette.ink : Palette.fill, in: Capsule())
                                        }
                                        .buttonStyle(PressStyle())
                                    }
                                }
                            }
                        }
                    }

                    if !state.sites.isEmpty {
                        VStack(alignment: .leading, spacing: 10) {
                            label(T("Objekt"))
                            ScrollView(.horizontal, showsIndicators: false) {
                                HStack(spacing: 8) {
                                    chip(T("Ohne Objekt"), selected: site.isEmpty) { site = "" }
                                    ForEach(state.sites) { s in
                                        chip(s.name, selected: site == s.name) { site = (site == s.name ? "" : s.name) }
                                    }
                                }
                            }
                        }
                    }

                    VStack(alignment: .leading, spacing: 10) {
                        label(T("Notiz"))
                        TextField(T("Notiz (optional)"), text: $note, axis: .vertical)
                            .lineLimit(2...5)
                            .fieldStyle()
                    }
                    if let error {
                        Text(error).font(Typo.small.weight(.semibold)).foregroundStyle(Palette.danger)
                    }
                    Button { save() } label: {
                        Group {
                            if busy { ProgressView().tint(.white) } else { Text(T("Anlegen")) }
                        }
                        .font(.system(size: 19, weight: .heavy))
                        .foregroundStyle(.white)
                        .frame(maxWidth: .infinity, minHeight: 58)
                        .background(canSave ? Palette.live : Palette.faint.opacity(0.55), in: Capsule())
                    }
                    .buttonStyle(PressStyle())
                    .disabled(!canSave || busy)
                    .padding(.top, 4)
                }
                .padding(.horizontal, Metrics.pagePadding)
                .padding(.top, 20)
                .padding(.bottom, 32)
            }
            .pageBackground()
            .scrollDismissesKeyboard(.interactively)
        }
    }

    private func save() {
        guard canSave, !busy else { return }
        busy = true
        error = nil
        var body: [String: Any] = [
            "title": title.trimmingCharacters(in: .whitespaces),
            "areas": areaLabels.map { ["label": $0] },
            "date": Fmt.dayKey(date),
        ]
        if isLead { body["forEmail"] = who }
        if !site.isEmpty { body["siteName"] = site }
        let n = note.trimmingCharacters(in: .whitespacesAndNewlines)
        if !n.isEmpty { body["note"] = n }
        Task {
            do {
                _ = try await state.api.raw("POST", "api/tasks", body: body)
                await state.refreshTasks()
                dismiss()
            } catch {
                self.error = state.handle(error)
            }
            busy = false
        }
    }
}


/// „+“ rechts im Kopf als runder Knopf, ohne Glas-Oval darum (iOS 26).
struct PlusToolbar: ToolbarContent {
    var body: some ToolbarContent {
        if #available(iOS 26.0, *) {
            ToolbarItem(placement: .topBarTrailing) { PlusMenu() }
                .sharedBackgroundVisibility(.hidden)
        } else {
            ToolbarItem(placement: .topBarTrailing) { PlusMenu() }
        }
    }
}


/// Profilbild links oben: Antippen öffnet Mehr, langes Drücken bietet Foto ändern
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

    var body: some View {
        Button { state.selectedTab = moreTab } label: {
            Avatar(name: state.me?.name ?? state.me?.email ?? "", size: 36, email: state.me?.email, ring: true)
                .frame(width: 36, height: 36)
                .contentShape(Circle())
        }
        .buttonStyle(.plain)
        .contextMenu {
            Button { state.selectedTab = moreTab; state.pickAvatarRequest = true } label: {
                Label(T("Profilbild ändern"), systemImage: "camera")
            }
            Button { state.selectedTab = moreTab; state.editAccountRequest = true } label: {
                Label(T("Konto bearbeiten"), systemImage: "person.crop.circle")
            }
            Button { state.selectedTab = moreTab } label: {
                Label(T("Profil öffnen"), systemImage: "arrow.up.right")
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
                Text(T("Konto bearbeiten")).font(Typo.largeTitle).foregroundStyle(Palette.ink)
                Text(T("Name")).font(.system(size: 13, weight: .heavy)).textCase(.uppercase).foregroundStyle(Palette.faint)
                TextField(T("Dein Name"), text: $name).fieldStyle()
                Text(T("E-Mail")).font(.system(size: 13, weight: .heavy)).textCase(.uppercase).foregroundStyle(Palette.faint)
                Text(state.me?.email ?? "").font(Typo.body).foregroundStyle(Palette.soft)
                if let error { Text(error).font(Typo.small.weight(.semibold)).foregroundStyle(Palette.danger) }
                Spacer(minLength: 0)
                Button { save() } label: {
                    Group { if busy { ProgressView().tint(.white) } else { Text(T("Speichern")) } }
                        .font(.system(size: 19, weight: .heavy)).foregroundStyle(.white)
                        .frame(maxWidth: .infinity, minHeight: 58)
                        .background(name.trimmingCharacters(in: .whitespaces).isEmpty ? Palette.faint.opacity(0.55) : Palette.live, in: Capsule())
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
