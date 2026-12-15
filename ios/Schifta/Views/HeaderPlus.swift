import SwiftUI

/// Das „+“ rechts im Header, auf jeder Hauptseite gleich (Stefan, 15.12.2026).
struct PlusMenu: View {
    @EnvironmentObject private var state: AppState
    @State private var newTask = false

    var body: some View {
        if state.lens != .client {
            Menu {
                Button { newTask = true } label: { Label(T("Aufgabe anlegen"), systemImage: "checklist") }
                Button { state.selectedTab = 0; state.homeRoute = .absences } label: { Label(T("Abwesenheit melden"), systemImage: "airplane") }
                Button { state.selectedTab = 3 } label: { Label(T("Nachricht schreiben"), systemImage: "bubble.left") }
            } label: {
                Image(systemName: "plus")
                    .font(.system(size: 17, weight: .bold))
                    .foregroundStyle(Palette.ink)
                    .frame(width: 38, height: 38)
                    .background(Palette.fill, in: Circle())
                    .contentShape(Circle())
            }
            .accessibilityLabel(T("Neu"))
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
    private var areaLabels: [String] {
        areasText.split(whereSeparator: { $0 == "\n" || $0 == "," }).map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }
    }
    private var canSave: Bool { !title.trimmingCharacters(in: .whitespaces).isEmpty && !areaLabels.isEmpty && (!isLead || !who.isEmpty) }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    Text(T("Aufgabe anlegen"))
                        .font(Typo.largeTitle)
                        .foregroundStyle(Palette.ink)
                    TextField(T("Titel"), text: $title).fieldStyle()
                    TextField(T("Bereiche, einer pro Zeile"), text: $areasText, axis: .vertical)
                        .lineLimit(3...8)
                        .fieldStyle()
                    DatePicker(T("Tag"), selection: $date, displayedComponents: .date)
                        .font(Typo.body)
                        .foregroundStyle(Palette.ink)
                    if isLead {
                        Picker(T("Für"), selection: $who) {
                            Text(T("Person wählen")).tag("")
                            ForEach(people) { p in Text(p.displayName).tag(p.email) }
                        }
                        .pickerStyle(.menu)
                        .tint(Palette.ink)
                    }
                    if !state.sites.isEmpty {
                        Picker(T("Objekt"), selection: $site) {
                            Text(T("Ohne Objekt")).tag("")
                            ForEach(state.sites) { s in Text(s.name).tag(s.name) }
                        }
                        .pickerStyle(.menu)
                        .tint(Palette.ink)
                    }
                    TextField(T("Notiz (optional)"), text: $note, axis: .vertical)
                        .lineLimit(2...5)
                        .fieldStyle()
                    if let error {
                        Text(error).font(Typo.small.weight(.semibold)).foregroundStyle(Palette.danger)
                    }
                    PrimaryButton(title: T("Anlegen"), isLoading: busy, isEnabled: canSave) { save() }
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
