import PhotosUI
import SwiftUI

// MARK: - Bild-Helfer

enum PhotoLink {
    /// Blob-/Web-Adresse oder Data-URL → URL.
    static func url(_ s: String) -> URL? {
        if s.hasPrefix("http") || s.hasPrefix("data:") { return URL(string: s) }
        return URL(string: s, relativeTo: AppConfig.baseURL)?.absoluteURL
    }
}

struct TaskThumb: View {
    let photo: AreaPhoto
    var size: CGFloat = 96
    var body: some View {
        AsyncImage(url: PhotoLink.url(photo.url)) { phase in
            if let image = phase.image { image.resizable().scaledToFill() }
            else { Rectangle().fill(Palette.fill).overlay(ProgressView()) }
        }
        .frame(width: size, height: size)
        .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
        .overlay(alignment: .topLeading) {
            if photo.kind == "soll" {
                Text(T("Soll")).font(.pt(14, .heavy)).foregroundStyle(.white)
                    .padding(.horizontal, 8).padding(.vertical, 4).background(Palette.live, in: Capsule()).padding(6)
            } else if photo.kind == "schaden" {
                Text(T("Schaden")).font(.pt(14, .heavy)).foregroundStyle(.white)
                    .padding(.horizontal, 8).padding(.vertical, 4).background(Palette.danger, in: Capsule()).padding(6)
            }
        }
    }
}

struct PhotoViewer: View {
    let photo: AreaPhoto
    @Environment(\.dismiss) private var dismiss
    var body: some View {
        ZStack(alignment: .topTrailing) {
            Color.black.ignoresSafeArea()
            AsyncImage(url: PhotoLink.url(photo.url)) { phase in
                if let image = phase.image { image.resizable().scaledToFit() } else { ProgressView().tint(.white) }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            Button { dismiss() } label: {
                Image(systemName: "xmark").font(.mark(16, .bold)).foregroundStyle(.white)
                    .frame(width: 42, height: 42).background(.white.opacity(0.2), in: Circle())
            }
            .padding(20)
        }
    }
}

// MARK: - Aufgabe (Detail)

/// Eine Aufgabe: Priorität, Bilder (Soll-Zustand der Leitung und Fotos aus der Arbeit),
/// Bereiche nach Priorität sortiert, je Bereich ein Blatt mit Hinweis und Bildern.
struct TaskDetailView: View {
    @EnvironmentObject private var state: AppState
    let taskId: String
    @State private var areaSheet: String?
    @State private var viewer: AreaPhoto?
    @State private var finishing = false
    /// Gesetzt nach dem Abschließen: Erfolgsmeldung, danach schließt sich die Seite.
    @State private var told: Int?
    @Environment(\.dismiss) private var dismiss

    private var task: SchiftaTask? { state.tasks.first { $0.id == taskId } }
    private var isLead: Bool { state.lens == .admin }

    private func sorted(_ areas: [TaskArea]) -> [TaskArea] {
        areas.filter { $0.isHigh && !$0.isDone } + areas.filter { !$0.isHigh && !$0.isDone } + areas.filter { $0.isDone }
    }

    var body: some View {
        ScrollView {
            if let task {
                VStack(alignment: .leading, spacing: 22) {
                    header(task)

                    if !task.allPhotos.isEmpty {
                        VStack(alignment: .leading, spacing: 10) {
                            label(T("Bilder"))
                            ScrollView(.horizontal, showsIndicators: false) {
                                HStack(spacing: 10) {
                                    ForEach(task.allPhotos) { p in
                                        Button { viewer = p } label: { TaskThumb(photo: p, size: 120) }.buttonStyle(PressStyle())
                                    }
                                }
                            }
                            .padding(.horizontal, -Metrics.pagePadding).padding(.leading, Metrics.pagePadding)
                        }
                    }

                    if task.totalCount > 0 {
                        ProgressView(value: Double(task.doneCount), total: Double(task.totalCount))
                            .tint(Palette.live)
                            .accessibilityLabel(T("%d von %d erledigt", task.doneCount, task.totalCount))
                    }

                    VStack(spacing: 10) {
                        ForEach(sorted(task.areaList)) { area in areaCard(task, area) }
                    }

                    if task.totalCount > 0 { finishArea(task) }
                }
                .padding(.horizontal, Metrics.pagePadding)
                .padding(.top, 8)
                .padding(.bottom, 32)
                .animation(.schifta, value: task.doneCount)
            } else {
                EmptyState(symbol: "checklist", title: T("Diese Aufgabe gibt es nicht mehr"))
            }
        }
        .pageBackground()
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            if isLead, let task {
                ToolbarItem(placement: .topBarTrailing) {
                    Menu {
                        Button { Task { await TaskEdit.setPriority(state, task: task, high: !task.isHigh) } } label: {
                            Label(task.isHigh ? T("Nicht mehr wichtig") : T("Als wichtig markieren"), systemImage: task.isHigh ? "flag.slash" : "flag.fill")
                        }
                    } label: { HeadIcon("ellipsis") }.accessibilityLabel(T("Mehr"))
                }
            }
        }
        .sheet(item: Binding(get: { areaSheet.map { AreaRef(id: $0) } }, set: { areaSheet = $0?.id })) { ref in
            AreaDetailSheet(taskId: taskId, areaId: ref.id)
                .presentationDetents([.medium, .large]).presentationDragIndicator(.visible).presentationCornerRadius(36)
        }
        .fullScreenCover(item: $viewer) { PhotoViewer(photo: $0) }
        .overlay {
            if let told { TaskFinishedView(told: told).transition(.opacity) }
        }
        .animation(.schifta, value: told)
    }

    @ViewBuilder
    private func finishArea(_ task: SchiftaTask) -> some View {
        if let at = ISODate.parse(task.finishedAt) {
            HStack(spacing: 14) {
                Image(systemName: "checkmark").font(.mark(18, .heavy)).foregroundStyle(.white)
                    .frame(width: 46, height: 46).background(Color(hex: 0x2F9A5C), in: Circle())
                VStack(alignment: .leading, spacing: 2) {
                    Text(T("Abgeschlossen")).font(Typo.strong).foregroundStyle(Palette.ink)
                    Text([task.finishedBy?.split(separator: " ").first.map(String.init), at.formatted(date: .omitted, time: .shortened)].compactMap { $0 }.joined(separator: ", "))
                        .font(Typo.small).foregroundStyle(Palette.soft)
                }
                Spacer(minLength: 0)
            }
            .padding(16)
            .background(Color(hex: 0x2F9A5C).opacity(0.13), in: RoundedRectangle(cornerRadius: 28, style: .continuous))
        } else {
            Button { finish(task) } label: {
                Group {
                    if finishing { ProgressView().tint(Palette.paper) } else {
                        Text(task.isComplete ? T("Abschließen und weitergeben") : T("Alles abschließen, %d offen", task.totalCount - task.doneCount)).font(.pt(18, .bold))
                    }
                }
                .foregroundStyle(Palette.paper).frame(maxWidth: .infinity, minHeight: 60).background(Palette.ink, in: Capsule())
            }
            .buttonStyle(PressStyle()).disabled(finishing)
        }
    }

    private func finish(_ task: SchiftaTask) {
        // Ein noch offener Hinweis wird beim Schließen der Tastatur gespeichert.
        UIApplication.shared.sendAction(#selector(UIResponder.resignFirstResponder), to: nil, from: nil, for: nil)
        Haptics.firm()
        finishing = true
        Task {
            let n = await state.finishTask(task.id)
            finishing = false
            guard let n else { return }
            Haptics.notify(.success)
            told = n
            try? await Task.sleep(nanoseconds: 2_200_000_000)
            dismiss()
        }
    }

    private struct AreaRef: Identifiable { let id: String }

    private func label(_ t: String) -> some View {
        Text(t).font(.pt(14, .heavy)).textCase(.uppercase).foregroundStyle(Palette.faint)
    }

    private func header(_ task: SchiftaTask) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            if task.isHigh {
                Label(T("Wichtig"), systemImage: "flag.fill")
                    .font(.pt(13, .heavy)).foregroundStyle(.white)
                    .padding(.horizontal, 12).padding(.vertical, 6).background(Palette.live, in: Capsule())
            }
            Text(task.title ?? T("Aufgabe")).font(Typo.largeTitle).foregroundStyle(Palette.ink)
            if let site = task.siteName, !site.isEmpty { Text(site).font(Typo.body).foregroundStyle(Palette.soft) }
            if let note = task.note, !note.isEmpty { Text(note).font(Typo.body).foregroundStyle(Palette.soft) }
        }
    }

    private func areaCard(_ task: SchiftaTask, _ area: TaskArea) -> some View {
        AreaInlineCard(task: task, area: area, isLead: isLead, open: { areaSheet = area.id }, show: { viewer = $0 })
    }
}

/// Kurze Erfolgsmeldung nach dem Abschließen.
private struct TaskFinishedView: View {
    let told: Int
    @State private var on = false
    @Environment(\.accessibilityReduceMotion) private var calm

    var body: some View {
        VStack(spacing: 18) {
            ZStack {
                Circle().stroke(Color(hex: 0x2F9A5C).opacity(on ? 0 : 0.5), lineWidth: 5).frame(width: 112, height: 112).scaleEffect(on && !calm ? 1.9 : 1)
                    .animation(.easeOut(duration: 1), value: on)
                Circle().fill(Color(hex: 0x2F9A5C)).frame(width: 112, height: 112)
                Image(systemName: "checkmark").font(.mark(48, .heavy)).foregroundStyle(.white)
            }
            .scaleEffect(on || calm ? 1 : 0.4)
            .animation(.spring(response: 0.45, dampingFraction: 0.6), value: on)
            VStack(spacing: 6) {
                Text(T("Geschafft!")).font(.pt(34, .heavy)).tracking(-0.8).foregroundStyle(Palette.ink)
                Text(told > 0 ? T("Gespeichert und an die Leitung weitergegeben.") : T("Alles ist gespeichert."))
                    .font(Typo.body).foregroundStyle(Palette.soft).multilineTextAlignment(.center)
            }
        }
        .padding(30)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Palette.paper.ignoresSafeArea())
        .onAppear { on = true }
        .accessibilityElement(children: .combine)
    }
}

/// Bereich direkt bearbeiten (Stefan, 15.12.2026): Haken, Foto und Hinweis ohne extra Blatt.
struct AreaInlineCard: View {
    @EnvironmentObject private var state: AppState
    let task: SchiftaTask
    let area: TaskArea
    let isLead: Bool
    let open: () -> Void
    let show: (AreaPhoto) -> Void
    @State private var pick: [PhotosPickerItem] = []
    @State private var busy = false
    @State private var hint = ""
    @State private var editing = false
    @FocusState private var focused: Bool

    var body: some View {
        Card(padding: 14) {
            VStack(alignment: .leading, spacing: 10) {
                HStack(alignment: .center, spacing: 14) {
                    TaskCheck(done: area.isDone) { Task { await state.toggleArea(taskId: task.id, areaId: area.id) } }
                    Button(action: open) {
                        HStack(spacing: 8) {
                            Text(area.label ?? T("Bereich"))
                                .font(Typo.strong).foregroundStyle(area.isDone ? Palette.soft : Palette.ink)
                                .strikethrough(area.isDone, color: Palette.faint).multilineTextAlignment(.leading)
                            if area.isHigh && !area.isDone {
                                Text(T("Zuerst")).font(.pt(14, .heavy)).foregroundStyle(.white)
                                    .padding(.horizontal, 8).padding(.vertical, 3).background(Palette.live, in: Capsule())
                            }
                            Spacer(minLength: 0)
                        }
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(PressStyle())
                    PhotosPicker(selection: $pick, maxSelectionCount: 4, matching: .images) {
                        Group {
                            if busy { ProgressView() } else { Image(systemName: "camera.fill").font(.mark(14, .bold)).foregroundStyle(Palette.ink) }
                        }
                        .frame(width: 38, height: 38).background(Palette.fill, in: Circle())
                    }
                    .onChange(of: pick) { _, items in if !items.isEmpty { Task { await upload(items) } } }
                }
                if !area.photoList.isEmpty {
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 6) {
                            ForEach(area.photoList) { p in Button { show(p) } label: { TaskThumb(photo: p, size: 58) }.buttonStyle(PressStyle()) }
                        }
                    }
                    .padding(.leading, 44)
                }
                if isLead {
                    HStack(spacing: 8) {
                        Image(systemName: "text.bubble.fill").font(.mark(13, .regular)).foregroundStyle(Palette.faint)
                        TextField(T("Hinweis fürs Team …"), text: $hint, axis: .vertical)
                            .font(Typo.small).lineLimit(1...3).focused($focused).submitLabel(.done)
                            .onSubmit { save() }
                            .onChange(of: focused) { _, f in if !f { save() } }
                    }
                    .padding(.leading, 44)
                } else if let h = area.hint, !h.isEmpty, !area.isDone {
                    Label(h, systemImage: "text.bubble.fill").font(Typo.small).foregroundStyle(Palette.soft).padding(.leading, 44)
                }
            }
        }
        .onAppear { hint = area.hint ?? "" }
    }

    private func save() {
        let h = hint.trimmingCharacters(in: .whitespacesAndNewlines)
        guard h != (area.hint ?? "") else { return }
        Task { await TaskEdit.setHint(state, task: task, areaId: area.id, hint: h) }
    }

    private func upload(_ items: [PhotosPickerItem]) async {
        busy = true
        defer { busy = false; pick = [] }
        for item in items {
            guard let data = try? await item.loadTransferable(type: Data.self),
                  let url = PhotoEncoder.dataURL(from: data, maxSide: 1400, quality: 0.75) else { continue }
            do {
                let res: TaskResponse = try await state.api.request("PATCH", "api/tasks", body: [
                    "id": task.id, "action": "areaPhoto", "areaId": area.id, "photo": url, "kind": isLead ? "soll" : "kontrolle",
                ])
                if let t = res.task, let i = state.tasks.firstIndex(where: { $0.id == task.id }) { state.tasks[i] = t }
                Haptics.tap()
            } catch { state.notice = state.handle(error) }
        }
    }
}

// MARK: - Bereich (Blatt)

struct AreaDetailSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let taskId: String
    let areaId: String
    @State private var pick: [PhotosPickerItem] = []
    @State private var busy = false
    @State private var hintDraft = ""
    @State private var editingHint = false
    @State private var viewer: AreaPhoto?

    private var task: SchiftaTask? { state.tasks.first { $0.id == taskId } }
    private var area: TaskArea? { task?.areaList.first { $0.id == areaId } }
    private var isLead: Bool { state.lens == .admin }

    var body: some View {
        NavigationStack {
            ScrollView {
                if let task, let area {
                    VStack(alignment: .leading, spacing: 22) {
                        VStack(alignment: .leading, spacing: 6) {
                            if let site = task.siteName { Text(site).font(Typo.small.weight(.semibold)).foregroundStyle(Palette.soft) }
                            Text(area.label ?? T("Bereich")).font(Typo.largeTitle).foregroundStyle(Palette.ink)
                        }

                        if isLead {
                            Toggle(isOn: Binding(get: { area.isHigh }, set: { v in Task { await TaskEdit.setAreaPriority(state, task: task, areaId: area.id, high: v) } })) {
                                Label(T("Hohe Priorität – zuerst erledigen"), systemImage: "flag.fill").font(Typo.strong).foregroundStyle(Palette.ink)
                            }
                            .tint(Palette.live)
                        } else if area.isHigh {
                            Label(T("Hohe Priorität – zuerst erledigen"), systemImage: "flag.fill").font(Typo.strong).foregroundStyle(Palette.live)
                        }

                        VStack(alignment: .leading, spacing: 8) {
                            label(T("Hinweis"))
                            if editingHint {
                                TextField(T("z. B. Hinten rechts besonders gründlich"), text: $hintDraft, axis: .vertical).lineLimit(2...5).fieldStyle()
                                Button { Task { await TaskEdit.setHint(state, task: task, areaId: area.id, hint: hintDraft); editingHint = false } } label: {
                                    Text(T("Speichern")).font(Typo.strong).foregroundStyle(.white)
                                        .padding(.horizontal, 20).padding(.vertical, 11).background(Palette.live, in: Capsule())
                                }
                                .buttonStyle(PressStyle())
                            } else if let hint = area.hint, !hint.isEmpty {
                                Text(hint).font(Typo.body).foregroundStyle(Palette.ink)
                                if isLead { Button(T("Ändern")) { hintDraft = hint; editingHint = true }.font(Typo.strong).foregroundStyle(Palette.soft) }
                            } else if isLead {
                                Button { hintDraft = ""; editingHint = true } label: {
                                    Label(T("Hinweis hinzufügen"), systemImage: "plus").font(Typo.strong).foregroundStyle(Palette.ink)
                                        .padding(.horizontal, 16).padding(.vertical, 10).background(Palette.fill, in: Capsule())
                                }
                                .buttonStyle(PressStyle())
                            } else {
                                Text(T("Kein besonderer Hinweis.")).font(Typo.body).foregroundStyle(Palette.soft)
                            }
                        }

                        VStack(alignment: .leading, spacing: 10) {
                            label(T("Bilder"))
                            if !area.photoList.isEmpty {
                                LazyVGrid(columns: [GridItem(.adaptive(minimum: 100), spacing: 10)], spacing: 10) {
                                    ForEach(area.photoList) { p in
                                        Button { viewer = p } label: { TaskThumb(photo: p, size: 104) }.buttonStyle(PressStyle())
                                    }
                                }
                            }
                            PhotosPicker(selection: $pick, maxSelectionCount: 4, matching: .images) {
                                HStack(spacing: 8) {
                                    if busy { ProgressView() } else { Image(systemName: "camera.fill") }
                                    Text(isLead ? T("Bild hinzufügen (zeigt, wie es sein soll)") : T("Foto hinzufügen"))
                                }
                                .font(Typo.strong).foregroundStyle(Palette.ink)
                                .frame(maxWidth: .infinity, minHeight: 52).background(Palette.fill, in: Capsule())
                            }
                            .onChange(of: pick) { _, items in
                                guard !items.isEmpty else { return }
                                Task { await upload(items) }
                            }
                        }

                        Button { Task { await state.toggleArea(taskId: task.id, areaId: area.id) } } label: {
                            Label(area.isDone ? T("Wieder öffnen") : T("Als erledigt markieren"), systemImage: area.isDone ? "arrow.uturn.backward" : "checkmark")
                                .font(.pt(18, .heavy)).foregroundStyle(.white)
                                .frame(maxWidth: .infinity, minHeight: 56).background(Palette.live, in: Capsule())
                        }
                        .buttonStyle(PressStyle())
                    }
                    .padding(.horizontal, Metrics.pagePadding).padding(.top, 20).padding(.bottom, 30)
                }
            }
            .pageBackground()
            .toolbar { ToolbarItem(placement: .topBarTrailing) { Button { dismiss() } label: { HeadIcon("xmark") }.accessibilityLabel(T("Schließen")) } }
            .fullScreenCover(item: $viewer) { PhotoViewer(photo: $0) }
        }
    }

    private func label(_ t: String) -> some View {
        Text(t).font(.pt(14, .heavy)).textCase(.uppercase).foregroundStyle(Palette.faint)
    }

    private func upload(_ items: [PhotosPickerItem]) async {
        busy = true
        defer { busy = false; pick = [] }
        for item in items {
            guard let data = try? await item.loadTransferable(type: Data.self),
                  let url = PhotoEncoder.dataURL(from: data, maxSide: 1400, quality: 0.75) else { continue }
            do {
                let res: TaskResponse = try await state.api.request("PATCH", "api/tasks", body: [
                    "id": taskId, "action": "areaPhoto", "areaId": areaId, "photo": url, "kind": isLead ? "soll" : "kontrolle",
                ])
                if let t = res.task, let i = state.tasks.firstIndex(where: { $0.id == taskId }) { state.tasks[i] = t }
            } catch { state.notice = state.handle(error) }
        }
    }
}

// MARK: - Änderungen der Leitung

@MainActor
enum TaskEdit {
    private static func areaBody(_ task: SchiftaTask, change: (inout [String: Any], TaskArea) -> Void) -> [[String: Any]] {
        task.areaList.map { a in
            var d: [String: Any] = ["id": a.id, "label": a.label ?? "", "icon": a.icon ?? "check"]
            change(&d, a)
            return d
        }
    }

    private static func send(_ state: AppState, taskId: String, body: [String: Any]) async {
        var b = body; b["id"] = taskId; b["action"] = "update"
        do {
            let res: TaskResponse = try await state.api.request("PATCH", "api/tasks", body: b)
            if let t = res.task, let i = state.tasks.firstIndex(where: { $0.id == taskId }) { state.tasks[i] = t }
        } catch { state.notice = state.handle(error) }
    }

    static func setPriority(_ state: AppState, task: SchiftaTask, high: Bool) async {
        await send(state, taskId: task.id, body: ["priority": high ? "hoch" : "normal"])
    }

    static func setAreaPriority(_ state: AppState, task: SchiftaTask, areaId: String, high: Bool) async {
        let areas = areaBody(task) { d, a in if a.id == areaId { d["priority"] = high ? "hoch" : "normal" } }
        await send(state, taskId: task.id, body: ["areas": areas])
    }

    static func setHint(_ state: AppState, task: SchiftaTask, areaId: String, hint: String) async {
        let areas = areaBody(task) { d, a in if a.id == areaId { d["hint"] = hint } }
        await send(state, taskId: task.id, body: ["areas": areas])
    }
}
