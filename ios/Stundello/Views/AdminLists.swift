import QuickLook
import SwiftUI

// MARK: - Gemeinsame Hülle für native Bereichs-Listen

struct AreaShell<Content: View>: View {
    let title: String
    var loaded: Bool
    var isEmpty: Bool
    /// Laden ging schief und es gibt nichts Gemerktes: dann nie so tun, als wäre es leer.
    var failed = false
    var emptyTitle: String
    var emptyText: String
    /// Unten am Daumen auf der leeren Seite, zum Beispiel eine schnelle Auswahl.
    var emptyMore: AnyView? = nil
    /// Was man von der leeren Seite aus tun kann, steht groß neben Nello.
    var ways: [NelloWay] = []
    var onRefresh: () async -> Void
    @ViewBuilder var content: () -> Content

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                if !loaded { SkeletonCards(count: 3, height: 96) }
                else if isEmpty, failed { LoadFailed { Task { await onRefresh() } }.containerRelativeFrame(.vertical, alignment: .center) { h, _ in h * 0.8 } }
                else if isEmpty { empty }
                else { content() }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 8).padding(.bottom, 40)
        }
        .pageBackground()
        .pageTitle(title)
        .refreshable { await onRefresh() }
    }

    /// Leere Seite: nur Nello in der Mitte, daneben was man tun kann (Stefan, 31.12.2026, 22:55).
    private var empty: some View {
        VStack(spacing: 0) {
            Spacer(minLength: 24)
            NelloEmpty(title: emptyTitle, text: emptyText, ways: ways)
            Spacer(minLength: 24)
            if let emptyMore { emptyMore }
        }
        .frame(maxWidth: .infinity)
        // Senkrecht mittig im sichtbaren Bereich (Regel, Stefan, 30.12.2026, 21:15: „das jetzt ist zu hoch"): die Fläche füllt die
        // Seite bis auf die Ränder, Nello steht in ihrer Mitte. Vorher war sie nur 80 % hoch, die Mitte saß zu weit oben.
        .containerRelativeFrame(.vertical, alignment: .center) { h, _ in emptyMore == nil ? max(320, h - 56) : max(380, h - 24) }
    }
}

private func pill(_ t: String, _ c: Color) -> some View {
    Text(t).font(.pt(14, .heavy)).foregroundStyle(c).padding(.horizontal, 10).padding(.vertical, 5).background(c.opacity(0.14), in: Capsule())
}

private func dateText(_ s: String?) -> String? {
    guard let s, !s.isEmpty else { return nil }
    if let d = Fmt.date(fromDayKey: String(s.prefix(10))) { return Fmt.dayShort(d) }
    return s
}

// MARK: - Verträge (`GET /api/contracts`)

struct ContractItem: Decodable, Identifiable, Equatable {
    var id: String
    var client: String?
    var hourlyRate: Double?
    var startDate: String?
    var endDate: String?
    var site: String?
    var service: String?
    var billing: String?
    var monthlyFee: Double?
    var hoursPerMonth: Double?
    var rhythm: String?
    var noticeMonths: Double?
    var contactName: String?
    var contactEmail: String?
    var status: String?
}
struct ContractsResponse: Decodable { var contracts: LossyList<ContractItem>? }

struct ContractsNativeView: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.openURL) private var openURL
    @State private var items: [ContractItem] = []
    @State private var loaded = false
    @State private var failed = false
    @State private var signs: AgreementsResponse?
    @State private var signId: String?
    @State private var ask = ""
    @State private var open: String?

    private static let services = ["unterhalt": "Unterhaltsreinigung", "glas": "Glasreinigung", "grund": "Grundreinigung", "bau": "Bauendreinigung", "treppenhaus": "Treppenhaus", "sonder": "Sonderreinigung"]

    var body: some View {
        AreaShell(title: T("Verträge"), loaded: loaded, isEmpty: items.isEmpty && (signs?.agreements?.items ?? []).isEmpty, failed: failed, emptyTitle: T("Noch keine Verträge"), emptyText: "", ways: AgreementsHost.ways($ask, scanFirst: false), onRefresh: load) {
            if let list = signs?.agreements?.items, !list.isEmpty { AgreementsList(items: list) { signId = $0 }; if !items.isEmpty { SectionTitle(text: T("Laufende Verträge")).padding(.top, 18) } }
            if !items.isEmpty { head }
            ForEach(items) { c in contract(c) }
        }
        .modifier(AgreementsHost(res: $signs, openId: $signId, ask: $ask))
        .task { if let c = state.api.cached(ContractsResponse.self, key: "contracts") { items = c.contracts?.items ?? []; loaded = true }; await load() }
    }

    /// Was ein Vertrag im Monat bringt: die Pauschale oder Stunden mal Satz.
    private func monthly(_ c: ContractItem) -> Double { c.billing == "pauschal" ? c.monthlyFee ?? 0 : (c.hourlyRate ?? 0) * (c.hoursPerMonth ?? 0) }
    private var running: [ContractItem] { items.filter { !["gekuendigt", "beendet", "entwurf"].contains($0.status ?? "") } }

    /// Oben die eine Zahl, die zählt: was alle laufenden Verträge zusammen im Monat bringen (Stefan, 26.12.2026, 13:14: „viel neuer, cleaner").
    private var head: some View {
        GlowHead(icon: "dokumente", tone: PageTone.contracts) {
            VStack(alignment: .leading, spacing: 1) {
                Text(T("Im Monat")).font(.pt(15, .medium)).opacity(0.85)
                Text(Money.eur(running.reduce(0) { $0 + monthly($1) })).font(.fixed(36, .heavy)).tracking(-1).lineLimit(1).minimumScaleFactor(0.7)
                Text(running.count == 1 ? T("1 laufender Vertrag") : T("%d laufende Verträge", running.count)).font(.pt(15, .medium)).opacity(0.85)
            }
        }
    }

    /// Eine Zeile je Vertrag: Objekt, Leistung und Preis. Ein Tipp öffnet Umfang, Laufzeit, Frist und Ansprechperson.
    private func contract(_ c: ContractItem) -> some View {
        let on = open == c.id, name = c.client ?? c.site ?? ""
        let service = c.service.flatMap { Self.services[$0] } ?? ""
        let place = (c.site ?? "").lowercased() == name.lowercased() ? "" : c.site ?? ""
        return VStack(alignment: .leading, spacing: 0) {
            Button { Haptics.tap(); withAnimation(.schifta) { open = on ? nil : c.id } } label: {
                HStack(spacing: 14) {
                    SitePhotoBadge(name: c.site ?? name, size: 50)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(name).font(Typo.strong).foregroundStyle(Palette.ink)
                        Text([place, service].filter { !$0.isEmpty }.joined(separator: ", ")).font(Typo.small).foregroundStyle(Palette.soft)
                        switch c.status {
                        case "gekuendigt": Text(T("Gekündigt")).font(.pt(14, .semibold)).foregroundStyle(Palette.danger)
                        case "beendet": Text(T("Beendet")).font(.pt(14, .semibold)).foregroundStyle(Palette.faint)
                        case "entwurf": Text(T("Entwurf")).font(.pt(14, .semibold)).foregroundStyle(Palette.faint)
                        default: EmptyView()
                        }
                    }
                    .lineLimit(1)
                    Spacer(minLength: 4)
                    VStack(alignment: .trailing, spacing: 2) {
                        Text(c.billing == "pauschal" ? Money.eur(c.monthlyFee) : Money.eur(c.hourlyRate)).font(Typo.strong).foregroundStyle(Palette.ink)
                        Text(c.billing == "pauschal" ? T("im Monat") : T("pro Stunde")).font(.pt(14, .medium)).foregroundStyle(Palette.soft)
                    }
                    .lineLimit(1).fixedSize()
                }
                .padding(14).contentShape(Rectangle())
            }
            .buttonStyle(PressStyle()).accessibilityAddTraits(on ? .isSelected : [])
            if on { details(c).padding(.horizontal, 14).padding(.bottom, 14).transition(.opacity) }
        }
        .clipped()
        .cardGround(26)
    }

    private func details(_ c: ContractItem) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 8) {
                if let h = c.hoursPerMonth { fact(String(format: "%g", h).replacingOccurrences(of: ".", with: ",") + " " + T("Std."), T("im Monat")) }
                if let r = c.rhythm, !r.isEmpty { fact(r, T("Turnus")) }
                if let n = c.noticeMonths { fact(Int(n) == 1 ? T("1 Monat") : T("%d Monate", Int(n)), T("Frist")) }
            }
            if let s = day(c.startDate) {
                HStack(spacing: 8) {
                    Text(T("Laufzeit")).foregroundStyle(Palette.soft)
                    Spacer(minLength: 8)
                    Text(day(c.endDate).map { s + " – " + $0 } ?? T("seit %@", s)).foregroundStyle(Palette.ink)
                }
                .font(Typo.small).lineLimit(1).padding(.horizontal, 4).frame(minHeight: 30)
            }
            if let name = c.contactName, !name.isEmpty {
                HStack(spacing: 10) {
                    Avatar(name: name, size: 34, email: c.contactEmail)
                    Text(name).font(.pt(15, .semibold)).foregroundStyle(Palette.ink).lineLimit(1)
                    Spacer(minLength: 0)
                    if let mail = c.contactEmail, let url = URL(string: "mailto:\(mail)") {
                        Button { Haptics.tap(); openURL(url) } label: {
                            Text(T("E-Mail")).font(.pt(15, .semibold)).foregroundStyle(Palette.smallKeyGlyph).padding(.horizontal, 14).frame(height: 36).background(Palette.smallKey, in: Capsule())
                        }
                        .buttonStyle(PressStyle())
                    }
                }
            }
        }
    }

    /// Verträge laufen über Jahre: hier gehört das Jahr dazu.
    private func day(_ s: String?) -> String? {
        guard let s, !s.isEmpty else { return nil }
        return Fmt.date(fromDayKey: String(s.prefix(10))).map { Fmt.date($0) } ?? s
    }

    private func fact(_ v: String, _ l: String) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(v).font(.pt(15, .semibold)).foregroundStyle(Palette.ink).minimumScaleFactor(0.8)
            Text(l).font(.pt(14, .medium)).foregroundStyle(Palette.soft)
        }
        .lineLimit(1).padding(.horizontal, 12).padding(.vertical, 9).frame(maxWidth: .infinity, alignment: .leading)
        .background(Palette.fill, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
    }

    private func load() async {
        do { let r: ContractsResponse = try await state.api.get("api/contracts", cacheKey: "contracts"); items = r.contracts?.items ?? []; failed = false } catch { failed = !(error is CancellationError); state.handle(error) }
        loaded = true
    }
}

// MARK: - Rechnungen (`GET /api/invoices`)

struct InvoiceItemRow: Decodable, Equatable { var description: String?; var hours: Double?; var amount: Double? }
struct InvoiceRow: Decodable, Identifiable, Equatable {
    var id: String
    var number: String?
    var client: String?
    var periodFrom: String?
    var periodTo: String?
    var items: [InvoiceItemRow]?
    var totalNet: Double?
    var totalGross: Double?
    var status: String?
    var dueDate: String?
    var sentAt: String?
}
struct InvoicesResponse: Decodable { var invoices: LossyList<InvoiceRow>? }

struct InvoicesNativeView: View {
    @EnvironmentObject private var state: AppState
    @State private var items: [InvoiceRow] = []
    @State private var loaded = false
    @State private var failed = false
    @State private var open: String?

    private var openSum: Double { items.filter { $0.status == "open" }.reduce(0) { $0 + ($1.totalGross ?? 0) } }
    private var paidSum: Double { items.filter { $0.status == "paid" }.reduce(0) { $0 + ($1.totalGross ?? 0) } }

    var body: some View {
        AreaShell(title: T("Rechnungen"), loaded: loaded, isEmpty: items.isEmpty, failed: failed, emptyTitle: T("Noch keine Rechnungen"), emptyText: T("Rechnungen entstehen aus den erfassten Zeiten und Verträgen."), onRefresh: load) {
            // Neu (Stefan, 26.12.2026, 23:07: „geht auf jeden Fall schöner"): oben groß, was noch kommt, mit einem Balken, wie viel davon schon
            // bezahlt ist. Darunter je Rechnung das Objekt mit Bild, der Betrag und in einem Satz, wie es steht.
            summary
            VStack(spacing: 10) { ForEach(items) { invoice($0) } }
        }
        .task { if let c = state.api.cached(InvoicesResponse.self, key: "invoices") { items = c.invoices?.items ?? []; loaded = true }; await load() }
    }

    private var summary: some View {
        let all = openSum + paidSum, share = all > 0 ? paidSum / all : 0, n = items.filter { $0.status == "open" }.count
        return VStack(alignment: .leading, spacing: 20) {
            VStack(alignment: .leading, spacing: 2) {
                Text(n == 0 ? T("Alles bezahlt") : n == 1 ? T("1 Rechnung offen") : T("%d Rechnungen offen", n)).font(.pt(17, .medium)).foregroundStyle(Palette.soft)
                Text(Money.eur(n == 0 ? paidSum : openSum)).font(.fixed(42, .bold)).tracking(-1.6).monospacedDigit().foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.7).contentTransition(.numericText())
            }
            VStack(alignment: .leading, spacing: 10) {
                GeometryReader { g in
                    ZStack(alignment: .leading) {
                        Capsule().fill(Palette.fill)
                        Capsule().fill(Palette.calm).frame(width: share > 0 ? max(10, g.size.width * share) : 0)
                    }
                }
                .frame(height: 10)
                Text(T("%@ von %@ bezahlt", Money.eur(paidSum), Money.eur(all))).font(.pt(15, .medium)).monospacedDigit().foregroundStyle(Palette.soft)
            }
        }
        .padding(22).frame(maxWidth: .infinity, alignment: .leading).cardGround(30)
        .accessibilityElement(children: .combine)
    }

    private func invoice(_ inv: InvoiceRow) -> some View {
        let late = inv.status == "open" ? days(inv.dueDate) : nil, on = open == inv.id
        let overdue = (late ?? 0) < 0
        let stand: String = {
            switch inv.status {
            case "paid": return T("Bezahlt")
            case "open":
                guard let late else { return T("Offen") }
                return late < 0 ? (late == -1 ? T("1 Tag überfällig") : T("%d Tage überfällig", -late)) : late == 0 ? T("Heute fällig") : late == 1 ? T("Morgen fällig") : T("Fällig in %d Tagen", late)
            default: return T("Entwurf")
            }
        }()
        return Button { Haptics.tap(); withAnimation(.schifta) { open = on ? nil : inv.id } } label: {
            VStack(alignment: .leading, spacing: 16) {
                HStack(spacing: 14) {
                    SitePhotoBadge(name: inv.client ?? "", size: 50)
                    VStack(alignment: .leading, spacing: 2) {
                        Text((inv.client ?? "").isEmpty ? inv.number ?? "" : inv.client ?? "").font(Typo.strong).foregroundStyle(Palette.ink)
                        Text(stand).font(.pt(15, .medium)).foregroundStyle(overdue ? Palette.danger : inv.status == "open" ? Palette.ink : Palette.soft)
                    }
                    .lineLimit(1).minimumScaleFactor(0.85)
                    Spacer(minLength: 8)
                    Text(Money.eur(inv.totalGross)).font(.pt(17, .semibold)).monospacedDigit().foregroundStyle(inv.status == "paid" ? Palette.soft : Palette.ink).lineLimit(1).fixedSize()
                }
                if on {
                    VStack(spacing: 10) {
                        ForEach(Array((inv.items ?? []).enumerated()), id: \.offset) { _, it in part(it.description ?? "", Money.eur(it.amount)) }
                        part(T("Netto"), Money.eur(inv.totalNet))
                        if let a = dateText(inv.periodFrom), let b = dateText(inv.periodTo) { part(T("Zeitraum"), a + " – " + b) }
                        if let d = dateText(inv.dueDate) { part(T("Zahlungsziel"), d) }
                        if let n = inv.number, !n.isEmpty { part(T("Nummer"), n) }
                    }
                    .padding(.leading, 64).transition(.opacity)
                }
            }
            .padding(14).padding(.trailing, 6).frame(maxWidth: .infinity, alignment: .leading).cardGround(26).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle()).accessibilityHint(T("Einzelheiten"))
    }

    private func part(_ a: String, _ b: String) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: 12) {
            Text(a).font(.pt(15, .medium)).foregroundStyle(Palette.soft).lineLimit(2).multilineTextAlignment(.leading)
            Spacer(minLength: 8)
            Text(b).font(.pt(15, .semibold)).monospacedDigit().foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.85).layoutPriority(1)
        }
    }

    /// Tage bis zum Zahlungsziel, negativ heißt überfällig.
    private func days(_ iso: String?) -> Int? {
        guard let d = Fmt.date(fromDayKey: iso.map { String($0.prefix(10)) }) else { return nil }
        return Calendar.current.dateComponents([.day], from: Calendar.current.startOfDay(for: Date()), to: d).day
    }

    private func load() async {
        do { let r: InvoicesResponse = try await state.api.get("api/invoices", cacheKey: "invoices"); items = r.invoices?.items ?? []; failed = false } catch { failed = !(error is CancellationError); state.handle(error) }
        loaded = true
    }
}

// Material (`GET/POST/PATCH /api/materials`) steht seit 02.01.2027 in `MaterialNative.swift`.

// MARK: - Dokumente (`GET /api/documents`)

struct DocRow: Decodable, Identifiable, Equatable {
    var id: String
    var title: String?
    var fileName: String?
    var fileUrl: String?
    var sizeBytes: Double?
    var siteName: String?
    var visibility: String?
    /// Persönliches Dokument dieser Person.
    var ownerEmail: String?
    var uploadedByName: String?
    var createdAt: String?
}
struct DocsResponse: Decodable { var documents: LossyList<DocRow>? }

struct DocumentsNativeView: View {
    @EnvironmentObject private var state: AppState
    @State private var file: URL?
    /// Wird gerade geladen: große Dateien brauchen einen Moment, vorher sah man davon nichts und tippte zweimal.
    @State private var items: [DocRow] = []
    @State private var signs: AgreementsResponse?
    @State private var signId: String?
    @State private var ask = ""
    @State private var loaded = false
    @State private var failed = false
    @State private var loading: String?
    @State private var sharing: ShareFile?
    @State private var dropping: DocRow?
    private struct Ok: Decodable {}

    var body: some View {
        AreaShell(title: T("Dokumente"), loaded: loaded, isEmpty: items.isEmpty && (signs?.agreements?.items ?? []).isEmpty, failed: failed, emptyTitle: T("Noch keine Dokumente"), emptyText: "", ways: AgreementsHost.ways($ask, scanFirst: true), onRefresh: load) {
            if let list = signs?.agreements?.items, !list.isEmpty { AgreementsList(items: list) { signId = $0 }; if !items.isEmpty { SectionTitle(text: T("Dokumente")).padding(.top, 18) } }
            ForEach(items) { d in
                Button { open(d) } label: {
                    Card(padding: 16) {
                        HStack(spacing: 14) {
                            // Zeichen frei, ohne farbige Kachel dahinter (AGENTS.md, „Weiß, ohne Farbe").
                            Image(systemName: SiteFiles.symbol(d.fileName ?? "")).font(.mark(22, .semibold)).foregroundStyle(Palette.ink).frame(width: 34)
                            VStack(alignment: .leading, spacing: 3) {
                                Text(d.title ?? d.fileName ?? "").font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(2).multilineTextAlignment(.leading)
                                Text([owner(d), d.siteName, d.sizeBytes.map { ByteCountFormatter.string(fromByteCount: Int64($0), countStyle: .file) }, dateText(d.createdAt)].compactMap { $0 }.joined(separator: ", ")).font(Typo.small).foregroundStyle(Palette.soft)
                            }
                            Spacer(minLength: 0)
                            if loading == d.id { ProgressView() } else { Image(systemName: "arrow.up.right").font(.mark(13, .bold)).foregroundStyle(Palette.faint) }
                        }
                    }
                }
                .buttonStyle(PressStyle()).disabled(loading != nil)
                .contextMenu { menu(d) }
            }
        }
        .quickLookPreview($file)
        .sheet(item: $sharing) { ShareSheet(items: [$0.url]).presentationDetents([.medium, .large]) }
        .confirmationDialog(T("Dokument löschen?"), isPresented: Binding(get: { dropping != nil }, set: { if !$0 { dropping = nil } }), titleVisibility: .visible) {
            if let d = dropping { Button(T("Löschen"), role: .destructive) { change(d, ["action": "delete"]) } }
            Button(T("Abbrechen"), role: .cancel) {}
        } message: { Text(T("Das lässt sich nicht zurückholen.")) }
        .modifier(AgreementsHost(res: $signs, openId: $signId, ask: $ask, filed: load))
        .task { await load() }
    }
    /// Bei persönlichen Dokumenten steht, wem sie gehören.
    private func owner(_ d: DocRow) -> String? {
        guard let mail = d.ownerEmail, mail != state.me?.email.lowercased() else { return nil }
        return state.company?.members?.items.first { $0.id == mail }?.displayName
    }
    /// Lange drücken: teilen; die Leitung gibt frei und löscht. Persönliches bleibt bei der Person und der Leitung (prüft auch der Server).
    @ViewBuilder private func menu(_ d: DocRow) -> some View {
        Button { open(d) } label: { Label(T("Ansehen"), systemImage: "doc.text.magnifyingglass") }
        Button { open(d, share: true) } label: { Label(T("Teilen"), systemImage: "square.and.arrow.up") }
        if state.lens == .admin {
            if d.ownerEmail == nil {
                let team = d.visibility != "lead"
                Button { change(d, ["action": "visibility", "visibility": team ? "lead" : "team"]) } label: {
                    Label(team ? T("Nur für die Leitung") : T("Für das Team freigeben"), systemImage: team ? "lock" : "person.2")
                }
            }
            Button(role: .destructive) { dropping = d } label: { Label(T("Löschen"), systemImage: "trash") }
        }
    }
    private func change(_ d: DocRow, _ body: [String: Any]) {
        let b = body.merging(["id": d.id]) { a, _ in a }
        Task {
            do { let _: Ok = try await state.api.request("PATCH", "api/documents", body: b); Haptics.notify(.success); await load() }
            catch { state.notice = state.handle(error) }
        }
    }
    private func open(_ d: DocRow, share: Bool = false) {
        guard loading == nil else { return }
        loading = d.id
        Task {
            defer { loading = nil }
            do {
                let url = try await SiteFiles.open(d.id, name: d.fileName ?? d.title ?? "", api: state.api)
                if share { sharing = ShareFile(url: url) } else { file = url }
            } catch { state.notice = state.handle(error) }
        }
    }
    private func load() async {
        do { let r: DocsResponse = try await state.api.get("api/documents"); items = r.documents?.items ?? []; failed = false } catch { failed = !(error is CancellationError); state.handle(error) }
        loaded = true
    }
}

// MARK: - Geräte am Objekt (`GET /api/devices`), die Seite selbst: DevicesNative.swift

struct DeviceRow: Decodable, Identifiable, Equatable {
    struct Loan: Decodable, Equatable { var siteName: String?; var until: String? }
    var id: String
    var name: String?
    var kind: String?
    var siteName: String?
    var count: Int?
    var photoUrl: String?
    var loan: Loan?
    var line: String {
        if let u = Fmt.date(fromDayKey: loan?.until) { return T("Geliehen bis %@", Fmt.date(u)) }
        return (count ?? 1) > 1 ? T("%d Stück", count ?? 1) : (kind ?? "")
    }
}
struct DevicesResponse: Decodable { var devices: LossyList<DeviceRow>? }

// MARK: - Kontrollen (`GET /api/inspections`)

struct InspectionRow: Decodable, Identifiable, Equatable {
    struct Area: Decodable, Equatable { var label: String?; var done: Bool?; var condition: String? }
    var id: String
    var byName: String?
    var byEmail: String?
    var byRole: String?
    var site: String?
    var at: String?
    var areas: [Area]?
    var note: String?
    var photo: String?
}
struct InspectionsResponse: Decodable {
    struct Site: Decodable, Identifiable, Equatable { var id: String; var name: String }
    var inspections: LossyList<InspectionRow>?
    var sites: LossyList<Site>?
    var isOwner: Bool?
    var isClient: Bool?
}

struct InspectionsNativeView: View {
    /// Vom Objekt aus geöffnet: nur, was dort steht.
    var only: String? = nil
    @EnvironmentObject private var state: AppState
    @State private var res: InspectionsResponse?
    @State private var loaded = false
    @State private var failed = false
    @State private var adding = false
    @State private var viewer: AreaPhoto?

    private var items: [InspectionRow] { (res?.inspections?.items ?? []).filter { i in only == nil || (i.site ?? "").caseInsensitiveCompare(only ?? "") == .orderedSame } }
    private var sites: [InspectionsResponse.Site] { res?.sites?.items ?? [] }

    var body: some View {
        AreaShell(title: T("Kontrollen"), loaded: loaded, isEmpty: items.isEmpty, failed: failed, emptyTitle: T("Noch keine Kontrollen"), emptyText: T("Kontrollen von Leitung und Auftraggebern stehen hier."), ways: sites.isEmpty ? [] : [NelloWay(T("Kontrolle eintragen")) { adding = true }], onRefresh: load) {
            ForEach(items) { i in card(i) }
        }
        .toolbar {
            // Eintragen ging am iPhone gar nicht, nur im Browser (31.12.2026).
            if !sites.isEmpty {
                HeadItem(.topBarTrailing) {
                    Button { Haptics.tap(); adding = true } label: { HeadIcon("plus") }.accessibilityLabel(T("Kontrolle eintragen"))
                }
            }
        }
        .sheet(isPresented: $adding, onDismiss: { Task { await load() } }) {
            InspectionNewSheet(sites: sites.map(\.name), lead: res?.isOwner == true).fittedSheet()
        }
        .fullScreenCover(item: $viewer) { PhotoViewer(photo: $0) }
        .task { await load() }
        // Die Pille unten ist hier Nellos Eingabefeld (Agent C, NelloDesk, 02.01.2027).
        .nelloInput(T("Sag Nello, was dir auffällt"), topic: "kontrolle") { _ in if !sites.isEmpty { adding = true } }
    }

    private func card(_ i: InspectionRow) -> some View {
        let areas = i.areas ?? []
        let done = areas.filter { $0.done == true }.count
        let who = [Who.short(i.byName ?? "", i.byEmail, among: []), i.byRole == "client" ? T("Auftraggeber") : "", dateText(i.at) ?? ""].filter { !$0.isEmpty }
        return Card {
            VStack(alignment: .leading, spacing: 10) {
                HStack(spacing: 12) {
                    SitePhotoBadge(name: i.site ?? "", size: 40, mark: true)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(i.site ?? "").font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.75)
                        Text(who.joined(separator: " · ")).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.85)
                    }
                    Spacer(minLength: 8)
                    pill("\(done)/\(areas.count)", done == areas.count && !areas.isEmpty ? Palette.live : Palette.faint)
                }
                ForEach(Array(areas.enumerated()), id: \.offset) { _, a in line(a) }
                if let n = i.note, !n.isEmpty { Text(n).font(Typo.small).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true) }
                if let p = i.photo, !p.isEmpty {
                    Button { viewer = AreaPhoto(id: i.id, url: p) } label: { IncidentPhoto(dataURL: p, size: 120) }
                        .buttonStyle(PressStyle()).accessibilityLabel(T("Foto ansehen"))
                }
            }
        }
    }

    private func line(_ a: InspectionRow.Area) -> some View {
        HStack(spacing: 10) {
            Image(systemName: a.done == true ? "checkmark.circle.fill" : "circle").foregroundStyle(a.done == true ? Palette.live : Palette.faint)
            Text(a.label ?? "").font(Typo.body).foregroundStyle(a.done == true ? Palette.ink : Palette.soft)
            Spacer(minLength: 0)
            // Vom Server kommt das Kürzel („stark"); vorher stand es so auf dem Schirm.
            if let c = a.condition, !c.isEmpty { Text(InspectionLevel.title(c)).font(.pt(14, .semibold)).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.8) }
        }
        .accessibilityElement(children: .combine)
    }

    private func load() async {
        do {
            let r: InspectionsResponse = try await state.api.get("api/inspections", cacheKey: "inspections")
            withAnimation(.schifta) { res = r }
            failed = false
        } catch {
            if res == nil { res = state.api.cached(InspectionsResponse.self, key: "inspections") }
            failed = res == nil && !(error is CancellationError)
            state.handle(error)
        }
        loaded = true
    }
}
