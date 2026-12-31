import SwiftUI

/// „Vor Ort" für Mitarbeiter (wie im Web, 14.12.2026): was zu tun ist, WLAN,
/// Zugang, Parken, Alarm, Material, Ansprechperson — plus die Übergabe-
/// Notizen der Kolleginnen und Kollegen am selben Objekt.
/// Quelle: `GET api/objects?hints=<Objekt>` und `api/handover`.
struct SiteBriefingCard: View {
    @EnvironmentObject private var state: AppState
    let site: String

    private struct HintsResponse: Decodable { var hints: Hints? }
    private struct Hints: Decodable {
        var access: String?
        var alarmHint: String?
        var materials: String?
        var todo: String?
        var wifiName: String?
        var wifiPassword: String?
        var parking: String?
        var onSite: String?
    }
    private struct NotesResponse: Decodable { var notes: [Note] }
    private struct Note: Decodable, Identifiable {
        var id: String
        var authorName: String
        var authorEmail: String?
        var text: String
        var at: String
    }

    @State private var hints: Hints?
    @State private var notes: [Note] = []
    @State private var allowed = false
    @State private var draft = ""
    @State private var sending = false
    @State private var copied = false
    @State private var message: String?

    private func rows(_ h: Hints) -> [(String, String)] {
        [(T("Zugang"), h.access), (T("Parken"), h.parking), (T("Alarm"), h.alarmHint), (T("Material"), h.materials), (T("Vor Ort"), h.onSite)]
            .compactMap { key, value in
                guard let value, !value.isEmpty else { return nil }
                return (key, value)
            }
    }

    var body: some View {
        Group {
            if allowed {
                Card(padding: 20) {
                    VStack(alignment: .leading, spacing: 14) {
                        Text("\(Text(T("Vor Ort bei %@.", site) + " ").foregroundStyle(Palette.ink))\(Text(T("Das solltest du wissen.")).foregroundStyle(Palette.soft))")
                            .font(.pt(22, .heavy))
                            .fixedSize(horizontal: false, vertical: true)

                        if let todo = hints?.todo, !todo.isEmpty {
                            block(title: T("Zu tun"), text: todo)
                        }

                        if let name = hints?.wifiName, !name.isEmpty {
                            HStack(spacing: 12) {
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(T("WLAN")).font(Typo.small).foregroundStyle(Palette.soft)
                                    Text(name).font(Typo.strong).foregroundStyle(Palette.ink)
                                    if let pw = hints?.wifiPassword, !pw.isEmpty {
                                        Text(pw).font(Typo.strong).foregroundStyle(Palette.ink).textMenu(pw)
                                    }
                                }
                                Spacer(minLength: 0)
                                if let pw = hints?.wifiPassword, !pw.isEmpty {
                                    Button {
                                        UIPasteboard.general.string = pw
                                        copied = true
                                        Task {
                                            try? await Task.sleep(nanoseconds: 1_800_000_000)
                                            copied = false
                                        }
                                    } label: {
                                        Text(copied ? T("Kopiert") : T("Kopieren"))
                                            .font(.pt(15, .bold))
                                            .foregroundStyle(Palette.smallKeyGlyph)
                                            .padding(.horizontal, 16)
                                            .frame(height: 40)
                                            .background(Palette.smallKey, in: Capsule())
                                    }
                                    .buttonStyle(PressStyle())
                                }
                            }
                            .padding(16)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .background(Palette.fill, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
                        }

                        if let h = hints {
                            ForEach(rows(h), id: \.0) { row in
                                HStack(alignment: .top, spacing: 12) {
                                    Text(row.0).font(Typo.small).foregroundStyle(Palette.soft).frame(width: 78, alignment: .leading)
                                    Text(row.1).font(Typo.strong).foregroundStyle(Palette.ink).frame(maxWidth: .infinity, alignment: .leading)
                                }
                            }
                        }

                        Text(T("Übergabe an die anderen")).font(Typo.small).foregroundStyle(Palette.soft).padding(.top, 4)
                        if notes.isEmpty {
                            Text(T("Noch nichts. Schreib kurz auf, was die Kollegen hier wissen sollten."))
                                .font(Typo.small).foregroundStyle(Palette.soft)
                        } else {
                            ForEach(notes.prefix(5)) { note in
                                HStack(alignment: .top, spacing: 10) {
                                    Avatar(name: note.authorName, size: 34, email: note.authorEmail)
                                    VStack(alignment: .leading, spacing: 1) {
                                        HStack(spacing: 8) {
                                            Text(Who.short(note.authorName, note.authorEmail, among: []))
                                                .font(.pt(15, .bold)).foregroundStyle(Palette.ink)
                                            Text(whenText(note.at)).font(Typo.small).foregroundStyle(Palette.soft)
                                        }
                                        Text(note.text).font(Typo.body).foregroundStyle(Palette.ink).textMenu(note.text)
                                    }
                                }
                            }
                        }

                        HStack(alignment: .bottom, spacing: 8) {
                            TextField(T("z. B. Seife im Bad ist alle"), text: $draft, axis: .vertical)
                                .lineLimit(2...8)
                                .fieldStyle()
                            Button {
                                Task { await send() }
                            } label: {
                                Image(systemName: "arrow.up")
                                    .font(.mark(17, .bold))
                                    .foregroundStyle(draft.trimmingCharacters(in: .whitespaces).count < 2 ? Palette.ink : Palette.startGlyph)
                                    .frame(width: 48, height: 48)
                                    .background(draft.trimmingCharacters(in: .whitespaces).count < 2 ? Palette.fill : Palette.startKey, in: Circle())
                                    .opacity(draft.trimmingCharacters(in: .whitespaces).count < 2 || sending ? 0.4 : 1)
                            }
                            .buttonStyle(PressStyle())
                            .disabled(draft.trimmingCharacters(in: .whitespaces).count < 2 || sending)
                            .accessibilityLabel(T("Senden"))
                        }
                        if let message {
                            Text(message).font(Typo.small).foregroundStyle(Palette.danger)
                        }
                    }
                }
            }
        }
        .task(id: site) { await load() }
    }

    private func block(title: String, text: String) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(title).font(Typo.small).foregroundStyle(Palette.soft)
            Text(text).font(Typo.strong).foregroundStyle(Palette.ink)
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Palette.fill, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
    }

    private func whenText(_ iso: String) -> String {
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        let date = f.date(from: iso) ?? ISO8601DateFormatter().date(from: iso)
        guard let date else { return "" }
        let out = DateFormatter()
        out.locale = Locale(identifier: L10n.shared.localeIdentifier)
        let today = Calendar.current.isDateInToday(date)
        out.dateFormat = today ? "HH:mm" : "d. MMM, HH:mm"
        return (today ? T("Heute") + ", " : "") + out.string(from: date)
    }

    private func load() async {
        if let res: HintsResponse = try? await state.api.get("api/objects", query: ["hints": site]) { hints = res.hints }
        if let res: NotesResponse = try? await state.api.get("api/handover", query: ["site": site]) {
            notes = res.notes
            allowed = true
        } else {
            allowed = false
        }
    }

    private func send() async {
        let text = draft.trimmingCharacters(in: .whitespaces)
        guard text.count >= 2, !sending else { return }
        sending = true
        message = nil
        do {
            _ = try await state.api.raw("POST", "api/handover", body: ["site": site, "text": text])
            draft = ""
            await load()
        } catch {
            message = (error as? LocalizedError)?.errorDescription ?? T("Das hat nicht geklappt.")
        }
        sending = false
    }
}
