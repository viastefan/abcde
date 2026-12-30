import SwiftUI

// Wenn etwas endet (Stefan, 30.12.2026, 05:17): ein Objekt wird beendet oder der Zugang einer Person.
// Erst die Vorschau (`POST api/company` mit `site.impact` / `member.impact`): was hängt daran? Dann die Wahl, was mit den
// geplanten Einsätzen geschieht: absagen oder verlegen. Gearbeitete Zeiten und Protokolle bleiben immer bei der Firma.
// Das Blatt beendet keinen Arbeitsvertrag: die Kündigung braucht ein unterschriebenes Blatt Papier, das steht dabei.

struct EndSheet: View {
    enum What { case site(id: String, name: String); case member(email: String, name: String) }

    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let what: What
    /// Kolleginnen und Kollegen, die Einsätze übernehmen können (nur bei einer Person).
    var heirs: [(email: String, name: String)] = []
    let done: () async -> Void

    private struct Person: Decodable, Hashable { var email: String; var name: String; var entries: Int? }
    private struct Impact: Decodable {
        var entries: Int; var people: [Person]?; var running: [Person]?; var from: String?; var to: String?; var clients: [String]?
    }
    private struct Preview: Decodable { var impact: Impact; var others: [String]? }
    private struct Ended: Decodable { var changed: Int? }

    @State private var impact: Impact?
    @State private var others: [String] = []
    @State private var move = false
    @State private var target = ""
    @State private var busy = false
    @State private var error: String?

    private var isSite: Bool { if case .site = what { return true }; return false }
    private var name: String { switch what { case .site(_, let n): return n; case .member(_, let n): return n } }
    private var running: [Person] { impact?.running ?? [] }
    private var count: Int { impact?.entries ?? 0 }
    /// Ziele zum Verlegen: andere Objekte oder andere Menschen.
    private struct Target: Identifiable { var id: String; var title: String }
    private var targets: [Target] {
        isSite ? others.map { Target(id: $0, title: $0) } : heirs.map { Target(id: $0.email, title: $0.name) }
    }
    private var ready: Bool { impact != nil && running.isEmpty && (!move || !target.isEmpty) }

    var body: some View {
        FormSheet(title: isSite ? T("Objekt beenden") : T("Zugang beenden"), button: isSite ? T("Objekt beenden") : T("Zugang beenden"), ready: ready, busy: busy, error: error, go: send) {
            Text(name).font(.pt(20, .bold)).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.7)

            if impact == nil, error == nil {
                Text(T("Einen Moment")).font(Typo.body).foregroundStyle(Palette.soft)
            } else if !running.isEmpty {
                note(T("%@ hat gerade eine Schicht laufen. Erst wenn sie beendet ist, geht es weiter.", running.map(\.name).joined(separator: ", ")), warn: true)
            } else if count == 0 {
                note(T("Es sind keine Einsätze mehr geplant."), warn: false)
            } else {
                VStack(alignment: .leading, spacing: 12) {
                    Text(count == 1 ? T("1 geplanter Einsatz hängt daran") : T("%d geplante Einsätze hängen daran", count)).font(Typo.strong).foregroundStyle(Palette.ink)
                    if isSite, let people = impact?.people, !people.isEmpty {
                        Text(people.map(\.name).joined(separator: ", ")).font(Typo.body).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
                    }
                    WrapRow(spacing: 8) {
                        PickChip(T("Absagen"), on: !move) { move = false }
                        if !targets.isEmpty { PickChip(T("Verlegen"), on: move) { move = true } }
                    }
                    if move {
                        Text(isSite ? T("An welches Objekt?") : T("Wer übernimmt?")).font(Typo.small).foregroundStyle(Palette.soft)
                        WrapRow(spacing: 8) {
                            ForEach(targets) { t in PickChip(t.title, on: target == t.id) { target = t.id } }
                        }
                    }
                }
            }

            note(T("Gearbeitete Zeiten und Protokolle bleiben bei der Firma."), warn: false)
            if !isSite {
                note(T("Das beendet nur den Zugang zur App. Eine Kündigung braucht ein unterschriebenes Blatt Papier."), warn: false)
            }
        }
        .task { await load() }
    }

    private func note(_ text: String, warn: Bool) -> some View {
        Text(text).font(Typo.body).foregroundStyle(warn ? Palette.danger : Palette.soft).fixedSize(horizontal: false, vertical: true)
            .frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal, 16).padding(.vertical, 12)
            .background(warn ? Palette.danger.opacity(0.10) : Palette.fill, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
    }

    private func load() async {
        var body: [String: Any]
        switch what {
        case .site(let id, _): body = ["action": "site.impact", "siteId": id]
        case .member(let email, _): body = ["action": "member.impact", "email": email]
        }
        do {
            let p: Preview = try await state.api.request("POST", "api/company", body: body)
            withAnimation(.schifta) { impact = p.impact; others = p.others ?? [] }
        } catch { self.error = state.handle(error) }
    }

    private func send() {
        guard !busy else { return }
        busy = true; error = nil
        var body: [String: Any]
        switch what {
        case .site(let id, _): body = ["action": "site.remove", "siteId": id]
        case .member(let email, _): body = ["action": "member.remove", "email": email]
        }
        let plan: [String: Any] = move ? ["mode": "move", "to": target] : ["mode": "cancel"]
        body["plan"] = plan
        let request = body
        Task {
            defer { busy = false }
            do {
                let _: Ended = try await state.api.request("POST", "api/company", body: request)
                Haptics.notify(.success)
                await state.refreshCompany()
                await state.refreshSchedule()
                await done()
                dismiss()
            } catch {
                Haptics.notify(.error)
                self.error = state.handle(error)
            }
        }
    }
}
