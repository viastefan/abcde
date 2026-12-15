import SwiftUI

// MARK: - Gemeinsame Hülle für native Bereichs-Listen

struct AreaShell<Content: View>: View {
    let title: String
    var subtitle: String? = nil
    var loaded: Bool
    var isEmpty: Bool
    var emptyTitle: String
    var emptyText: String
    var onRefresh: () async -> Void
    @ViewBuilder var content: () -> Content

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                if let subtitle { Text(subtitle).font(Typo.body).foregroundStyle(Palette.soft).padding(.horizontal, 4) }
                if !loaded { SkeletonCards(count: 3, height: 96) }
                else if isEmpty { EmptyState(symbol: "tray", title: emptyTitle, text: emptyText) }
                else { content() }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 8).padding(.bottom, 40)
        }
        .pageBackground()
        .navigationTitle(title)
        .navigationBarTitleDisplayMode(.large)
        .refreshable { await onRefresh() }
    }
}

private func pill(_ t: String, _ c: Color) -> some View {
    Text(t).font(.system(size: 12, weight: .heavy)).foregroundStyle(c).padding(.horizontal, 10).padding(.vertical, 5).background(c.opacity(0.14), in: Capsule())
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

    private static let services = ["unterhalt": "Unterhaltsreinigung", "glas": "Glasreinigung", "grund": "Grundreinigung", "bau": "Bauendreinigung", "treppenhaus": "Treppenhaus", "sonder": "Sonderreinigung"]

    var body: some View {
        AreaShell(title: T("Verträge"), subtitle: T("Verträge mit deinen Kunden."), loaded: loaded, isEmpty: items.isEmpty,
                  emptyTitle: T("Noch keine Verträge"), emptyText: T("Neue Verträge legst du am Computer an. Hier siehst du sie unterwegs."), onRefresh: load) {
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
                                    Button { openURL(url) } label: { Image(systemName: "envelope.fill").font(.system(size: 14, weight: .bold)).foregroundStyle(Palette.ink).frame(width: 34, height: 34).background(Palette.fill, in: Circle()) }.buttonStyle(PressStyle())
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
            Text(v).font(.system(size: 15, weight: .heavy)).foregroundStyle(Palette.ink).lineLimit(1)
            Text(l).font(.system(size: 11.5, weight: .semibold)).foregroundStyle(Palette.faint)
        }
    }

    private func load() async {
        if let r: ContractsResponse = try? await state.api.get("api/contracts", cacheKey: "contracts") { items = r.contracts?.items ?? [] }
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
    @State private var open: String?

    private var openSum: Double { items.filter { $0.status == "open" }.reduce(0) { $0 + ($1.totalGross ?? 0) } }
    private var paidSum: Double { items.filter { $0.status == "paid" }.reduce(0) { $0 + ($1.totalGross ?? 0) } }

    var body: some View {
        AreaShell(title: T("Rechnungen"), loaded: loaded, isEmpty: items.isEmpty,
                  emptyTitle: T("Noch keine Rechnungen"), emptyText: T("Rechnungen entstehen aus den erfassten Zeiten und Verträgen."), onRefresh: load) {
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
                                    Text(Money.eur(inv.totalGross)).font(.system(size: 18, weight: .heavy)).monospacedDigit().foregroundStyle(Palette.ink)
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
            Text(v).font(.system(size: 20, weight: .heavy)).monospacedDigit().foregroundStyle(Palette.ink)
            Text(l).font(.system(size: 12.5, weight: .bold)).foregroundStyle(c)
        }
        .padding(16).frame(maxWidth: .infinity, alignment: .leading).background(Palette.surface, in: RoundedRectangle(cornerRadius: 24, style: .continuous))
    }

    private func load() async {
        if let r: InvoicesResponse = try? await state.api.get("api/invoices", cacheKey: "invoices") { items = r.invoices?.items ?? [] }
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
    var status: String?
    var createdAt: String?
}
struct MaterialResponse: Decodable { var orders: LossyList<MaterialOrderRow>? }

struct MaterialNativeView: View {
    @EnvironmentObject private var state: AppState
    @State private var items: [MaterialOrderRow] = []
    @State private var loaded = false
    @State private var showNew = false
    private struct Ok: Decodable {}

    var body: some View {
        AreaShell(title: T("Material"), subtitle: T("Bedarf melden, Bestellungen verfolgen."), loaded: loaded, isEmpty: items.isEmpty,
                  emptyTitle: T("Keine Bestellungen"), emptyText: T("Fehlt etwas? Tippe auf Neu und schreib auf, was gebraucht wird."), onRefresh: load) {
            ForEach(items) { o in
                Card {
                    VStack(alignment: .leading, spacing: 10) {
                        HStack {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(o.userName ?? "").font(Typo.strong).foregroundStyle(Palette.ink)
                                if let d = dateText(o.createdAt) { Text(d).font(Typo.small).foregroundStyle(Palette.faint) }
                            }
                            Spacer(minLength: 8)
                            switch o.status { case "erledigt": pill(T("Erledigt"), Color(hex: 0x2F7DE1)); case "bestellt": pill(T("Bestellt"), Palette.live); default: pill(T("Offen"), Palette.faint) }
                        }
                        ForEach(Array((o.items ?? []).enumerated()), id: \.offset) { _, l in
                            HStack { Text(l.label ?? "").font(Typo.body).foregroundStyle(Palette.ink); Spacer(minLength: 8); Text(l.qty ?? "").font(Typo.body.weight(.bold)).foregroundStyle(Palette.soft) }
                        }
                        if let n = o.note, !n.isEmpty { Text(n).font(Typo.small).foregroundStyle(Palette.soft) }
                        if state.lens == .admin {
                            HStack(spacing: 8) {
                                ForEach([("offen", T("Offen")), ("bestellt", T("Bestellt")), ("erledigt", T("Erledigt"))], id: \.0) { s in
                                    Button { setStatus(o, s.0) } label: {
                                        Text(s.1).font(.system(size: 13.5, weight: .bold)).foregroundStyle(o.status == s.0 ? Palette.startGlyph : Palette.ink)
                                            .frame(maxWidth: .infinity, minHeight: 38).background(o.status == s.0 ? Palette.ink : Palette.fill, in: Capsule())
                                    }.buttonStyle(PressStyle())
                                }
                            }
                        } else if o.status == "offen", o.userEmail?.lowercased() == state.me?.email.lowercased() {
                            Button { cancel(o) } label: { Text(T("Zurückziehen")).font(.system(size: 14, weight: .bold)).foregroundStyle(Palette.danger) }.buttonStyle(PressStyle())
                        }
                    }
                }
            }
        }
        .toolbar { ToolbarItem(placement: .topBarTrailing) { Button { showNew = true } label: { Image(systemName: "plus") } } }
        .sheet(isPresented: $showNew) { MaterialNewSheet(onDone: { Task { await load() } }).presentationDetents([.large]).presentationDragIndicator(.visible).presentationCornerRadius(40) }
        .task { await load() }
    }

    private func setStatus(_ o: MaterialOrderRow, _ s: String) {
        Task { do { let _: Ok = try await state.api.request("PATCH", "api/materials", body: ["id": o.id, "action": "status", "status": s]); await load() } catch { state.handle(error) } }
    }
    private func cancel(_ o: MaterialOrderRow) {
        Task { do { let _: Ok = try await state.api.request("PATCH", "api/materials", body: ["id": o.id, "action": "cancel"]); await load() } catch { state.handle(error) } }
    }
    private func load() async {
        if let r: MaterialResponse = try? await state.api.get("api/materials") { items = r.orders?.items ?? [] }
        loaded = true
    }
}

struct MaterialNewSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    var onDone: () -> Void
    @State private var lines: [(String, String)] = [("", "")]
    @State private var note = ""
    @State private var busy = false
    private struct Ok: Decodable {}

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    Text(T("Material melden")).font(Typo.largeTitle).foregroundStyle(Palette.ink)
                    ForEach(lines.indices, id: \.self) { i in
                        HStack(spacing: 8) {
                            TextField(T("Artikel"), text: Binding(get: { lines[i].0 }, set: { lines[i].0 = $0 })).fieldStyle()
                            TextField(T("Menge"), text: Binding(get: { lines[i].1 }, set: { lines[i].1 = $0 })).fieldStyle().frame(width: 100)
                        }
                    }
                    Button { withAnimation(.schifta) { lines.append(("", "")) } } label: { Label(T("Weitere Zeile"), systemImage: "plus").font(Typo.strong).foregroundStyle(Palette.ink) }
                    TextField(T("Notiz (optional)"), text: $note, axis: .vertical).lineLimit(2...4).fieldStyle()
                    Button { send() } label: {
                        Group { if busy { ProgressView().tint(.white) } else { Text(T("Absenden")) } }
                            .font(.system(size: 19, weight: .heavy)).foregroundStyle(.white).frame(maxWidth: .infinity, minHeight: 58).background(Palette.live, in: Capsule())
                    }.buttonStyle(PressStyle()).disabled(busy || lines.allSatisfy { $0.0.trimmingCharacters(in: .whitespaces).isEmpty })
                }
                .padding(.horizontal, Metrics.pagePadding).padding(.top, 20).padding(.bottom, 32)
            }
            .pageBackground().scrollDismissesKeyboard(.interactively)
        }
    }

    private func send() {
        busy = true
        Task {
            defer { busy = false }
            let items = lines.filter { !$0.0.trimmingCharacters(in: .whitespaces).isEmpty }.map { ["label": $0.0, "qty": $0.1] }
            do { let _: Ok = try await state.api.request("POST", "api/materials", body: ["items": items, "note": note, "category": "material"]); onDone(); dismiss() } catch { state.handle(error) }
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
    @Environment(\.openURL) private var openURL
    @State private var items: [DocRow] = []
    @State private var loaded = false

    var body: some View {
        AreaShell(title: T("Dokumente"), loaded: loaded, isEmpty: items.isEmpty, emptyTitle: T("Noch keine Dokumente"), emptyText: T("Pläne, Anweisungen und Verträge der Firma liegen hier."), onRefresh: load) {
            ForEach(items) { d in
                Button { if let u = absoluteURL(d.fileUrl) { openURL(u) } } label: {
                    Card(padding: 16) {
                        HStack(spacing: 14) {
                            Image(systemName: "doc.fill").font(.system(size: 20, weight: .bold)).foregroundStyle(.white).frame(width: 46, height: 46)
                                .background(LinearGradient(colors: [Color(hex: 0xF4924F), Color(hex: 0xD9622A)], startPoint: .topLeading, endPoint: .bottomTrailing), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                            VStack(alignment: .leading, spacing: 3) {
                                Text(d.title ?? d.fileName ?? "").font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(2).multilineTextAlignment(.leading)
                                Text([d.siteName, d.sizeBytes.map { ByteCountFormatter.string(fromByteCount: Int64($0), countStyle: .file) }, dateText(d.createdAt)].compactMap { $0 }.joined(separator: " · ")).font(Typo.small).foregroundStyle(Palette.soft)
                            }
                            Spacer(minLength: 0)
                            Image(systemName: "arrow.up.right").font(.system(size: 13, weight: .bold)).foregroundStyle(Palette.faint)
                        }
                    }
                }.buttonStyle(PressStyle())
            }
        }
        .task { await load() }
    }
    private func load() async {
        if let r: DocsResponse = try? await state.api.get("api/documents") { items = r.documents?.items ?? [] }
        loaded = true
    }
}

// MARK: - Geräte (`GET /api/devices`)

struct DeviceRow: Decodable, Identifiable, Equatable {
    var id: String
    var name: String?
    var kind: String?
    var siteName: String?
    var maintenanceDate: String?
    var note: String?
    var dueState: String?
}
struct DevicesResponse: Decodable { var devices: LossyList<DeviceRow>? }

struct DevicesNativeView: View {
    @EnvironmentObject private var state: AppState
    @State private var items: [DeviceRow] = []
    @State private var loaded = false

    var body: some View {
        AreaShell(title: T("Geräte"), subtitle: T("Maschinen und Wartungstermine."), loaded: loaded, isEmpty: items.isEmpty, emptyTitle: T("Noch keine Geräte"), emptyText: T("Geräte mit Wartungsterminen legst du am Computer an."), onRefresh: load) {
            ForEach(items) { d in
                Card {
                    HStack(alignment: .top, spacing: 14) {
                        Image(systemName: "wrench.and.screwdriver.fill").font(.system(size: 18, weight: .bold)).foregroundStyle(.white).frame(width: 44, height: 44)
                            .background(LinearGradient(colors: [Color(hex: 0xF4924F), Color(hex: 0xD9622A)], startPoint: .topLeading, endPoint: .bottomTrailing), in: RoundedRectangle(cornerRadius: 15, style: .continuous))
                        VStack(alignment: .leading, spacing: 3) {
                            Text(d.name ?? "").font(Typo.strong).foregroundStyle(Palette.ink)
                            Text([d.kind, d.siteName].compactMap { $0 }.joined(separator: " · ")).font(Typo.small).foregroundStyle(Palette.soft)
                            if let n = d.note, !n.isEmpty { Text(n).font(Typo.small).foregroundStyle(Palette.faint) }
                        }
                        Spacer(minLength: 8)
                        if let m = dateText(d.maintenanceDate) {
                            VStack(alignment: .trailing, spacing: 4) {
                                Text(m).font(Typo.small.weight(.bold)).foregroundStyle(Palette.ink)
                                switch d.dueState { case "faellig": pill(T("Fällig"), Palette.danger); case "bald": pill(T("Bald"), Palette.live); default: pill(T("In Ordnung"), Palette.faint) }
                            }
                        }
                    }
                }
            }
        }
        .task { await load() }
    }
    private func load() async {
        if let r: DevicesResponse = try? await state.api.get("api/devices") { items = r.devices?.items ?? [] }
        loaded = true
    }
}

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

    var body: some View {
        AreaShell(title: T("Kontrollen"), subtitle: T("Qualität je Objekt, Bereich für Bereich."), loaded: loaded, isEmpty: items.isEmpty, emptyTitle: T("Noch keine Kontrollen"), emptyText: T("Kontrollen von Leitung und Auftraggebern stehen hier."), onRefresh: load) {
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
        if let r: InspectionsResponse = try? await state.api.get("api/inspections") { items = r.inspections?.items ?? [] }
        loaded = true
    }
}
