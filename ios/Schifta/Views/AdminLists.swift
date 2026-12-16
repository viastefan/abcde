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

    /// Leere Seite: mittig und ruhig, kein Satz unter der Überschrift (Stefan, 16.12.2026).
    private var empty: some View {
        VStack(spacing: 0) {
            Image(icon).resizable().scaledToFit().frame(width: 104, height: 104).accessibilityHidden(true)
            Text(emptyTitle).font(.pt(28, .heavy)).tracking(-0.7).foregroundStyle(Palette.ink).multilineTextAlignment(.center).padding(.top, 22)
            Text(emptyText).font(Typo.body).foregroundStyle(Palette.soft).multilineTextAlignment(.center)
                .fixedSize(horizontal: false, vertical: true).frame(maxWidth: 290).padding(.top, 8)
            if let emptyMore { emptyMore.padding(.top, 26) }
        }
        .frame(maxWidth: .infinity)
        .containerRelativeFrame(.vertical, alignment: .center) { h, _ in h * 0.8 }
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

    private static let services = ["unterhalt": "Unterhaltsreinigung", "glas": "Glasreinigung", "grund": "Grundreinigung", "bau": "Bauendreinigung", "treppenhaus": "Treppenhaus", "sonder": "Sonderreinigung"]

    var body: some View {
        AreaShell(title: T("Verträge"), loaded: loaded, isEmpty: items.isEmpty, failed: failed,
                  icon: "i3d-vertrag", emptyTitle: T("Noch keine Verträge"), emptyText: T("Neue Verträge legst du am Computer an. Hier siehst du sie unterwegs."), onRefresh: load) {
            ForEach(items) { c in
                Card {
                    VStack(alignment: .leading, spacing: 10) {
                        HStack(alignment: .top) {
                            VStack(alignment: .leading, spacing: 3) {
                                Text(c.client ?? "").font(Typo.strong).foregroundStyle(Palette.ink)
                                Text([c.site, c.service.flatMap { Self.services[$0] }].compactMap { $0 }.joined(separator: " · ")).font(Typo.small).foregroundStyle(Palette.soft)
                            }
                            Spacer(minLength: 8)
                            switch c.status {
                            case "gekuendigt": pill(T("Gekündigt"), Palette.danger)
                            case "beendet": pill(T("Beendet"), Palette.faint)
                            case "entwurf": pill(T("Entwurf"), Palette.faint)
                            default: pill(T("Aktiv"), Palette.live)
                            }
                        }
                        HStack(spacing: 16) {
                            fact(c.billing == "pauschal" ? Money.eur(c.monthlyFee) : Money.eur(c.hourlyRate) + "/h", c.billing == "pauschal" ? T("Pauschale / Monat") : T("Stundensatz"))
                            if let h = c.hoursPerMonth { fact(String(format: "%g h", h), T("pro Monat")) }
                            if let r = c.rhythm, !r.isEmpty { fact(r, T("Turnus")) }
                        }
                        if let s = dateText(c.startDate) { Text(T("Laufzeit") + ": " + s + (dateText(c.endDate).map { " – " + $0 } ?? "")).font(Typo.small).foregroundStyle(Palette.soft) }
                        if let n = c.noticeMonths { Text(T("Kündigungsfrist") + ": \(Int(n)) " + T("Monate")).font(Typo.small).foregroundStyle(Palette.soft) }
                        if let name = c.contactName, !name.isEmpty {
                            HStack {
                                Label(name, systemImage: "person.crop.circle").font(Typo.small.weight(.semibold)).foregroundStyle(Palette.ink)
                                Spacer(minLength: 0)
                                if let mail = c.contactEmail, let url = URL(string: "mailto:\(mail)") {
                                    Button { openURL(url) } label: { Image(systemName: "envelope.fill").font(.mark(14, .bold)).foregroundStyle(Palette.ink).frame(width: 34, height: 34).background(Palette.fill, in: Circle()) }.buttonStyle(PressStyle())
                                }
                            }
                        }
                    }
                }
            }
        }
        .task { if let c = state.api.cached(ContractsResponse.self, key: "contracts") { items = c.contracts?.items ?? []; loaded = true }; await load() }
    }

    private func fact(_ v: String, _ l: String) -> some View {
        VStack(alignment: .leading, spacing: 1) {
            Text(v).font(.pt(15, .heavy)).foregroundStyle(Palette.ink).lineLimit(1)
            Text(l).font(.pt(14, .semibold)).foregroundStyle(Palette.faint)
        }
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
            HStack(spacing: 10) {
                stat(Money.eur(openSum), T("Offen"), Palette.live)
                stat(Money.eur(paidSum), T("Bezahlt"), Color(hex: 0x2F7DE1))
            }
            ForEach(items) { inv in
                let overdue = inv.status == "open" && (inv.dueDate.map { $0 < Fmt.dayKey(Date()) } ?? false)
                Button { withAnimation(.schifta) { open = open == inv.id ? nil : inv.id } } label: {
                    Card {
                        VStack(alignment: .leading, spacing: 10) {
                            HStack(alignment: .top) {
                                VStack(alignment: .leading, spacing: 3) {
                                    Text(inv.number ?? "").font(Typo.strong).foregroundStyle(Palette.ink)
                                    Text(inv.client ?? "").font(Typo.small).foregroundStyle(Palette.soft)
                                }
                                Spacer(minLength: 8)
                                VStack(alignment: .trailing, spacing: 4) {
                                    Text(Money.eur(inv.totalGross)).font(.pt(18, .heavy)).monospacedDigit().foregroundStyle(Palette.ink)
                                    if overdue { pill(T("Überfällig"), Palette.danger) }
                                    else if inv.status == "paid" { pill(T("Bezahlt"), Color(hex: 0x2F7DE1)) }
                                    else if inv.status == "open" { pill(T("Offen"), Palette.live) }
                                    else { pill(T("Entwurf"), Palette.faint) }
                                }
                            }
                            Text((dateText(inv.periodFrom) ?? "") + " – " + (dateText(inv.periodTo) ?? "")).font(Typo.small).foregroundStyle(Palette.faint)
                            if open == inv.id {
                                VStack(spacing: 6) {
                                    ForEach(Array((inv.items ?? []).enumerated()), id: \.offset) { _, it in
                                        HStack { Text(it.description ?? "").font(Typo.small).foregroundStyle(Palette.soft).lineLimit(2); Spacer(minLength: 8); Text(Money.eur(it.amount)).font(Typo.small.weight(.bold)).monospacedDigit().foregroundStyle(Palette.ink) }
                                    }
                                    Divider()
                                    HStack { Text(T("Netto")).font(Typo.small).foregroundStyle(Palette.soft); Spacer(); Text(Money.eur(inv.totalNet)).font(Typo.small.weight(.bold)).foregroundStyle(Palette.ink) }
                                    if let d = dateText(inv.dueDate) { HStack { Text(T("Zahlungsziel")).font(Typo.small).foregroundStyle(Palette.soft); Spacer(); Text(d).font(Typo.small.weight(.bold)).foregroundStyle(overdue ? Palette.danger : Palette.ink) } }
                                }
                                .transition(.opacity.combined(with: .move(edge: .top)))
                            }
                        }
                    }
                }.buttonStyle(PressStyle())
            }
        }
        .task { if let c = state.api.cached(InvoicesResponse.self, key: "invoices") { items = c.invoices?.items ?? []; loaded = true }; await load() }
    }

    private func stat(_ v: String, _ l: String, _ c: Color) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(v).font(.pt(20, .heavy)).monospacedDigit().foregroundStyle(Palette.ink)
            Text(l).font(.pt(14, .bold)).foregroundStyle(c)
        }
        .padding(16).frame(maxWidth: .infinity, alignment: .leading).background(Palette.surface, in: RoundedRectangle(cornerRadius: 28, style: .continuous))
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
}
struct MaterialResponse: Decodable { var orders: LossyList<MaterialOrderRow>? }

struct MaterialNativeView: View {
    @EnvironmentObject private var state: AppState
    @State private var items: [MaterialOrderRow] = []
    @State private var loaded = false
    @State private var failed = false
    @State private var start: Start?
    private struct Ok: Decodable {}
    private struct Start: Identifiable { let id = UUID(); let label: String? }

    var body: some View {
        AreaShell(title: T("Material"), loaded: loaded, isEmpty: items.isEmpty, failed: failed,
                  icon: "i3d-putzmittel", emptyTitle: T("Alles da?"), emptyText: T("Tippe an, was fehlt."), emptyMore: AnyView(quick), onRefresh: load) {
            ForEach(items) { o in order(o) }
        }
        .toolbar { ToolbarItem(placement: .topBarTrailing) { Button { start = Start(label: nil) } label: { HeadIcon("plus") }.accessibilityLabel(T("Neu")) } }
        .sheet(item: $start) { st in MaterialNewSheet(first: st.label, onDone: { Task { await load() } }).presentationDetents(Metrics.tall).schiftaSheet() }
        .task { await load() }
    }

    /// Das Häufigste gleich zum Antippen, dann ist das Blatt schon gefüllt.
    private var quick: some View {
        VStack(spacing: 22) {
            VStack(spacing: 9) {
                HStack(spacing: 9) { chip(T("Müllbeutel")); chip(T("Handschuhe")) }
                HStack(spacing: 9) { chip(T("Toilettenpapier")); chip(T("Seife")) }
            }
            Button { Haptics.tap(); start = Start(label: nil) } label: {
                Text(T("Etwas anderes")).font(Typo.strong).foregroundStyle(Palette.startGlyph)
                    .padding(.horizontal, 30).frame(minHeight: 54).background(Palette.action, in: Capsule())
            }
            .buttonStyle(PressStyle())
        }
    }
    private func chip(_ label: String) -> some View { PickChip(label, on: false) { start = Start(label: label) } }

    private func order(_ o: MaterialOrderRow) -> some View {
        Card {
            VStack(alignment: .leading, spacing: 14) {
                HStack(alignment: .top, spacing: 12) {
                    VStack(alignment: .leading, spacing: 8) {
                        ForEach(Array((o.items ?? []).enumerated()), id: \.offset) { _, l in
                            HStack(alignment: .firstTextBaseline, spacing: 10) {
                                Text((l.qty ?? "").isEmpty ? "1" : l.qty ?? "").font(.pt(18, .heavy)).monospacedDigit().foregroundStyle(Palette.soft).frame(minWidth: 22, alignment: .leading)
                                Text(l.label ?? "").font(.pt(18, .bold)).foregroundStyle(Palette.ink)
                            }
                        }
                    }
                    Spacer(minLength: 8)
                    switch o.status { case "erledigt": pill(T("Erledigt"), Color(hex: 0x2F7DE1)); case "bestellt": pill(T("Bestellt"), Palette.live); default: pill(T("Offen"), Palette.soft) }
                }
                if o.siteName != nil || o.urgent == true {
                    HStack(spacing: 8) {
                        if let site = o.siteName, !site.isEmpty {
                            Label(site, systemImage: "mappin.and.ellipse").font(Typo.small.weight(.bold)).foregroundStyle(Palette.ink).lineLimit(1)
                        }
                        if o.urgent == true { pill(T("Dringend"), Palette.danger) }
                    }
                }
                if let n = o.note, !n.isEmpty { Text(n).font(Typo.body).foregroundStyle(Palette.ink) }
                Text([o.userName, dateText(o.createdAt)].compactMap { $0 }.joined(separator: ", ")).font(Typo.small).foregroundStyle(Palette.soft)
                // Nur der nächste Schritt, nicht drei Knöpfe nebeneinander.
                if state.lens == .admin, o.status != "erledigt" {
                    let next = o.status == "bestellt" ? "erledigt" : "bestellt"
                    Button { Haptics.tap(); setStatus(o, next) } label: {
                        Text(next == "erledigt" ? T("Ist da") : T("Als bestellt markieren")).font(Typo.strong).foregroundStyle(Palette.ink)
                            .frame(maxWidth: .infinity, minHeight: 50).background(Palette.fill, in: Capsule())
                    }
                    .buttonStyle(PressStyle())
                } else if state.lens != .admin, o.status == "offen", o.userEmail?.lowercased() == state.me?.email.lowercased() {
                    Button { cancel(o) } label: { Text(T("Zurückziehen")).font(Typo.strong).foregroundStyle(Palette.danger).frame(minHeight: 44) }.buttonStyle(PressStyle())
                }
            }
        }
        .contextMenu {
            if state.lens == .admin {
                ForEach([("offen", T("Offen")), ("bestellt", T("Bestellt")), ("erledigt", T("Erledigt"))], id: \.0) { st in
                    if o.status != st.0 { Button(st.1) { setStatus(o, st.0) } }
                }
            }
        }
    }

    private func setStatus(_ o: MaterialOrderRow, _ s: String) {
        Task { do { let _: Ok = try await state.api.request("PATCH", "api/materials", body: ["id": o.id, "action": "status", "status": s]); await load() } catch { state.notice = state.handle(error) } }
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

struct MaterialNewSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    var first: String? = nil
    var onDone: () -> Void
    private struct Line: Identifiable { let id = UUID(); var label: String; var n = 1 }
    @State private var lines: [Line] = []
    @State private var other = ""
    @State private var note = ""
    @State private var site: String?
    @State private var urgent = false
    @State private var busy = false
    @State private var error: String?
    private struct Ok: Decodable {}

    /// Was fast immer fehlt: antippen statt tippen.
    private var usual: [String] {
        [T("Allzweckreiniger"), T("Sanitärreiniger"), T("Müllbeutel"), T("Handschuhe"), T("Toilettenpapier"), T("Papierhandtücher"), T("Seife"), T("Mikrofasertücher")]
    }
    private var typed: String { other.trimmingCharacters(in: .whitespaces) }

    private func add(_ label: String) {
        if let i = lines.firstIndex(where: { $0.label.lowercased() == label.lowercased() }) { lines[i].n += 1 } else { lines.append(Line(label: label)) }
    }
    private func addTyped() {
        guard !typed.isEmpty else { return }
        Haptics.select()
        withAnimation(.schifta) { add(typed); other = "" }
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
        FormSheet(title: T("Was fehlt?"), button: T("Absenden"), ready: !lines.isEmpty || !typed.isEmpty, busy: busy, error: error, go: send) {
            Text(receiver).font(Typo.body).foregroundStyle(Palette.soft).frame(maxWidth: .infinity, alignment: .leading).padding(.top, -12)
            if !siteNames.isEmpty {
                VStack(alignment: .leading, spacing: 10) {
                    label(T("Für welches Objekt?"))
                    WrapRow(spacing: 9) {
                        ForEach(siteNames, id: \.self) { n in
                            PickChip(title: n, on: site == n, go: { site = (site == n) ? nil : n }) {
                                Image(systemName: "mappin.and.ellipse").font(.mark(14, .bold))
                            }
                        }
                    }
                }
            }
            VStack(alignment: .leading, spacing: 10) {
                label(T("Was fehlt?"))
                if !lines.isEmpty {
                    FormCard { ForEach(lines) { l in row(l) } }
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
                    PickChip(title: T("Dringend, heute nötig"), on: urgent, go: { urgent = true }) {
                        Image(systemName: "bolt.fill").font(.mark(13, .bold))
                    }
                }
            }
            VStack(spacing: 10) {
                HStack(spacing: 8) {
                    TextField(T("Etwas anderes"), text: $other).submitLabel(.done).onSubmit(addTyped).fieldStyle()
                    if !typed.isEmpty {
                        Button(action: addTyped) {
                            Image(systemName: "plus").font(.mark(18, .bold)).foregroundStyle(Palette.startGlyph).frame(width: 52, height: 52).background(Palette.action, in: Circle())
                        }
                        .buttonStyle(PressStyle()).accessibilityLabel(T("Hinzufügen"))
                    }
                }
                TextField(T("Notiz"), text: $note, axis: .vertical).lineLimit(1...4).fieldStyle()
            }
        }
        .onAppear {
            if let first, lines.isEmpty { add(first) }
            // Das Objekt vorbelegen: wo du gerade arbeitest, sonst das einzige.
            if site == nil {
                if let l = state.activeShift?.label, siteNames.contains(where: { $0.lowercased() == l.lowercased() }) { site = siteNames.first { $0.lowercased() == l.lowercased() } }
                else if siteNames.count == 1 { site = siteNames.first }
            }
        }
    }

    private func change(_ id: UUID, _ by: Int) {
        guard let i = lines.firstIndex(where: { $0.id == id }) else { return }
        if lines[i].n + by < 1 { lines.remove(at: i) } else { lines[i].n += by }
    }
    private func row(_ l: Line) -> some View {
        HStack(spacing: 6) {
            Text(l.label).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(2)
            Spacer(minLength: 10)
            step(l.n > 1 ? "minus" : "trash", T("Weniger")) { change(l.id, -1) }
            Text("\(l.n)").font(.pt(19, .heavy)).monospacedDigit().foregroundStyle(Palette.ink).frame(minWidth: 30).contentTransition(.numericText())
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
        if !typed.isEmpty { add(typed); other = "" }
        busy = true; error = nil
        let items = lines.map { ["label": $0.label, "qty": "\($0.n)"] }
        Task {
            defer { busy = false }
            do {
                let _: Ok = try await state.api.request("POST", "api/materials", body: ["items": items, "note": note, "category": "material", "siteName": site ?? "", "urgent": urgent] as [String: Any])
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
    var uploadedByName: String?
    var createdAt: String?
}
struct DocsResponse: Decodable { var documents: LossyList<DocRow>? }

struct DocumentsNativeView: View {
    @EnvironmentObject private var state: AppState
    @State private var file: URL?
    @State private var items: [DocRow] = []
    @State private var loaded = false
    @State private var failed = false

    var body: some View {
        AreaShell(title: T("Dokumente"), loaded: loaded, isEmpty: items.isEmpty, failed: failed, icon: "i3d-dokumente", emptyTitle: T("Noch keine Dokumente"), emptyText: T("Pläne, Anweisungen und Verträge der Firma liegen hier."), onRefresh: load) {
            ForEach(items) { d in
                Button { open(d) } label: {
                    Card(padding: 16) {
                        HStack(spacing: 14) {
                            Image(systemName: SiteFiles.symbol(d.fileName ?? "")).font(.mark(20, .bold)).foregroundStyle(.white).frame(width: 46, height: 46)
                                .background(Palette.hero, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
                            VStack(alignment: .leading, spacing: 3) {
                                Text(d.title ?? d.fileName ?? "").font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(2).multilineTextAlignment(.leading)
                                Text([d.siteName, d.sizeBytes.map { ByteCountFormatter.string(fromByteCount: Int64($0), countStyle: .file) }, dateText(d.createdAt)].compactMap { $0 }.joined(separator: " · ")).font(Typo.small).foregroundStyle(Palette.soft)
                            }
                            Spacer(minLength: 0)
                            Image(systemName: "arrow.up.right").font(.mark(13, .bold)).foregroundStyle(Palette.faint)
                        }
                    }
                }.buttonStyle(PressStyle())
            }
        }
        .quickLookPreview($file)
        .task { await load() }
    }
    private func open(_ d: DocRow) {
        Task {
            do { file = try await SiteFiles.open(d.id, name: d.fileName ?? d.title ?? "", api: state.api) } catch { state.notice = state.handle(error) }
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
    var byRole: String?
    var site: String?
    var at: String?
    var areas: [Area]?
    var note: String?
    var photo: String?
}
struct InspectionsResponse: Decodable { var inspections: LossyList<InspectionRow>? }

struct InspectionsNativeView: View {
    @EnvironmentObject private var state: AppState
    @State private var items: [InspectionRow] = []
    @State private var loaded = false
    @State private var failed = false

    var body: some View {
        AreaShell(title: T("Kontrollen"), loaded: loaded, isEmpty: items.isEmpty, failed: failed, icon: "i3d-kontrolle", emptyTitle: T("Noch keine Kontrollen"), emptyText: T("Kontrollen von Leitung und Auftraggebern stehen hier."), onRefresh: load) {
            ForEach(items) { i in
                let areas = i.areas ?? []
                let done = areas.filter { $0.done == true }.count
                Card {
                    VStack(alignment: .leading, spacing: 10) {
                        HStack {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(i.site ?? "").font(Typo.strong).foregroundStyle(Palette.ink)
                                Text([i.byName, i.byRole == "client" ? T("Auftraggeber") : nil, dateText(i.at)].compactMap { $0 }.joined(separator: " · ")).font(Typo.small).foregroundStyle(Palette.soft)
                            }
                            Spacer(minLength: 8)
                            pill("\(done)/\(areas.count)", done == areas.count && !areas.isEmpty ? Palette.live : Palette.faint)
                        }
                        ForEach(Array(areas.enumerated()), id: \.offset) { _, a in
                            HStack(spacing: 10) {
                                Image(systemName: a.done == true ? "checkmark.circle.fill" : "circle").foregroundStyle(a.done == true ? Palette.live : Palette.faint)
                                Text(a.label ?? "").font(Typo.body).foregroundStyle(a.done == true ? Palette.ink : Palette.soft)
                                Spacer(minLength: 0)
                                if let c = a.condition, !c.isEmpty { Text(c).font(Typo.small.weight(.bold)).foregroundStyle(Palette.soft) }
                            }
                        }
                        if let n = i.note, !n.isEmpty { Text(n).font(Typo.small).foregroundStyle(Palette.soft) }
                    }
                }
            }
        }
        .task { await load() }
    }
    private func load() async {
        do { let r: InspectionsResponse = try await state.api.get("api/inspections"); items = r.inspections?.items ?? []; failed = false } catch { failed = !(error is CancellationError); state.handle(error) }
        loaded = true
    }
}
