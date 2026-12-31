import QuickLook
import SwiftUI

/// „Bevor es losgeht" (Stefan, 30.12.2026, J3): Wer eine Einladung angenommen hat, bestätigt hier seine Anstellung, liest den Vertrag und
/// unterschreibt mit dem Finger. Die Leitung bekommt Bescheid und das PDF, beides steht im Protokoll.
/// Eine Abfrage für alles: `GET api/employment` nennt das Angebot und die offenen Verträge der Person. Nichts davon wird auf dem Gerät gemerkt.
struct StartPapers: Decodable, Equatable {
    struct Terms: Decodable, Equatable {
        var status: String; var hourlyRate: Double; var kind: String?; var hoursPerWeek: Double?; var startDate: String?
    }
    struct Paper: Decodable, Equatable, Identifiable {
        var id: String; var title: String
        /// Nur auf Papier gültig (befristet, Kündigung).
        var papier: Bool?
        var luecken: Bool?
        var unterschrieben: Bool?
        /// Hier ist die Person selbst dran.
        var mine: Bool { papier != true && unterschrieben != true }
    }
    var role: String?
    var name: String?
    var companyName: String?
    var employment: Terms?
    var vertraege: LossyList<Paper>?
    /// Ein Vertrag gilt schon: hier unterschrieben oder von der Leitung eingetragen.
    var fertig: Bool?

    var offer: Terms? { employment?.status == "angeboten" ? employment : nil }
    var papers: [Paper] { vertraege?.items ?? [] }
    /// Die Leitung hat noch gar nichts geschickt.
    var empty: Bool { fertig != true && employment == nil && papers.isEmpty }
    /// So vieles wartet auf die Person.
    var open: Int { (offer == nil ? 0 : 1) + papers.filter(\.mine).count }
}

/// Ein Stand für „Heute" und das Blatt. Fragt höchstens alle fünf Minuten, nach eigenen Schritten sofort.
@MainActor final class StartPapersStore: ObservableObject {
    static let shared = StartPapersStore()
    @Published private(set) var data: StartPapers?
    @Published private(set) var failed = false
    private var asked = Date.distantPast
    private var who = ""

    func load(_ state: AppState, force: Bool = false) async {
        let key = (state.me?.email ?? "") + "|" + (state.company?.company?.id ?? "")
        if key != who { who = key; data = nil; asked = .distantPast }
        guard state.lens == .worker, state.company?.company != nil else { data = nil; return }
        guard force || Date().timeIntervalSince(asked) > 300 else { return }
        asked = Date()
        do {
            let r: StartPapers = try await state.api.get("api/employment")
            guard key == who else { return }
            withAnimation(.schifta) { data = r.role == "member" ? r : nil }
            failed = false
        } catch {
            asked = .distantPast
            if !(error is CancellationError) { failed = true }
        }
    }
}

/// Karte auf „Heute", solange etwas zu unterschreiben ist.
struct BeforeStartCard: View {
    @EnvironmentObject private var state: AppState
    @ObservedObject private var store = StartPapersStore.shared
    @State private var open = false

    var body: some View {
        VStack(spacing: 0) {
            if let d = store.data, d.open > 0 {
                Button { Haptics.tap(); open = true } label: {
                    HStack(spacing: 14) {
                        Image("i3d-vertrag").resizable().scaledToFit().frame(width: 44, height: 44).accessibilityHidden(true)
                        VStack(alignment: .leading, spacing: 1) {
                            Text(T("Bevor es losgeht")).font(Typo.strong).foregroundStyle(Palette.ink)
                            Text(d.open == 1 ? T("1 Unterschrift fehlt") : T("%d Unterschriften fehlen", d.open)).font(Typo.small).foregroundStyle(Palette.soft)
                        }
                        Spacer(minLength: 0)
                    }
                    .padding(16).cardGround().contentShape(Rectangle())
                }
                .buttonStyle(PressStyle()).padding(.bottom, 14).transition(.opacity)
            }
        }
        .task(id: state.company?.company?.id) { await store.load(state) }
        .sheet(isPresented: $open) { BeforeStartSheet().schiftaSheet() }
    }
}

/// Dasselbe als Blatt: nach dem Beitritt, aus „Heute" und aus der Mitteilung. Griff und Glas (`schiftaSheet`) setzt, wer es zeigt.
struct BeforeStartSheet: View {
    @ObservedObject private var store = StartPapersStore.shared
    private var height: CGFloat { 270 + CGFloat((store.data?.offer == nil ? 0 : 1) + (store.data?.papers.count ?? 0)) * 84 }
    var body: some View {
        BeforeStartView().presentationDetents([.height(min(height, 640)), .large])
    }
}

struct BeforeStartView: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    @ObservedObject private var store = StartPapersStore.shared
    @State private var step: Step?
    /// Nach dem Schließen des Schritts in den Chat, falls etwas nicht stimmt.
    @State private var asking = false
    private enum Step: Identifiable, Equatable { case terms, paper(String); var id: String { if case .paper(let p) = self { return p }; return "terms" } }

    private var data: StartPapers? { store.data }
    private var next: Step? { data?.offer != nil ? .terms : data?.papers.first(where: \.mine).map { Step.paper($0.id) } }

    var body: some View {
        FootScroll {
            VStack(alignment: .leading, spacing: 18) {
                if let d = data { content(d) }
                else if store.failed { LoadFailed { Task { await store.load(state, force: true) } }.padding(.top, 20) }
                else { SkeletonCards(count: 2, height: 76) }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 20).padding(.bottom, 12)
        } foot: {
            if let n = next {
                BigButton(title: n == .terms ? T("Anstellung ansehen") : T("Vertrag lesen"), busy: false) { Haptics.tap(); step = n }
            } else if let d = data {
                if d.empty { BigButton(title: T("Leitung fragen"), busy: false) { Haptics.tap(); dismiss(); state.openChat() } }
                else { BigButton(title: T("Fertig"), busy: false) { dismiss() } }
            }
        }
        .pageBackground()
        .task { await store.load(state, force: true) }
        .sheet(item: $step, onDismiss: closed) { s in
            switch s {
            case .terms: if let o = data?.offer { StartTermsSheet(offer: o, name: data?.name ?? state.me?.name ?? "") { asking = true } }
            case .paper(let id): AgreementSheet(id: id).presentationDetents([.large]).schiftaSheet()
            }
        }
    }

    private func closed() {
        if asking { asking = false; dismiss(); state.openChat(); return }
        Task { await store.load(state, force: true) }
    }

    @ViewBuilder private func content(_ d: StartPapers) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(headline(d).0).sheetTitle()
            Text(headline(d).1).font(Typo.body).foregroundStyle(Palette.soft)
                .fixedSize(horizontal: false, vertical: true)
        }
        if d.employment != nil || !d.papers.isEmpty {
            VStack(spacing: 10) {
                if let e = d.employment {
                    if d.offer != nil {
                        Button { Haptics.tap(); step = .terms } label: { row(T("Deine Anstellung"), terms(e), done: false) }.buttonStyle(PressStyle())
                    } else { row(T("Deine Anstellung"), terms(e), done: true) }
                }
                ForEach(d.papers) { p in
                    Button { Haptics.tap(); step = .paper(p.id) } label: { row(p.title, line(p), done: p.unterschrieben == true) }.buttonStyle(PressStyle())
                }
            }
        }
    }

    private func headline(_ d: StartPapers) -> (String, String) {
        if d.open > 0 { return (T("Bevor es losgeht"), T("%@ braucht noch deine Unterschrift.", d.companyName ?? "")) }
        if d.fertig == true { return (T("Alles unterschrieben"), T("Du kannst loslegen.")) }
        if d.papers.contains(where: { $0.unterschrieben == true }) { return (T("Du hast unterschrieben"), T("Jetzt ist deine Leitung dran.")) }
        if d.empty { return (T("Noch kein Vertrag da"), T("Deine Leitung schickt ihn dir in die App.")) }
        return (T("Bevor es losgeht"), T("Unterschreibt den Vertrag auf Papier."))
    }

    private func terms(_ e: StartPapers.Terms) -> String { T(e.kind ?? "") + ", " + T("%@ je Stunde", Money.eur(e.hourlyRate)) }
    private func line(_ p: StartPapers.Paper) -> String {
        if p.papier == true { return T("Unterschreibt ihr auf Papier") }
        if p.unterschrieben == true { return T("Jetzt ist deine Leitung dran.") }
        return p.luecken == true ? T("Erst Angaben ergänzen") : T("Lesen und unterschreiben")
    }

    private func row(_ title: String, _ sub: String, done: Bool) -> some View {
        HStack(spacing: 14) {
            VStack(alignment: .leading, spacing: 2) {
                Text(title).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(2)
                Text(sub).font(Typo.small).foregroundStyle(Palette.soft)
            }
            .multilineTextAlignment(.leading)
            Spacer(minLength: 8)
            if done { Image(systemName: "checkmark").font(.mark(17, .bold)).foregroundStyle(Palette.good).accessibilityLabel(T("Unterschrieben")) }
        }
        .padding(.horizontal, 18).padding(.vertical, 14).frame(minHeight: 72).cardGround(22).contentShape(Rectangle())
        .accessibilityElement(children: .combine)
    }
}

/// Die Anstellung lesen, dann mit dem Finger unterschreiben (`POST api/employment`, `sign`).
private struct StartTermsSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let offer: StartPapers.Terms
    let name: String
    /// Etwas stimmt nicht: das Blatt schließt, der Chat öffnet sich.
    let ask: () -> Void
    @State private var signing = false
    @State private var strokes: [[CGPoint]] = []
    @State private var busy = false
    @State private var error: String?
    private struct Ok: Decodable { var ok: Bool? }

    private var rows: [(String, String)] {
        var r = [(T("Art"), T(offer.kind ?? "")), (T("Stundenlohn"), Money.eur(offer.hourlyRate))]
        if let h = offer.hoursPerWeek { r.append((T("Stunden je Woche"), h.formatted())) }
        if let s = offer.startDate { r.append((T("Beginn"), Say.day(s))) }
        return r
    }

    var body: some View {
        FootScroll {
            VStack(alignment: .leading, spacing: 18) {
                Button {
                    Haptics.tap(); error = nil
                    if signing { withAnimation(.schifta) { signing = false; strokes = [] } } else { dismiss() }
                } label: { HeadDisc("chevron.left") }
                    .buttonStyle(.plain).accessibilityLabel(T("Zurück"))
                Text(signing ? T("Deine Unterschrift") : T("Deine Anstellung")).sheetTitle()
                if signing { pad } else { facts }
                if let error {
                    Text(error).font(.pt(15, .semibold)).foregroundStyle(Palette.danger).frame(maxWidth: .infinity, alignment: .leading).padding(16)
                        .background(Palette.danger.opacity(0.1), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 8).padding(.bottom, 12)
        } foot: {
            if signing {
                BigButton(title: T("Fertig"), busy: busy) { send() }.disabled(SignaturePadView.length(strokes) < 40)
            } else {
                BigButton(title: T("Unterschreiben"), busy: false) { Haptics.tap(); withAnimation(.schifta) { signing = true } }
                QuietButton(title: T("Stimmt nicht")) { Haptics.tap(); ask(); dismiss() }
            }
        }
        .scrollDisabled(signing)
        .pageBackground()
        .interactiveDismissDisabled(signing || busy)
        .presentationDetents([.height(560), .large]).schiftaSheet()
    }

    private var facts: some View {
        VStack(alignment: .leading, spacing: 14) {
            VStack(spacing: 0) {
                ForEach(rows, id: \.0) { r in
                    HStack(alignment: .firstTextBaseline, spacing: 14) {
                        Text(r.0).font(Typo.body).foregroundStyle(Palette.soft)
                        Spacer(minLength: 0)
                        Text(r.1).font(Typo.strong).foregroundStyle(Palette.ink).multilineTextAlignment(.trailing)
                    }
                    .padding(.horizontal, 20).padding(.vertical, 11).accessibilityElement(children: .combine)
                }
            }
            .padding(.vertical, 6).cardGround(24)
            Text(T("Danach kann deinen Lohn niemand mehr ohne dich ändern.")).font(Typo.body).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
        }
    }

    private var pad: some View {
        VStack(alignment: .trailing, spacing: 10) {
            SignaturePadView(strokes: $strokes).frame(height: 220)
            Button { Haptics.tap(); strokes = [] } label: {
                Text(T("Neu")).font(Typo.strong).foregroundStyle(Palette.ink).padding(.horizontal, 22).frame(minHeight: 44).background(Palette.fill, in: Capsule())
            }
            .buttonStyle(PressStyle()).disabled(strokes.isEmpty).opacity(strokes.isEmpty ? 0.45 : 1)
        }
    }

    private func send() {
        guard !busy else { return }
        busy = true; error = nil
        let body: [String: Any] = ["action": "sign", "name": name, "image": SignaturePadView.png(strokes)]
        Task {
            defer { busy = false }
            do {
                let _: Ok = try await state.api.request("POST", "api/employment", body: body)
                Haptics.notify(.success)
                dismiss()
            } catch { self.error = state.handle(error); Haptics.notify(.error) }
        }
    }
}

/// Für die Leitung, aus der Mitteilung „… hat unterschrieben": die Verträge dieser Person als PDF (`GET api/archiv/nachweise`).
struct SignedPapersSheet: View {
    @EnvironmentObject private var state: AppState
    let email: String
    @State private var data: Answer?
    @State private var failed = false
    @State private var busy = ""
    @State private var file: URL?
    private struct Answer: Decodable {
        struct Who: Decodable { var name: String? }
        struct Item: Decodable, Identifiable { var id: String; var art: String; var titel: String; var datum: String }
        var person: Who?
        var nachweise: LossyList<Item>?
        var contracts: [Item] { (nachweise?.items ?? []).filter { $0.art == "vertrag" || $0.art == "papiervertrag" } }
    }

    var body: some View {
        FootScroll {
            VStack(alignment: .leading, spacing: 18) {
                if let d = data {
                    HStack(spacing: 14) {
                        Avatar(name: d.person?.name ?? email, size: 52, email: email, opens: false, live: false)
                        Text(d.person?.name ?? email).sheetTitle().lineLimit(1).minimumScaleFactor(0.8)
                    }
                    if d.contracts.isEmpty { Text(T("Noch kein Vertrag da")).font(Typo.body).foregroundStyle(Palette.soft) }
                    VStack(spacing: 10) { ForEach(d.contracts) { row($0) } }
                } else if failed { LoadFailed { Task { await load() } }.padding(.top, 20) }
                else { SkeletonCards(count: 2, height: 76) }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 20).padding(.bottom, 12)
        } foot: { EmptyView() }
        .pageBackground()
        .quickLookPreview($file)
        .task { await load() }
        .presentationDetents([.height(min(640, 200 + CGFloat(max(1, data?.contracts.count ?? 2)) * 84)), .large])
    }

    private func row(_ n: Answer.Item) -> some View {
        Button { open(n) } label: {
            HStack(spacing: 14) {
                PdfGlyph(tone: Color(hex: 0x1F7AF0)).overlay { if busy == n.id { ProgressView() } }
                VStack(alignment: .leading, spacing: 2) {
                    Text(n.titel).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(2).multilineTextAlignment(.leading)
                    Text(Fmt.stamp(iso: n.datum)).font(Typo.small).foregroundStyle(Palette.soft)
                }
                Spacer(minLength: 0)
            }
            .padding(14).cardGround(22).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle()).disabled(!busy.isEmpty)
    }

    private func open(_ n: Answer.Item) {
        Haptics.tap(); busy = n.id
        Task {
            defer { busy = "" }
            do { file = try await state.api.download("GET", "api/archiv/nachweise", query: ["person": email, "id": n.id], fallbackName: "vertrag.pdf") } catch { state.notice = state.handle(error) }
        }
    }

    private func load() async {
        do { data = try await state.api.get("api/archiv/nachweise", query: ["person": email]); failed = false }
        catch { if !(error is CancellationError) { failed = data == nil; state.handle(error) } }
    }
}
