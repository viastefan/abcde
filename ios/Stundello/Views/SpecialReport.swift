import SwiftUI

// MARK: - Besonderes melden (Stefan, 17.12.2026)
// Während der Schicht etwas Auffälliges melden: Dreck, Kot auf dem Boden, Schaden, Gefahr, Fund.
// Text, Foto und/oder kurzes Video. Die Meldung hängt an der laufenden Schicht und am Objekt,
// die Leitung bekommt sofort eine Nachricht (`POST /api/notes`, Art `besonderheit`).

struct SpecialReportSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let shift: Shift
    @State private var topic = "verschmutzung"
    @State private var text = ""
    @State private var photo: UIImage?
    @State private var video: ChatDraftFile?
    @State private var progress: Double?
    @State private var busy = false
    @State private var error: String?
    private struct Ok: Decodable {}

    private static let topics: [(id: String, title: String, symbol: String)] = [
        ("verschmutzung", "Verschmutzung", "drop.fill"),
        ("schaden", "Schaden", "wrench.and.screwdriver.fill"),
        ("gefahr", "Gefahr", "exclamationmark.triangle.fill"),
        ("fund", "Fund", "magnifyingglass"),
        ("sonstiges", "Sonstiges", "ellipsis"),
    ]

    var body: some View {
        FormSheet(title: T("Besonderes melden"), button: T("An die Leitung melden"),
                  ready: video != nil || photo != nil || !text.trimmingCharacters(in: .whitespaces).isEmpty,
                  busy: busy, error: error, go: send) {
            if let site = shift.label, !site.isEmpty {
                Text(T("Wird an deine Schicht bei %@ gehängt.", site)).font(Typo.body).foregroundStyle(Palette.soft)
            }
            WrapRow(spacing: 8) {
                ForEach(Self.topics, id: \.id) { t in
                    PickChip(title: T(t.title), on: topic == t.id, go: { topic = t.id }) {
                        Image(systemName: t.symbol).font(.mark(13, .bold)).padding(.leading, -2)
                    }
                }
            }
            FormHero(hint: T("Was ist dir aufgefallen? Zum Beispiel: Kot auf dem Boden im Flur"), text: $text)
            DefectVideoPick(video: $video, busy: busy, progress: progress)
            if video == nil { PhotoPickCard(image: $photo, label: T("Foto aufnehmen")) }
        }
    }

    private func send() {
        guard !busy else { return }
        busy = true; error = nil; progress = nil
        var ref: [String: Any] = ["type": "schicht", "id": shift.id]
        let waits = shift.isLocal
        if let l = shift.label, !l.isEmpty { ref["label"] = l; ref["siteName"] = l }
        var base: [String: Any] = ["kind": "besonderheit", "topic": topic, "text": text, "ref": ref]
        if let photo, let url = PhotoEncoder.dataURL(from: photo, maxSide: 1400, quality: 0.78) { base["photo"] = url }
        let clip = video
        let start = base, info = ref
        Task {
            defer { busy = false; progress = nil }
            do {
                var body = start
                // Ohne Netz begonnen: erst die Schicht nachreichen, dann hängt die Meldung an der richtigen.
                if waits {
                    await state.sendWaiting()
                    if let own = state.activeShift, !own.isLocal { body["ref"] = info.merging(["id": own.id]) { _, new in new } }
                }
                if let clip {
                    progress = 0
                    let up = try await ChatFiles.upload(clip, to: "besonderes", path: "api/devices/video", extra: ["mark": "note"], api: state.api) { progress = $0 }
                    body["videoId"] = up.id
                }
                let _: Ok = try await state.api.request("POST", "api/notes", body: body)
                Haptics.notify(.success)
                state.notice = T("Gemeldet. Die Leitung weiß Bescheid.")
                dismiss()
            } catch { self.error = state.handle(error); Haptics.notify(.error) }
        }
    }
}
