import QuickLook
import SwiftUI

/// Schichtprotokolle (Stefan, 31.12.2026, 02:39): jede beendete Schicht hat ein Protokoll mit Zertifikat als PDF
/// (`GET api/shifts/protocol?id=…[&email=…]`). Die Leitung sieht die Schichten des Teams, alle anderen die eigenen.
/// Ein Tipp lädt die PDF und zeigt sie; von dort lässt sie sich sichern und teilen.
struct ShiftProtocols: View {
    @EnvironmentObject private var state: AppState
    @State private var team: [Line] = []
    @State private var loading: String?
    /// Erst wenn wirklich geladen wurde, heißt leer auch leer.
    @State private var ready = false
    @State private var failed = false
    @State private var pdf: URL?
    @State private var problem: String?

    struct Line: Decodable, Identifiable {
        var id: String
        var userEmail: String?
        var userName: String?
        var startAt: String
        var endAt: String?
        var label: String?
        var start: Date? { ISODate.parse(startAt) }
    }
    private struct Times: Decodable { var times: LossyList<Line>? }
    private struct Month: Identifiable { let id: String; let title: String; let lines: [Line] }

    private var isLead: Bool { state.lens == .admin }

    private var lines: [Line] {
        let own = state.shifts.filter { $0.isDone }.map { Line(id: $0.id, userEmail: nil, userName: nil, startAt: $0.startAt, endAt: $0.endAt, label: $0.label) }
        let all = isLead && !team.isEmpty ? team.filter { $0.endAt != nil } : own
        return all.sorted { $0.startAt > $1.startAt }
    }

    private var months: [Month] {
        var out: [Month] = []
        for line in lines.prefix(120) {
            let key = String(line.startAt.prefix(7))
            if let last = out.last, last.id == key {
                out[out.count - 1] = Month(id: key, title: last.title, lines: last.lines + [line])
            } else {
                out.append(Month(id: key, title: line.start.map { Fmt.month($0) } ?? key, lines: [line]))
            }
        }
        return out
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 20) {
            if let problem {
                Text(problem).font(Typo.strong).foregroundStyle(Palette.danger).fixedSize(horizontal: false, vertical: true)
                    .padding(14).frame(maxWidth: .infinity, alignment: .leading)
                    .background(Palette.danger.opacity(0.1), in: RoundedRectangle(cornerRadius: 18, style: .continuous))
            }
            if months.isEmpty, failed {
                EmptyState(symbol: "wifi.slash", title: T("Gerade nicht erreichbar"), text: T("Zieh nach unten, um es noch einmal zu versuchen."))
            } else if months.isEmpty, !ready {
                SkeletonCards(count: 3, height: 90)
            } else if months.isEmpty {
                HStack(spacing: 14) {
                    SunkIcon(name: "dokumente", size: 44)
                    Text(T("Nach deiner ersten Schicht liegt hier das Protokoll.")).font(Typo.body).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
                    Spacer(minLength: 0)
                }
                .padding(16).cardGround(26)
            }
            ForEach(months) { month in
                VStack(alignment: .leading, spacing: Metrics.headingGap) {
                    Text(month.title).sectionHead()
                    VStack(spacing: 0) { ForEach(month.lines) { row($0) } }
                        .padding(.vertical, 6).cardGround(26).environment(\.onCard, true)
                }
            }
        }
        .quickLookPreview($pdf)
        .task { await load() }
    }

    private func row(_ line: Line) -> some View {
        let place = (line.label ?? "").trimmingCharacters(in: .whitespaces)
        let who = line.userName.map { Who.shown($0, line.userEmail) }
        let span = Fmt.time(iso: line.startAt) + " – " + Fmt.time(iso: line.endAt)
        return Button { open(line) } label: {
            HStack(spacing: 14) {
                VStack(spacing: -2) {
                    Text(line.start.map { $0.formatted(.dateTime.weekday(.short)) } ?? "").font(.pt(14, .medium)).foregroundStyle(Palette.soft)
                    Text(line.start.map { $0.formatted(.dateTime.day()) } ?? "").font(.pt(20, .heavy)).tracking(-0.4).foregroundStyle(Palette.ink)
                }
                .frame(width: 34)
                VStack(alignment: .leading, spacing: 2) {
                    Text(place.isEmpty ? T("Ohne Objekt") : place).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1)
                    Text([span, who].compactMap { $0 }.joined(separator: " · ")).font(.pt(14, .medium)).foregroundStyle(Palette.soft).lineLimit(2).multilineTextAlignment(.leading)
                }
                Spacer(minLength: 8)
                Group {
                    if loading == line.id { ProgressView().tint(Palette.ink) } else { Image(systemName: "arrow.down.doc").font(.mark(16, .semibold)).foregroundStyle(Palette.ink) }
                }
                .frame(width: 40, height: 40).background(Palette.fill, in: Circle())
            }
            .padding(.horizontal, 14).frame(minHeight: 62).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle()).disabled(loading != nil)
        .accessibilityLabel(T("Protokoll laden") + ", " + (place.isEmpty ? T("Ohne Objekt") : place))
    }

    private func open(_ line: Line) {
        guard loading == nil else { return }
        Haptics.tap()
        loading = line.id
        problem = nil
        Task {
            defer { loading = nil }
            let got = await ProtocolFile.load(state, id: line.id, email: line.userEmail, day: String(line.startAt.prefix(10)))
            if let url = got.url { pdf = url } else { withAnimation(.schifta) { problem = got.problem } }
        }
    }

    private func load() async {
        await state.refreshShifts()
        guard isLead else { ready = true; return }
        do {
            let r: Times = try await state.api.get("api/admin/times")
            team = r.times?.items ?? []; failed = false
        } catch is CancellationError { return }
        catch { failed = true }
        ready = true
    }
}

/// Lädt das Protokoll einer Schicht. Gibt die Datei zurück oder den Satz, warum es nicht ging.
enum ProtocolFile {
    @MainActor static func load(_ state: AppState, id: String, email: String?, day: String) async -> (url: URL?, problem: String?) {
        var query = ["id": id]
        if let mail = email, mail.lowercased() != (state.me?.email ?? "").lowercased() { query["email"] = mail }
        do {
            let url = try await state.api.download("GET", "api/shifts/protocol", query: query, fallbackName: "schichtprotokoll-\(day).pdf")
            return (url, nil)
        } catch APIError.http(let code) where code == 404 || code == 405 {
            // Der Server kennt den Weg noch nicht (vor dem nächsten Live-Stand).
            return (nil, T("Das Protokoll gibt es mit dem nächsten Stand des Servers."))
        } catch {
            let text = state.handle(error)
            return (nil, text.isEmpty ? T("Hat nicht geklappt. Tippe noch einmal.") : text)
        }
    }
}

/// Eine Taste, die das Protokoll einer Schicht lädt und zeigt (auf „Heute" nach Feierabend und in der Zeile der Schicht).
/// Das Aussehen bestimmt, wer sie einsetzt; `busy` ist wahr, solange geladen wird.
struct ProtocolKey<Face: View>: View {
    @EnvironmentObject private var state: AppState
    let id: String
    var email: String? = nil
    var day: String = ""
    @ViewBuilder let face: (Bool) -> Face
    @State private var busy = false
    @State private var pdf: URL?

    var body: some View {
        Button {
            guard !busy else { return }
            Haptics.tap()
            busy = true
            Task {
                let got = await ProtocolFile.load(state, id: id, email: email, day: day)
                busy = false
                if let url = got.url { pdf = url } else if let text = got.problem { state.notice = text }
            }
        } label: { face(busy) }
        .buttonStyle(PressStyle()).disabled(busy)
        .quickLookPreview($pdf)
        .accessibilityLabel(T("Protokoll laden"))
    }
}
