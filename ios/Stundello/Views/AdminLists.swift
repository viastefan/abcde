import QuickLook
import SwiftUI

// MARK: - Gemeinsame Hülle für native Bereichs-Listen

struct AreaShell<Content: View>: View {
    let title: String
    var loaded: Bool
    var isEmpty: Bool
    /// Laden ging schief und es gibt nichts Gemerktes: dann nie so tun, als wäre es leer.
    var failed = false
    /// 3D-Zeichen der leeren Seite, dieselbe Familie wie in „Mehr".
    var icon: String
    var emptyTitle: String
    var emptyText: String
    /// Unter dem Text der leeren Seite, zum Beispiel ein Knopf.
    var emptyMore: AnyView? = nil
    /// Eine einzelne Kapsel direkt unter dem Satz, ein Block mit ihm in der Mitte (31.12.2026, 16:43).
    var emptyKey: AnyView? = nil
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

    /// Leere Seite: das Zeichen groß in der Mitte, was man tun kann unten am Daumen (Stefan, 26.12.2026, 22:24).
    private var empty: some View {
        VStack(spacing: 0) {
            Spacer(minLength: 24)
            EmptyHead(icon: icon.replacingOccurrences(of: "i3d-", with: ""), title: emptyTitle, text: emptyText)
            if let emptyKey { emptyKey.padding(.top, 22) }
            Spacer(minLength: 24)
            if let emptyMore { emptyMore }
        }
        .frame(maxWidth: .infinity)
        // Senkrecht mittig im sichtbaren Bereich (Regel, Stefan, 30.12.2026, 21:15: „das jetzt ist zu hoch"): die Fläche füllt die
        // Seite bis auf die Ränder, das Zeichen steht in ihrer Mitte. Vorher war sie nur 80 % hoch, die Mitte saß zu weit oben.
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
    @State private var open: String?

    private static let services = ["unterhalt": "Unterhaltsreinigung", "glas": "Glasreinigung", "grund": "Grundreinigung", "bau": "Bauendreinigung", "treppenhaus": "Treppenhaus", "sonder": "Sonderreinigung"]

    var body: some View {
        AreaShell(title: T("Verträge"), loaded: loaded, isEmpty: items.isEmpty && (signs?.agreements?.items ?? []).isEmpty, failed: failed,
                  icon: "i3d-vertrag", emptyTitle: T("Noch keine Verträge"), emptyText: T("Über das Plus schickst du einen Vertrag zum Unterschreiben."), onRefresh: load) {
            if let list = signs?.agreements?.items, !list.isEmpty { AgreementsList(items: list) { signId = $0 }; if !items.isEmpty { SectionTitle(text: T("Laufende Verträge")).padding(.top, 18) } }
            if !items.isEmpty { head }
            ForEach(items) { c in contract(c) }
        }
        .modifier(AgreementsHost(res: $signs, openId: $signId))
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
        AreaShell(title: T("Rechnungen"), loaded: loaded, isEmpty: items.isEmpty, failed: failed,
                  icon: "i3d-rechnung", emptyTitle: T("Noch keine Rechnungen"), emptyText: T("Rechnungen entstehen aus den erfassten Zeiten und Verträgen."), onRefresh: load) {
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

// MARK: - Material (`GET/POST/PATCH /api/materials`)

struct MaterialOrderRow: Decodable, Identifiable, Equatable {
    struct Line: Decodable, Equatable { var label: String?; var qty: String? }
    var id: String
    var userEmail: String?
    var userName: String?
    var category: String?
    var items: [Line]?
    var note: String?
    var siteName: String?
    var urgent: Bool?
    var status: String?
    var createdAt: String?
    var statusAt: String?
}
struct MaterialResponse: Decodable { var orders: LossyList<MaterialOrderRow>? }

struct MaterialNativeView: View {
    @EnvironmentObject private var state: AppState
    @State private var items: [MaterialOrderRow] = []
    @State private var loaded = false
    @State private var failed = false
    @State private var start: Start?
    @State private var showHistory = false
    /// Zurückziehen löscht die Meldung: vorher fragen.
    @State private var taking: MaterialOrderRow?
    private struct Ok: Decodable {}
    private struct Start: Identifiable { let id = UUID(); let label: String? }

    var body: some View {
        AreaShell(title: T("Material"), loaded: loaded, isEmpty: items.isEmpty, failed: failed,
                  icon: "i3d-putzmittel", emptyTitle: T("Alles da?"), emptyText: T("Tippe an, was fehlt."), emptyMore: AnyView(quick), onRefresh: load) {
            ForEach(items.filter { !isOld($0) }) { o in order(o) }
            history
            VStack(alignment: .leading, spacing: 14) {
                Text(T("Fehlt noch etwas?")).sectionHead()
                quick
            }
            .padding(.top, 26)
            // Nello steht unter dem Inhalt (Stefan, 31.12.2026, 00:59).
            NelloHint(say: state.sites.first.map { T("Bestell 3 Flaschen Glasreiniger für %@", $0.name) } ?? T("Bestell 3 Flaschen Glasreiniger")).padding(.top, 14)
        }
        .toolbar { HeadItem(.topBarTrailing) { Button { start = Start(label: nil) } label: { HeadIcon("plus") }.accessibilityLabel(T("Neu")) } }
        .confirmationDialog(T("Meldung zurückziehen?"), isPresented: Binding(get: { taking != nil }, set: { if !$0 { taking = nil } }), titleVisibility: .visible) {
            if let o = taking { Button(T("Zurückziehen"), role: .destructive) { cancel(o) } }
            Button(T("Abbrechen"), role: .cancel) {}
        }
        .sheet(item: $start) { st in MaterialNewSheet(first: st.label, onDone: { Task { await load() } }).presentationDetents(Metrics.tall).schiftaSheet() }
        .task { await load() }
    }

    /// Länger als einen Tag „Ist da": gehört in den Verlauf.
    private func isOld(_ o: MaterialOrderRow) -> Bool {
        guard o.status == "erledigt", let since = ISODate.parse(o.statusAt ?? o.createdAt) else { return false }
        return Date().timeIntervalSince(since) > 86_400
    }

    /// Eingeklappt; ein Tipp zeigt alles, was längst da ist.
    @ViewBuilder
    private var history: some View {
        let old = items.filter { isOld($0) }
        if !old.isEmpty {
            Button { Haptics.tap(); withAnimation(.schifta) { showHistory.toggle() } } label: {
                HStack(spacing: 8) {
                    Text(T("Verlauf")).sectionHead()
                    CountPill(old.count)
                    Spacer(minLength: 0)
                    Image(systemName: "chevron.down").font(.mark(13, .bold)).foregroundStyle(Palette.faint).rotationEffect(.degrees(showHistory ? 180 : 0))
                }
                .frame(minHeight: 44).contentShape(Rectangle())
            }
            .buttonStyle(PressStyle()).padding(.top, 14)
            if showHistory { ForEach(old) { o in order(o).transition(.opacity) } }
        }
    }

    /// Das Häufigste als vier weiße Felder zum Antippen, dann ist das Blatt schon gefüllt; darunter die eine Taste über die ganze Breite.
    /// Die erste offene Bestellung der Leitung trägt die eine blaue Taste.
    private var mainOrder: String? { state.lens == .admin ? items.first { $0.status != "erledigt" }?.id : nil }

    private var quick: some View {
        VStack(spacing: 10) {
            HStack(spacing: 10) { pick(T("Müllbeutel")); pick(T("Handschuhe")) }
            HStack(spacing: 10) { pick(T("Toilettenpapier")); pick(T("Seife")) }
            Button { Haptics.tap(); start = Start(label: nil) } label: {
                Text(T("Etwas anderes")).font(.pt(17, .semibold)).foregroundStyle(mainOrder == nil ? Palette.keyGlyph : Palette.ink)
                    .frame(maxWidth: .infinity, minHeight: 50).background(mainOrder == nil ? Palette.key : AnyShapeStyle(Palette.fill), in: Capsule())
            }
            .buttonStyle(PressStyle()).padding(.top, 6)
        }
    }
    private func pick(_ label: String) -> some View {
        Button { Haptics.tap(); start = Start(label: label) } label: {
            HStack(spacing: 6) {
                Text(label).font(.pt(16, .semibold)).tracking(-0.2).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.8)
                Spacer(minLength: 0)
                Image(systemName: "plus").font(.mark(13, .bold)).foregroundStyle(Palette.faint)
            }
            .padding(.horizontal, 16).frame(maxWidth: .infinity, minHeight: 56).cardGround(20).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
    }

    private func order(_ o: MaterialOrderRow) -> some View {
        let lines = o.items ?? []
        let done = o.status == "erledigt"
        return VStack(alignment: .leading, spacing: 18) {
            HStack(alignment: .center, spacing: 14) {
                Image("i3d-putzmittel").resizable().scaledToFit().frame(width: 44, height: 44)
                    .frame(width: 64, height: 64).background(Palette.fill, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
                VStack(alignment: .leading, spacing: 5) {
                    ForEach(Array(lines.enumerated()), id: \.offset) { _, l in
                        HStack(alignment: .firstTextBaseline, spacing: 10) {
                            Text(l.label ?? "").font(.pt(21, .heavy)).tracking(-0.4).foregroundStyle(Palette.ink).fixedSize(horizontal: false, vertical: true)
                            Spacer(minLength: 0)
                            Text("\((l.qty ?? "").isEmpty ? "1" : l.qty ?? "1") ×").font(.pt(19, .heavy)).foregroundStyle(Palette.soft).fixedSize()
                        }
                    }
                }
            }
            if let n = o.note, !n.isEmpty { Text(n).font(Typo.body).foregroundStyle(Palette.ink) }
            MaterialTrack(step: done ? 2 : o.status == "bestellt" ? 1 : 0, urgent: o.urgent == true && !done)
            HStack(spacing: 10) {
                if let site = o.siteName, !site.isEmpty { SitePhotoBadge(name: site, size: 34) }
                VStack(alignment: .leading, spacing: 1) {
                    Text((o.siteName ?? "").isEmpty ? T("Alle Objekte") : o.siteName ?? "").font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1)
                    Text([o.userName.map { Who.shown($0, o.userEmail) }, dateText(o.createdAt)].compactMap { $0 }.joined(separator: ", ")).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(2).multilineTextAlignment(.leading)
                }
                Spacer(minLength: 8)
                if mine(o) {
                    Button { Haptics.tap(); taking = o } label: {
                        Text(T("Zurückziehen")).font(.pt(15, .bold)).foregroundStyle(Palette.ink)
                            .padding(.horizontal, 18).frame(minHeight: 46).background(Palette.fill, in: Capsule()).fixedSize()
                    }
                    .buttonStyle(PressStyle())
                }
            }
            // Nur der nächste Schritt, nicht drei Knöpfe nebeneinander.
            if state.lens == .admin, !done {
                let next = o.status == "bestellt" ? "erledigt" : "bestellt"
                Button { Haptics.tap(); setStatus(o, next) } label: {
                    Text(next == "erledigt" ? T("Ist da") : T("Als bestellt markieren")).font(Typo.strong).foregroundStyle(o.id == mainOrder ? Palette.keyGlyph : Palette.ink)
                        .frame(maxWidth: .infinity, minHeight: 48).background(o.id == mainOrder ? Palette.key : AnyShapeStyle(Palette.fill), in: Capsule())
                }
                .buttonStyle(PressStyle())
            }
        }
        .padding(20).frame(maxWidth: .infinity, alignment: .leading)
        .cardGround(26)
        .opacity(isOld(o) ? 0.7 : 1)
        .contextMenu {
            if state.lens == .admin {
                ForEach([("offen", T("Offen")), ("bestellt", T("Bestellt")), ("erledigt", T("Erledigt"))], id: \.0) { st in
                    if o.status != st.0 { Button(st.1) { setStatus(o, st.0) } }
                }
            }
        }
    }

    /// Eigene Bestellung, die noch niemand angefasst hat.
    private func mine(_ o: MaterialOrderRow) -> Bool {
        state.lens != .admin && o.status == "offen" && o.userEmail?.lowercased() == state.me?.email.lowercased()
    }

    private func setStatus(_ o: MaterialOrderRow, _ s: String) {
        // Der Verlauf läuft sofort weiter; neu geladen wird erst, wenn die Bewegung fertig ist.
        if let i = items.firstIndex(where: { $0.id == o.id }) {
            withAnimation(.schifta) { items[i].status = s; items[i].statusAt = ISO8601DateFormatter().string(from: Date()) }
        }
        Task {
            do {
                let _: Ok = try await state.api.request("PATCH", "api/materials", body: ["id": o.id, "action": "status", "status": s])
                if s == "erledigt" { Haptics.notify(.success); try? await Task.sleep(for: .milliseconds(1600)) }
                await load()
            } catch { state.notice = state.handle(error); await load() }
        }
    }
    private func cancel(_ o: MaterialOrderRow) {
        Task { do { let _: Ok = try await state.api.request("PATCH", "api/materials", body: ["id": o.id, "action": "cancel"]); await load() } catch { state.notice = state.handle(error) } }
    }
    private func load() async {
        do { let r: MaterialResponse = try await state.api.get("api/materials"); items = (r.orders?.items ?? []).sorted { a, b in
                let ra = (a.status == "offen" ? 0 : 1) * 2 + (a.urgent == true ? 0 : 1)
                let rb = (b.status == "offen" ? 0 : 1) * 2 + (b.urgent == true ? 0 : 1)
                return ra < rb
            }; failed = false } catch { failed = !(error is CancellationError); state.handle(error) }
        loaded = true
    }
}

/// Wo die Bestellung steht: gemeldet, bestellt, da. Die Balken füllen sich nacheinander weich, der aktive Schritt steht
/// höher und kräftiger, und bei „Ist da" zeichnet sich ein Haken ohne Kreis davor (Stefan, 30.12.2026, 04:16).
private struct MaterialTrack: View {
    let step: Int
    var urgent = false
    @Environment(\.accessibilityReduceMotion) private var still
    /// Bis zu welchem Schritt gefüllt ist, und von wo die Bewegung losging.
    @State private var shown = -1
    @State private var from = -1
    @State private var tick: CGFloat = 0

    var body: some View {
        HStack(alignment: .top, spacing: 8) {
            ForEach(Array([T("Gemeldet"), T("Bestellt"), T("Ist da")].enumerated()), id: \.offset) { i, name in
                let now = i == step
                let tone = urgent ? Palette.danger : Palette.live
                VStack(alignment: .leading, spacing: 8) {
                    ZStack {
                        Capsule().fill(Palette.fill)
                        Capsule().fill(tone).scaleEffect(x: i <= shown ? 1 : 0, y: 1, anchor: .leading)
                            .animation(still ? nil : .easeInOut(duration: 0.5).delay(Double(max(0, i - from - 1)) * 0.3), value: shown)
                    }
                    .frame(height: now ? 10 : 6)
                    .frame(height: 10)
                    HStack(spacing: 6) {
                        if i == 2 && step == 2 {
                            MaterialTick().trim(from: 0, to: tick)
                                .stroke(Palette.ink, style: StrokeStyle(lineWidth: 2.6, lineCap: .round, lineJoin: .round))
                                .frame(width: 15, height: 11)
                        }
                        Text(i == 0 && step == 0 && urgent ? T("Dringend") : name).font(.pt(15, now ? .heavy : .medium))
                            .foregroundStyle(now ? (urgent ? Palette.danger : Palette.ink) : Palette.soft).lineLimit(1).minimumScaleFactor(0.92)
                    }
                    .scaleEffect(now && shown == step ? 1.06 : 1, anchor: .leading)
                    .animation(still ? nil : .spring(response: 0.45, dampingFraction: 0.55).delay(0.4), value: shown)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
        }
        .onAppear { go() }
        .onChange(of: step) { _, _ in go() }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel([T("Gemeldet"), T("Bestellt"), T("Ist da")][step])
    }

    private func go() {
        from = shown
        if step < 2 { tick = 0 }
        shown = step
        guard step == 2, tick < 1 else { return }
        if still { tick = 1 } else { withAnimation(.easeOut(duration: 0.4).delay(0.55)) { tick = 1 } }
    }
}

private struct MaterialTick: Shape {
    func path(in r: CGRect) -> Path {
        var p = Path()
        p.move(to: CGPoint(x: r.minX, y: r.minY + r.height * 0.55))
        p.addLine(to: CGPoint(x: r.minX + r.width * 0.36, y: r.maxY))
        p.addLine(to: CGPoint(x: r.maxX, y: r.minY))
        return p
    }
}

struct MaterialNewSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    var first: String? = nil
    var onDone: () -> Void
    private struct Line: Identifiable { let id = UUID(); var label: String; var n = 1 }
    /// Liste je Objekt. "" = eine Liste für alles, was gewählt ist.
    @State private var lists: [String: [Line]] = [:]
    @State private var chosen: [String] = []
    /// Mehrere Objekte: überall dasselbe oder jedes mit eigener Liste.
    @State private var same = true
    @State private var tab = ""
    @State private var other = ""
    @State private var note = ""
    @State private var urgent = false
    @State private var hearing = false
    @State private var busy = false
    @State private var error: String?
    private struct Ok: Decodable {}

    private var isLead: Bool { state.lens == .admin }
    private var split: Bool { chosen.count > 1 && !same }
    private var key: String { split ? (chosen.contains(tab) ? tab : chosen[0]) : "" }
    private var lines: [Line] { lists[key] ?? [] }

    /// Was fast immer fehlt: antippen statt tippen.
    private var usual: [String] {
        [T("Allzweckreiniger"), T("Sanitärreiniger"), T("Müllbeutel"), T("Handschuhe"), T("Toilettenpapier"), T("Papierhandtücher"), T("Seife"), T("Mikrofasertücher")]
    }
    private var typed: String { other.trimmingCharacters(in: .whitespaces) }

    private func add(_ label: String) {
        var l = lines
        if let i = l.firstIndex(where: { $0.label.lowercased() == label.lowercased() }) { l[i].n += 1 } else { l.append(Line(label: label)) }
        lists[key] = l
    }
    private func addTyped() {
        guard !typed.isEmpty else { return }
        Haptics.select()
        // Ein Satz reicht (Stefan, 26.12.2026): „3 Müllbeutel, Handschuhe und 2 Glasreiniger" wird zu drei Zeilen mit Menge.
        let parts = typed.replacingOccurrences(of: " und ", with: ",").replacingOccurrences(of: "\n", with: ",")
            .split(separator: ",").map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }
        withAnimation(.schifta) {
            for part in parts {
                let words = part.split(separator: " ", maxSplits: 1).map(String.init)
                if words.count == 2, let n = Int(words[0].replacingOccurrences(of: "x", with: "")), n > 0, n < 1000 {
                    add(words[1])
                    var l = lines
                    if let i = l.firstIndex(where: { $0.label.lowercased() == words[1].lowercased() }) { l[i].n += n - 1; lists[key] = l }
                } else {
                    add(part)
                }
            }
            other = ""
        }
    }
    private func toggle(_ n: String) {
        if let i = chosen.firstIndex(of: n) { chosen.remove(at: i); lists[n] = nil } else { chosen.append(n); tab = n }
    }
    private func separate() {
        // Die gemeinsame Liste ist der Anfang für jedes Objekt.
        for n in chosen where (lists[n] ?? []).isEmpty { lists[n] = (lists[""] ?? []).map { Line(label: $0.label, n: $0.n) } }
        same = false
        tab = chosen.first ?? ""
    }
    /// Mitarbeitende bestellen immer für ein Objekt, die Leitung auch für alle.
    private var placed: Bool { isLead || !chosen.isEmpty }
    private var filled: Bool {
        split ? chosen.contains { !(lists[$0] ?? []).isEmpty } || !typed.isEmpty : !lines.isEmpty || !typed.isEmpty
    }

    private var siteNames: [String] { state.sites.map(\.name).filter { !$0.isEmpty } }
    private func label(_ text: String) -> some View {
        Text(text).font(.pt(15, .bold)).foregroundStyle(Palette.soft).frame(maxWidth: .infinity, alignment: .leading)
    }
    /// Wer die Meldung bekommt: die Leitung, sonst gehört sie dir selbst.
    private var receiver: String {
        state.lens == .admin ? T("Du siehst sie unter Material und kannst sie bestellen.") : T("Geht direkt an deine Leitung, du bekommst Bescheid, sobald bestellt ist.")
    }

    var body: some View {
        FormSheet(title: T("Was fehlt?"), button: T("Absenden"), ready: filled && placed, busy: busy, error: error, quiet: hearing, go: send) {
            Text(receiver).font(Typo.body).foregroundStyle(Palette.soft).frame(maxWidth: .infinity, alignment: .leading).padding(.top, -12)
            NelloFill(topic: "material", hint: T("Zwei Flaschen Glasreiniger und Müllbeutel für die Praxis, dringend"), live: $hearing,
                      // Die Leitung darf für alle Objekte bestellen: dann fragt Nello nicht nach.
                      known: { chosen.isEmpty ? (isLead ? ["siteName": T("Alle Objekte")] : [:]) : ["siteName": chosen[0]] }) { f in
                if let n = f.words("siteName"), siteNames.contains(n) { if !chosen.contains(n) { chosen = [n] } }
                if f.yes("urgent") == true { urgent = true }
                if let items = f["items"] as? [[String: Any]] {
                    lists[key] = items.compactMap { i in
                        guard let l = i["label"] as? String, !l.isEmpty else { return nil }
                        let parts = (i["qty"] as? String ?? "").split(separator: " ", maxSplits: 1).map(String.init)
                        let unit = parts.count > 1 ? parts[1] : ""
                        return Line(label: unit.isEmpty ? l : "\(l) (\(unit))", n: max(1, parts.first.flatMap { Int($0) } ?? 1))
                    }
                }
            }
            VStack(alignment: .leading, spacing: 10) {
                label(T("Für welches Objekt?"))
                if siteNames.isEmpty, !isLead {
                    Text(T("Es gibt noch kein Objekt. Deine Leitung legt zuerst eins an.")).font(Typo.body).foregroundStyle(Palette.ink).frame(maxWidth: .infinity, alignment: .leading)
                } else {
                    WrapRow(spacing: 9) {
                        if isLead { PickChip(T("Alle Objekte"), on: chosen.isEmpty) { chosen = [] } }
                        ForEach(siteNames, id: \.self) { n in
                            PickChip(title: n, on: chosen.contains(n), go: { toggle(n) }) { SitePhotoBadge(name: n, size: 26).padding(.leading, -6) }
                        }
                    }
                }
                if chosen.count > 1 {
                    HStack(spacing: 9) {
                        PickChip(T("Überall dasselbe"), on: same) { same = true }
                        PickChip(T("Jedes anders"), on: !same) { if same { separate() } }
                    }
                    .padding(.top, 4)
                }
            }
            VStack(alignment: .leading, spacing: 10) {
                if split {
                    label(T("Liste für"))
                    WrapRow(spacing: 9) {
                        ForEach(chosen, id: \.self) { n in
                            let count = (lists[n] ?? []).count
                            PickChip(count > 0 ? "\(n) (\(count))" : n, on: key == n) { tab = n }
                        }
                    }
                    .padding(.bottom, 6)
                }
                label(T("Was fehlt?"))
                if !lines.isEmpty {
                    FormList { ForEach(lines) { l in row(l) } }
                        .transition(.opacity.combined(with: .scale(scale: 0.97)))
                }
                WrapRow(spacing: 9) {
                    ForEach(usual.filter { u in !lines.contains { $0.label == u } }, id: \.self) { u in
                        PickChip(title: u, on: false, go: { add(u) }) {
                            Image(systemName: "plus").font(.mark(12, .bold)).foregroundStyle(Palette.faint)
                        }
                    }
                }
            }
            VStack(alignment: .leading, spacing: 10) {
                label(T("Wie eilig?"))
                HStack(spacing: 9) {
                    PickChip(T("Normal"), on: !urgent) { urgent = false }
                    PickChip(title: T("Dringend"), on: urgent, go: { urgent = true }) {
                        Image(systemName: "bolt.fill").font(.mark(13, .bold))
                    }
                }
            }
            VStack(spacing: 10) {
                // Zwei Zeilen hoch und wächst beim Schreiben mit (Stefan, 30.12.2026, 03:37). Hinzufügen über das Plus daneben.
                HStack(alignment: .bottom, spacing: 8) {
                    TextField(T("Schreib, was fehlt: 3 Müllbeutel, Handschuhe"), text: $other, axis: .vertical).lineLimit(2...8).fieldStyle()
                    if !typed.isEmpty {
                        Button(action: addTyped) {
                            Image(systemName: "plus").font(.mark(18, .bold)).foregroundStyle(Palette.ink).frame(width: 52, height: 52).background(Palette.fill, in: Circle())
                        }
                        .buttonStyle(PressStyle()).accessibilityLabel(T("Hinzufügen"))
                    }
                }
                TextField(T("Notiz"), text: $note, axis: .vertical).lineLimit(2...8).fieldStyle()
            }
        }
        .onAppear {
            if let first, lines.isEmpty { add(first) }
            // Vorbelegt: wo du gerade arbeitest, sonst das einzige.
            if chosen.isEmpty {
                if let l = state.activeShift?.label?.lowercased(), let here = siteNames.first(where: { $0.lowercased() == l }) { chosen = [here] }
                else if siteNames.count == 1, !isLead { chosen = siteNames }
            }
        }
    }

    private func change(_ id: UUID, _ by: Int) {
        var l = lines
        guard let i = l.firstIndex(where: { $0.id == id }) else { return }
        if l[i].n + by < 1 { l.remove(at: i) } else { l[i].n += by }
        lists[key] = l
    }
    private func row(_ l: Line) -> some View {
        HStack(spacing: 6) {
            Text(l.label).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(2)
            Spacer(minLength: 10)
            step(l.n > 1 ? "minus" : "trash", T("Weniger")) { change(l.id, -1) }
            Text("\(l.n)").font(.pt(19, .heavy)).foregroundStyle(Palette.ink).frame(minWidth: 30).contentTransition(.numericText())
            step("plus", T("Mehr")) { change(l.id, 1) }
        }
        .padding(.leading, 22).padding(.trailing, 12).frame(minHeight: 64)
    }
    private func step(_ symbol: String, _ label: String, _ go: @escaping () -> Void) -> some View {
        Button { Haptics.select(); withAnimation(.schifta) { go() } } label: {
            Image(systemName: symbol).font(.mark(15, .bold)).foregroundStyle(Palette.ink).frame(width: 44, height: 44).background(Palette.fill, in: Circle())
        }
        .buttonStyle(PressStyle()).accessibilityLabel(label)
    }

    private func send() {
        guard !busy else { return }
        // Was noch im Feld steht, wird genauso gelesen wie über das Plus: „3 Müllbeutel, Handschuhe" sind zwei Zeilen mit Menge.
        addTyped()
        busy = true; error = nil
        func items(_ l: [Line]) -> [[String: String]] { l.map { ["label": $0.label, "qty": "\($0.n)"] } }
        let targets: [String] = chosen.isEmpty ? [""] : chosen
        let orders: [[String: Any]] = targets.map { n in ["siteName": n, "items": items(split ? lists[n] ?? [] : lines)] }
        let body: [String: Any] = ["orders": orders, "note": note, "category": "material", "urgent": urgent]
        Task {
            defer { busy = false }
            do {
                let _: Ok = try await state.api.request("POST", "api/materials", body: body)
                Haptics.notify(.success)
                onDone(); dismiss()
            } catch { self.error = state.handle(error) }
        }
    }
}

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
    @State private var loaded = false
    @State private var failed = false
    @State private var loading: String?
    @State private var sharing: ShareFile?
    @State private var dropping: DocRow?
    private struct Ok: Decodable {}

    var body: some View {
        AreaShell(title: T("Dokumente"), loaded: loaded, isEmpty: items.isEmpty && (signs?.agreements?.items ?? []).isEmpty, failed: failed, icon: "i3d-dokumente", emptyTitle: T("Noch keine Dokumente"), emptyText: T("Pläne, Anweisungen und Verträge der Firma liegen hier."), onRefresh: load) {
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
        .modifier(AgreementsHost(res: $signs, openId: $signId, filed: load))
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
        AreaShell(title: T("Kontrollen"), loaded: loaded, isEmpty: items.isEmpty, failed: failed, icon: "i3d-kontrolle", emptyTitle: T("Noch keine Kontrollen"), emptyText: T("Kontrollen von Leitung und Auftraggebern stehen hier."), onRefresh: load) {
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
            InspectionNewSheet(sites: sites.map(\.name), lead: res?.isOwner == true).presentationDetents(Metrics.tall).schiftaSheet()
        }
        .fullScreenCover(item: $viewer) { PhotoViewer(photo: $0) }
        .task { await load() }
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
