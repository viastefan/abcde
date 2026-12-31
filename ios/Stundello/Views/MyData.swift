import SwiftUI

/// Was Stundello über mich gespeichert hat (Prüfung 31.12.2026, 7.11: gab es nur im Browser). Zahlen je Art, wann der Standort dabei
/// ist und wer was sieht. `GET /api/privacy?all=1`; ein älterer Server schickt nur die ersten Zahlen, dann fehlen die anderen Zeilen.
private struct MyData: Decodable {
    struct Account: Decodable { var email: String?; var createdAt: String? }
    struct Counts: Decodable { var shifts: Int?; var tasks: Int?; var notifications: Int?; var pushDevices: Int? }
    struct More: Decodable { var schedule: Int?; var absences: Int?; var orders: Int?; var forms: Int?; var chat: Int?; var staff: Bool? }
    var account: Account?
    var counts: Counts?
    var more: More?
    var aiConsentAt: String?
}

struct MyDataPage: View {
    @EnvironmentObject private var state: AppState
    @State private var data: MyData?
    @State private var loaded = false
    @State private var failed = false
    @State private var exporting = false
    @State private var file: SharedFile?

    private struct Kind: Identifiable { let symbol: String; let title: String; let count: Int; var id: String { title } }
    /// Nur was es wirklich gibt.
    private var kinds: [Kind] {
        let c = data?.counts, m = data?.more
        let all: [Kind] = [
            Kind(symbol: "clock", title: T("Schichten"), count: c?.shifts ?? 0),
            Kind(symbol: "calendar", title: T("Einsätze im Plan"), count: m?.schedule ?? 0),
            Kind(symbol: "checklist", title: T("Aufgaben"), count: c?.tasks ?? 0),
            Kind(symbol: "airplane", title: T("Abwesenheiten"), count: m?.absences ?? 0),
            Kind(symbol: "bubble.left", title: T("Chat-Nachrichten"), count: m?.chat ?? 0),
            Kind(symbol: "bell", title: T("Mitteilungen"), count: c?.notifications ?? 0),
            Kind(symbol: "shippingbox", title: T("Material-Bestellungen"), count: m?.orders ?? 0),
            Kind(symbol: "list.clipboard", title: T("Formulare"), count: m?.forms ?? 0),
        ]
        return all.filter { $0.count > 0 }
    }
    private var total: Int { kinds.reduce(0) { $0 + $1.count } }

    var body: some View {
        AreaShell(title: T("Gespeicherte Daten"), loaded: loaded, isEmpty: data == nil, failed: failed, icon: "i3d-dokumente",
                  emptyTitle: T("Gerade nichts da"), emptyText: "", onRefresh: load) {
            head
            if !kinds.isEmpty { counts }
            place
            who
            take
        }
        .task { await load() }
        .sheet(item: $file) { f in ShareSheet(items: [f.url]) }
    }

    private var head: some View {
        GlowHead(icon: "dokumente") {
            VStack(alignment: .leading, spacing: 1) {
                Text(T("Über dich gespeichert")).font(.pt(15, .medium)).foregroundStyle(Palette.soft)
                Text(total, format: .number).font(.fixed(36, .heavy)).tracking(-1).lineLimit(1).minimumScaleFactor(0.7)
                Text(since).font(.pt(15, .medium)).foregroundStyle(Palette.soft)
            }
            .padding(.trailing, 76)
        }
        .accessibilityElement(children: .combine)
    }
    private var since: String {
        guard let d = ISODate.parse(data?.account?.createdAt) else { return T("Einträge") }
        return T("Einträge seit %@", Fmt.date(d))
    }

    private var counts: some View {
        VStack(spacing: 0) {
            ForEach(kinds) { k in line(k.symbol, k.title) { Text(k.count, format: .number).font(Typo.row).foregroundStyle(Palette.soft) } }
        }
        .padding(.vertical, 6).cardGround()
    }

    /// Wann der Standort dabei ist. Dieselben Momente, die der Server wirklich speichert.
    private var place: some View {
        VStack(alignment: .leading, spacing: Metrics.headingGap) {
            SectionTitle(text: T("Standort")).padding(.top, 18)
            VStack(spacing: 0) {
                line("location", T("Nur in einzelnen Momenten"), T("Start, Pause, Ende, Fotos, Notizen, Rundgang")) { EmptyView() }
                line("location.slash", T("Nie im Hintergrund"), T("Live nur, wenn du zustimmst")) { EmptyView() }
            }
            .padding(.vertical, 6).cardGround()
        }
    }

    private var who: some View {
        VStack(alignment: .leading, spacing: Metrics.headingGap) {
            SectionTitle(text: T("Wer sieht was?")).padding(.top, 18)
            VStack(spacing: 0) {
                if state.company?.company != nil, state.lens != .client {
                    line("clock", T("Zeiten und Abwesenheiten"), T("Du und deine Leitung")) { EmptyView() }
                    line("lock", T("Lohn und Versicherung"), T("Verschlüsselt, du und deine Leitung")) { EmptyView() }
                }
                NavigationLink { NelloModelPage() } label: {
                    line("checkmark.shield", T("Sprachmodell"), consent) { EmptyView() }
                }
                .buttonStyle(PressStyle())
            }
            .padding(.vertical, 6).cardGround()
        }
    }
    private var consent: String {
        guard let d = ISODate.parse(data?.aiConsentAt) else { return T("Aus, Nello antwortet mit festen Regeln") }
        return T("Erlaubt seit %@", Fmt.date(d))
    }

    private var take: some View {
        VStack(alignment: .leading, spacing: 0) {
            Button { export() } label: {
                line("square.and.arrow.up", T("Als Datei laden"), nil) { if exporting { ProgressView().tint(Palette.ink) } }
            }
            .buttonStyle(PressStyle()).disabled(exporting)
            Link(destination: AppConfig.privacyURL) { line("hand.raised", T("Datenschutz lesen"), nil) { EmptyView() } }.buttonStyle(PressStyle())
        }
        .padding(.vertical, 6).cardGround().padding(.top, 18)
    }

    private func line<V: View>(_ symbol: String, _ title: String, _ sub: String? = nil, @ViewBuilder _ value: () -> V) -> some View {
        HStack(spacing: 10) {
            Image(systemName: symbol).font(.mark(18, .regular)).foregroundStyle(Palette.ink).frame(width: 27, height: 27).accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 1) {
                Text(title).font(Typo.row).foregroundStyle(Palette.ink)
                if let sub { Text(sub).font(Typo.rowSmall).foregroundStyle(Palette.soft) }
            }
            .multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
            Spacer(minLength: 8)
            value()
        }
        .padding(.horizontal, 20).padding(.vertical, 11).frame(minHeight: 50).contentShape(Rectangle())
        .accessibilityElement(children: .combine)
    }

    private func load() async {
        do { data = try await state.api.get("api/privacy", query: ["all": "1"]); failed = false }
        catch { failed = data == nil && !(error is CancellationError); state.handle(error) }
        loaded = true
    }

    private func export() {
        guard !exporting else { return }
        exporting = true; Haptics.tap()
        Task {
            defer { exporting = false }
            do { file = SharedFile(url: try await state.api.download("POST", "api/privacy", body: ["action": "export"], fallbackName: "stundello-meine-daten.json")) }
            catch { state.notice = state.handle(error) }
        }
    }
}
