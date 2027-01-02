import SwiftUI

// Kontrolle eintragen (31.12.2026), wie im Browser (`InspectionsView.tsx`): Objekt wählen, je Raum „Passt" oder „Nacharbeiten".
// Die Räume kommen vom Objekt, in der Reihenfolge ihrer Priorität. Was nacharbeiten heißt, gibt die Leitung auf Wunsch gleich als
// Aufgabe weiter. Auftraggeber kontrollieren nur ihre eigenen Objekte, das regelt der Server (`GET/POST /api/inspections`).

/// Wie schmutzig es war: Kürzel des Servers und das Wort dazu.
enum InspectionLevel {
    static let all = ["leicht", "normal", "stark"]
    static func title(_ c: String) -> String {
        switch c {
        case "leicht": return T("Leicht verschmutzt")
        case "normal": return T("Verschmutzt")
        case "stark": return T("Stark verschmutzt")
        default: return c
        }
    }
}

struct InspectionNewSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let sites: [String]
    /// Leitung: darf Offenes als Aufgabe weitergeben.
    let lead: Bool

    private struct Room: Identifiable { let id = UUID(); var label: String; var ok: Bool?; var level: String? }
    private struct Areas: Decodable { var areas: [String]? }
    private struct Saved: Decodable { struct Made: Decodable { var name: String? }; var task: Made? }

    @State private var site = ""
    @State private var rooms: [Room] = []
    @State private var loading = false
    @State private var missed = false
    @State private var extra = ""
    @State private var note = ""
    @State private var photo: UIImage?
    @State private var follow = true
    @State private var busy = false
    @State private var error: String?

    private var left: Int { rooms.filter { $0.ok == nil }.count }
    private var bad: Int { rooms.filter { $0.ok == false }.count }
    private var ready: Bool { !site.isEmpty && !rooms.isEmpty && left == 0 }
    private var word: String { rooms.isEmpty || left == 0 ? T("Speichern") : left == 1 ? T("Noch 1 Raum") : T("Noch %d Räume", left) }

    var body: some View {
        FormSheet(title: T("Kontrolle"), button: word, ready: ready, busy: busy, error: error, go: save) {
            if sites.count > 1 { sitePick }
            else { Text(site).font(.pt(17, .semibold)).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.7).padding(.top, -14) }
            if loading { ProgressView().frame(maxWidth: .infinity, minHeight: 80) }
            else if missed { QuietButton(title: T("Räume noch einmal laden")) { Task { await fetch() } } }
            else if !site.isEmpty { roomList }
            if !rooms.isEmpty { extras }
        }
        .onAppear {
            guard site.isEmpty else { return }
            if let here = state.activeShift?.label, sites.contains(here) { site = here } else { site = sites.first ?? "" }
        }
        .task(id: site) { await fetch() }
        // In der Pille auf „Kontrollen" gesagt (NelloDesk, 02.01.2027): der Satz steht als Notiz da, ein genanntes Objekt ist gewählt.
        .nelloTake("kontrolle") { said in note = said; if let s = NelloDesk.site(in: said, sites) { site = s } }
    }

    private var sitePick: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                ForEach(sites, id: \.self) { s in
                    PickChip(title: s, on: site == s, go: { site = s }) { SitePhotoBadge(name: s, size: 28).padding(.leading, -8) }
                }
            }
            .padding(.horizontal, 24)
        }
        .padding(.horizontal, -24)
    }

    private var roomList: some View {
        VStack(alignment: .leading, spacing: 10) {
            ForEach($rooms) { $r in roomRow($r) }
            HStack(spacing: 8) {
                TextField(T("Weiterer Raum"), text: $extra).submitLabel(.done).onSubmit(add).fieldStyle()
                if !extra.trimmingCharacters(in: .whitespaces).isEmpty {
                    Button(action: add) {
                        Image(systemName: "plus").font(.mark(18, .bold)).foregroundStyle(Palette.ink).frame(width: 50, height: 50).background(Palette.fill, in: Circle())
                    }
                    .buttonStyle(PressStyle()).accessibilityLabel(T("Hinzufügen"))
                }
            }
            if left > 0, !rooms.isEmpty {
                QuietButton(title: left == rooms.count ? T("Alles passt") : T("Rest passt")) {
                    withAnimation(.schifta) { for i in rooms.indices where rooms[i].ok == nil { rooms[i].ok = true } }
                }
            }
        }
    }

    private func roomRow(_ r: Binding<Room>) -> some View {
        let room = r.wrappedValue
        return VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 10) {
                Text(room.label).font(.pt(15, .semibold)).foregroundStyle(Palette.ink).lineLimit(2).frame(maxWidth: .infinity, alignment: .leading)
                judge("checkmark", T("Passt"), on: room.ok == true, tone: Palette.calm) { r.wrappedValue.ok = room.ok == true ? nil : true; r.wrappedValue.level = nil }
                judge("xmark", T("Nacharbeiten"), on: room.ok == false, tone: Palette.danger) { r.wrappedValue.ok = room.ok == false ? nil : false; r.wrappedValue.level = nil }
            }
            if room.ok == false {
                WrapRow(spacing: 8) {
                    ForEach(InspectionLevel.all, id: \.self) { c in
                        PickChip(InspectionLevel.title(c), on: room.level == c) { r.wrappedValue.level = room.level == c ? nil : c }
                    }
                }
                .transition(.opacity)
            }
        }
        .padding(.leading, 16).padding(.trailing, 10).padding(.vertical, 10)
        .background(Palette.fill, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
        .accessibilityElement(children: .contain).accessibilityLabel(room.label)
    }

    private func judge(_ symbol: String, _ title: String, on: Bool, tone: Color, _ go: @escaping () -> Void) -> some View {
        Button { Haptics.select(); withAnimation(.schifta) { go() } } label: {
            Image(systemName: symbol).font(.mark(15, .heavy)).foregroundStyle(on ? Color.white : Palette.soft)
                .frame(width: 40, height: 40).background(on ? tone : Palette.ink.opacity(0.06), in: Circle())
        }
        .buttonStyle(PressStyle()).accessibilityLabel(title).accessibilityAddTraits(on ? .isSelected : [])
    }

    private var extras: some View {
        VStack(alignment: .leading, spacing: 16) {
            TextField(T("Notiz, wenn etwas auffällt"), text: $note, axis: .vertical).lineLimit(2...8).fieldStyle()
            PhotoPickCard(image: $photo, label: T("Foto hinzufügen"))
            if lead, bad > 0 {
                Toggle(isOn: $follow) {
                    VStack(alignment: .leading, spacing: 1) {
                        Text(T("Als Aufgabe weitergeben")).font(.pt(15, .semibold)).foregroundStyle(Palette.ink)
                        Text(T("Geht an die Person, die zuletzt dort war.")).font(.pt(14, .medium)).foregroundStyle(Palette.soft)
                    }
                }
                .tint(Palette.switchOn).transition(.opacity)
            }
        }
    }

    private func add() {
        let name = extra.trimmingCharacters(in: .whitespaces)
        guard !name.isEmpty else { return }
        withAnimation(.schifta) { rooms.append(Room(label: name)); extra = "" }
    }

    /// Räume des Objekts holen. Beim Wechsel fängt die Kontrolle neu an.
    private func fetch() async {
        guard !site.isEmpty else { return }
        loading = true; missed = false; rooms = []; error = nil
        do {
            let r: Areas = try await state.api.get("api/inspections", query: ["areas": site])
            withAnimation(.schifta) { rooms = (r.areas ?? []).map { Room(label: $0) } }
        } catch {
            guard !(error is CancellationError) else { return }
            missed = true
            self.error = state.handle(error)
        }
        loading = false
    }

    private func save() {
        guard ready, !busy else { return }
        busy = true; error = nil
        var body: [String: Any] = ["site": site, "areas": rooms.map { r -> [String: Any] in
            var d: [String: Any] = ["label": r.label, "done": r.ok == true]
            if r.ok == false, let level = r.level { d["condition"] = level }
            return d
        }]
        let text = note.trimmingCharacters(in: .whitespacesAndNewlines)
        if !text.isEmpty { body["note"] = text }
        if let photo {
            guard let url = PhotoEncoder.dataURL(from: photo, maxSide: 1280, quality: 0.75) else { error = T("Das Foto ließ sich nicht speichern."); busy = false; return }
            body["photo"] = url
        }
        if lead, bad > 0, follow { body["followUp"] = true }
        let payload = body
        Task {
            do {
                let r: Saved = try await state.api.request("POST", "api/inspections", body: payload)
                Haptics.notify(.success)
                dismiss()
                state.notice = r.task?.name.map { T("Gespeichert. %@ hat die Aufgabe bekommen.", $0) } ?? T("Kontrolle gespeichert.")
                if r.task != nil { await state.refreshTasks() }
            } catch { self.error = state.handle(error); Haptics.notify(.error) }
            busy = false
        }
    }
}
