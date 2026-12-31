import SwiftUI

// Wirtschaftlichkeit eines Objekts (Stefan, 26.12.2026, 12:36: „besser darstellen und eingeklappt mit Unter-Pop-ups").
// Auf der Seite steht nur noch eine ruhige Karte: was übrig bleibt und wie sich der Umsatz teilt. Ein Tipp öffnet alles Weitere,
// und dort hat jede Frage ihr eigenes Fenster: der Preis im Vertrag, die Lohnkosten je Person und was du für deine Wunschmarge verlangen musst.

/// Umsatz als ein Band: dunkel der Lohn, hell, was bleibt. Reicht der Umsatz nicht, ist der fehlende Teil rot.
struct MarginBand: View {
    let revenue: Double
    let labor: Double
    var height: CGFloat = 10
    @State private var grown = false
    var body: some View {
        let all = max(revenue, labor, 0.01), cost = min(labor, revenue) / all, rest = abs(revenue - labor) / all
        GeometryReader { g in
            HStack(spacing: 3) {
                if cost > 0.004 {
                    RoundedRectangle(cornerRadius: height / 2, style: .continuous).fill(LinearGradient(colors: [Color(hex: 0xA9D0F9), Color(hex: 0x1F7AF0)], startPoint: .leading, endPoint: .trailing))
                        .frame(width: max(height, (g.size.width - 3) * (grown ? cost : 0.5)))
                }
                RoundedRectangle(cornerRadius: height / 2, style: .continuous)
                    .fill(revenue >= labor ? AnyShapeStyle(LinearGradient(colors: [Color(hex: 0x8FB3D6), Color(hex: 0xBFD8EE)], startPoint: .leading, endPoint: .trailing)) : AnyShapeStyle(Palette.danger.opacity(0.75)))
                    .opacity(rest > 0.004 ? 1 : 0)
            }
        }
        .frame(height: height)
        .onAppear { withAnimation(.spring(response: 0.9, dampingFraction: 0.85).delay(0.12)) { grown = true } }
        .accessibilityHidden(true)
    }
}

/// Die eingeklappte Karte auf der Objekt-Seite.
struct EconomicsCard: View {
    let e: ObjectDetailResponse.Economics
    let open: () -> Void
    var body: some View {
        Button { Haptics.tap(); open() } label: {
            VStack(alignment: .leading, spacing: 14) {
                HStack(alignment: .top, spacing: 10) {
                    VStack(alignment: .leading, spacing: 1) {
                        Text(T("Wirtschaftlichkeit")).font(.pt(15, .medium)).foregroundStyle(Palette.soft)
                        if let m = e.margin {
                            HStack(alignment: .firstTextBaseline, spacing: 8) {
                                Text(Money.eur(m)).font(.pt(28, .heavy)).tracking(-0.7).foregroundStyle(m < 0 ? Palette.danger : Palette.ink)
                                Text(T("bleiben übrig")).font(.pt(15, .medium)).foregroundStyle(Palette.soft)
                            }
                            .lineLimit(1).minimumScaleFactor(0.8)
                        } else {
                            Text(T("Preis im Vertrag fehlt")).font(.pt(20, .heavy)).tracking(-0.4).foregroundStyle(Palette.ink).lineLimit(2).multilineTextAlignment(.leading)
                        }
                    }
                    Spacer(minLength: 0)
                    RowArrow().padding(.top, 4)
                }
                if let r = e.revenue, r > 0 { MarginBand(revenue: r, labor: e.labor ?? 0) }
                else { Text(T("Trag ein, was der Kunde zahlt, dann siehst du hier, was dir bleibt.")).font(Typo.small).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true) }
            }
            .multilineTextAlignment(.leading)
            .padding(18).frame(maxWidth: .infinity, alignment: .leading)
            .cardGround(26).contentShape(RoundedRectangle(cornerRadius: 26, style: .continuous))
        }
        .buttonStyle(PressStyle())
    }
}

struct EconomicsSheet: View {
    let siteId: String
    let site: String
    let detail: ObjectDetailResponse
    let reload: () async -> Void

    enum Part: String, Identifiable { case price, labor, wish; var id: String { rawValue } }
    @State private var part: Part?

    private var e: ObjectDetailResponse.Economics { detail.economics ?? .init() }
    private var labor: Double { e.labor ?? 0 }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(T("Wirtschaftlichkeit")).sheetTitle()
                    Text(site + ", " + T("letzte 30 Tage")).font(Typo.body).foregroundStyle(Palette.soft).lineLimit(2).multilineTextAlignment(.leading)
                }
                head
                VStack(spacing: 10) {
                    HStack(spacing: 10) {
                        tile(.price, "preise", T("Preis im Vertrag"), e.amount.map { Money.eur($0) } ?? T("Eintragen"), e.amount == nil ? nil : unit(e.billing), Spark.violet)
                        tile(.labor, "team", T("Lohnkosten"), Money.eur(labor), e.laborComplete == false ? T("noch nicht vollständig") : hoursLine, Spark.teal)
                    }
                    if labor > 0 {
                        Button { Haptics.tap(); part = .wish } label: {
                            HStack(spacing: 12) {
                                VStack(alignment: .leading, spacing: 1) {
                                    Text(T("Was müsstest du verlangen?")).font(.pt(17, .semibold)).foregroundStyle(Palette.ink)
                                    Text(T("Wunschmarge einstellen, Preis ablesen")).font(.pt(14, .medium)).foregroundStyle(Palette.soft)
                                }
                                .lineLimit(1).minimumScaleFactor(0.9)
                                Spacer(minLength: 4)
                                RowArrow()
                            }
                            .padding(.horizontal, 18).padding(.vertical, 15).cardGround(24).contentShape(Rectangle())
                        }
                        .buttonStyle(PressStyle())
                    }
                }
            }
            .padding(.horizontal, 24).padding(.top, 26).padding(.bottom, 32)
        }
        .sheetGround()
        .sheet(item: $part) { p in
            Group {
                switch p {
                case .price: PriceSheet(siteId: siteId, contract: detail.file?.contract, reload: reload)
                case .labor: LaborSheet(detail: detail)
                case .wish: WishSheet(e: e, hours: detail.numbers?.hours ?? 0, shifts: e.visits ?? detail.numbers?.shifts ?? 0)
                }
            }
            .presentationDetents(p == .labor ? [.medium, .large] : [.fraction(0.66), .large]).schiftaSheet()
        }
    }

    /// Ein Satz, den jeder versteht, statt drei Kennzahlen nebeneinander.
    private var head: some View {
        VStack(alignment: .leading, spacing: 16) {
            if let r = e.revenue, r > 0 {
                let keep = (r - labor) / r * 100
                VStack(alignment: .leading, spacing: 2) {
                    Text(T("Von 100 Euro Umsatz")).font(.pt(15, .medium)).opacity(0.82)
                    Text("\(Text(verbatim: "\(Int(abs(keep).rounded())) €").font(.fixed(40, .heavy)).tracking(-1))\(Text(verbatim: " " + (keep >= 0 ? T("bleiben dir") : T("legst du drauf"))).font(.fixed(20, .semibold)))").lineLimit(1).minimumScaleFactor(0.75)
                }
                VStack(spacing: 9) {
                    band(r)
                    HStack {
                        Text(T("Lohn") + " " + Money.eur(labor))
                        Spacer(minLength: 8)
                        Text((r >= labor ? T("Übrig") : T("Fehlt")) + " " + Money.eur(abs(r - labor)))
                    }
                    .font(.pt(14, .medium)).opacity(0.86).lineLimit(1).minimumScaleFactor(0.85)
                }
            } else {
                VStack(alignment: .leading, spacing: 2) {
                    Text(T("Bisher gekostet")).font(.pt(15, .medium)).opacity(0.82)
                    Text(Money.eur(labor)).font(.fixed(40, .heavy)).tracking(-1).lineLimit(1).minimumScaleFactor(0.7)
                }
                Button { Haptics.tap(); part = .price } label: {
                    Text(T("Preis eintragen")).font(.pt(15, .semibold)).foregroundStyle(Palette.startGlyph).padding(.horizontal, 18).frame(height: 42).background(Palette.calm, in: Capsule())
                }
                .buttonStyle(PressStyle())
            }
        }
        .foregroundStyle(Palette.ink)
        .padding(20).frame(maxWidth: .infinity, alignment: .leading)
        .background { SunkGround(tone: site.isEmpty ? nil : SiteIconStore.shared.color(for: site), radius: 28) }
    }

    /// Auf Blau: der Lohn dunkel, was bleibt weiß.
    private func band(_ r: Double) -> some View {
        let all = max(r, labor, 0.01)
        return GeometryReader { g in
            HStack(spacing: 3) {
                Capsule().fill(Palette.calm).frame(width: max(16, (g.size.width - 3) * min(labor, r) / all))
                Capsule().fill(r >= labor ? Palette.ink.opacity(0.10) : Palette.danger.opacity(0.75))
            }
        }
        .frame(height: 16)
    }

    private var hoursLine: String? { (detail.numbers?.hours).map { String(format: "%.1f", $0).replacingOccurrences(of: ".", with: ",") + " " + T("Std.") } }
    private func unit(_ b: String?) -> String { b == "pauschale" ? T("im Monat") : b == "einsatz" ? T("pro Einsatz") : T("pro Stunde") }

    private func tile(_ p: Part, _ icon: String, _ title: String, _ value: String, _ sub: String?, _ tone: Color) -> some View {
        Button { Haptics.tap(); part = p } label: {
            VStack(alignment: .leading, spacing: 0) {
                Spacer(minLength: 34)
                Text(value).font(.pt(19, .heavy)).tracking(-0.4).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.75)
                Text(title).font(.pt(15, .medium)).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.85)
                Text(sub ?? " ").font(.pt(14, .medium)).foregroundStyle(Palette.faint).lineLimit(1).minimumScaleFactor(0.85)
            }
            .padding(16).frame(maxWidth: .infinity, alignment: .leading)
            .background(alignment: .topTrailing) {
                SunkIcon(name: icon, size: 58).offset(x: 6, y: -4).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topTrailing)
                    .clipShape(RoundedRectangle(cornerRadius: 24, style: .continuous))
            }
            .cardGround(24).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
    }
}

/// Was der Kunde zahlt: Pauschale, je Einsatz oder je Stunde. Alles andere am Vertrag bleibt, wie es ist.
private struct PriceSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let siteId: String
    let contract: ObjectDetailResponse.Contract?
    let reload: () async -> Void
    @State private var billing = "pauschale"
    @State private var amount = ""
    @State private var busy = false
    @State private var error: String?
    @FocusState private var typing: Bool
    private struct Ok: Decodable {}

    private var number: Double? {
        let t = amount.trimmingCharacters(in: .whitespaces)
        // „1.250,50" und „1250.50" meinen dasselbe.
        // Ein Punkt vor genau drei Ziffern trennt Tausender: „1.250" sind 1250 €, nicht 1,25 €.
        let thousands = t.range(of: #"^\d{1,3}(\.\d{3})+$"#, options: .regularExpression) != nil
        let plain = t.contains(",") || thousands ? t.replacingOccurrences(of: ".", with: "").replacingOccurrences(of: ",", with: ".") : t
        return Double(plain).flatMap { $0 >= 0 ? $0 : nil }
    }

    var body: some View {
        FormSheet(title: T("Preis im Vertrag"), button: T("Speichern"), ready: number != nil && !busy, busy: busy, error: error, go: save) {
            Picker("", selection: $billing) {
                Text(T("Im Monat")).tag("pauschale")
                Text(T("Pro Einsatz")).tag("einsatz")
                Text(T("Pro Stunde")).tag("stunde")
            }
            .pickerStyle(.segmented)
            HStack(alignment: .firstTextBaseline, spacing: 8) {
                TextField("0", text: $amount).keyboardType(.decimalPad).focused($typing).font(.fixed(46, .heavy)).tracking(-1.2).foregroundStyle(Palette.ink).fixedSize(horizontal: amount.count < 9, vertical: false)
                Text(verbatim: "€").font(.fixed(28, .semibold)).foregroundStyle(Palette.soft)
                Spacer(minLength: 0)
            }
            .contentShape(Rectangle()).onTapGesture { typing = true }
            Text(T("Trag den Preis ohne Mehrwertsteuer ein, so wie er mit dem Kunden vereinbart ist.")).font(Typo.small).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
        }
        .onAppear {
            billing = contract?.billing ?? "pauschale"
            if let a = contract?.amount { amount = String(format: a == a.rounded() ? "%.0f" : "%.2f", a).replacingOccurrences(of: ".", with: ",") }
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { typing = true }
        }
    }

    private func save() {
        guard let number else { return }
        busy = true; error = nil
        var c: [String: Any] = ["billing": billing, "amount": number]
        // Der Server ersetzt den ganzen Vertrag: alles, was schon darin steht, geht unverändert mit.
        if let k = contract {
            if let v = k.term { c["term"] = v }
            if let v = k.startDate { c["startDate"] = v }
            if let v = k.endDate { c["endDate"] = v }
            if let v = k.noticeAmount { c["noticeAmount"] = v }
            if let v = k.noticeUnit { c["noticeUnit"] = v }
            if let v = k.renewal { c["renewal"] = v }
            if let v = k.renewalMonths { c["renewalMonths"] = v }
            if let v = k.special { c["special"] = v }
            if let v = k.scope { c["scope"] = v.map { ["area": $0.area ?? "", "interval": $0.interval ?? ""] } }
        }
        let body: [String: Any] = ["action": "file.save", "siteId": siteId, "contract": c]
        Task {
            do {
                let _: Ok = try await state.api.request("POST", "api/objects", body: body)
                Haptics.notify(.success)
                await reload()
                dismiss()
            } catch { self.error = state.handle(error) }
            busy = false
        }
    }
}

/// Lohnkosten je Person: Stunden mal Lohn. Fehlt ein Lohn, steht es dabei, statt dass die Summe heimlich zu klein ist.
private struct LaborSheet: View {
    let detail: ObjectDetailResponse
    private struct Line: Identifiable { let id: String; let name: String; let url: String?; let hours: Double; let rate: Double?; var cost: Double? { rate.map { $0 * hours } } }
    private var lines: [Line] {
        (detail.numbers?.byPerson ?? []).filter { ($0.minutes ?? 0) > 0 }.map { h in
            let p = (detail.people ?? []).first { $0.email.lowercased() == h.email.lowercased() }
            return Line(id: h.email, name: p?.display ?? h.email, url: p?.avatarUrl, hours: (h.minutes ?? 0) / 60, rate: p?.hourlyRate)
        }
        .sorted { ($0.cost ?? -1) > ($1.cost ?? -1) }
    }
    var body: some View {
        let list = lines, top = max(0.01, list.compactMap(\.cost).max() ?? 0)
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                Text(T("Lohnkosten")).sheetTitle()
                if list.isEmpty { Text(T("In den letzten 30 Tagen hat hier niemand gearbeitet.")).font(Typo.body).foregroundStyle(Palette.soft) }
                else {
                    VStack(spacing: 0) {
                        ForEach(list) { l in
                            HStack(spacing: 14) {
                                Avatar(name: l.name, size: 44, email: l.id, url: l.url)
                                VStack(alignment: .leading, spacing: 7) {
                                    HStack(alignment: .firstTextBaseline) {
                                        Text(l.name).font(Typo.strong).foregroundStyle(Palette.ink)
                                        Spacer(minLength: 8)
                                        Text(l.cost.map { Money.eur($0) } ?? "–").font(Typo.strong).foregroundStyle(Palette.ink)
                                    }
                                    .lineLimit(1)
                                    if let c = l.cost {
                                        GeometryReader { g in Capsule().fill(Palette.ink.opacity(0.07)).overlay(alignment: .leading) { Capsule().fill(Palette.calm).frame(width: max(6, g.size.width * c / top)) } }.frame(height: 6)
                                    }
                                    Text(l.rate.map { hours(l.hours) + " × " + Money.eur($0) } ?? hours(l.hours) + ", " + T("Stundenlohn fehlt")).font(.pt(14, .medium))
                                        .foregroundStyle(l.rate == nil ? Palette.danger : Palette.soft).lineLimit(2).multilineTextAlignment(.leading)
                                }
                            }
                            .padding(.horizontal, 16).padding(.vertical, 13)
                        }
                    }
                    .padding(.vertical, 4).cardGround(26)
                    if list.contains(where: { $0.rate == nil }) {
                        Text(T("Der Stundenlohn kommt aus dem Arbeitsvertrag der Person. Ohne ihn sind die Kosten zu niedrig.")).font(Typo.small).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
                    }
                }
            }
            .padding(.horizontal, 24).padding(.top, 26).padding(.bottom, 32)
        }
        .sheetGround()
    }
    private func hours(_ h: Double) -> String { String(format: "%.1f", h).replacingOccurrences(of: ".", with: ",") + " " + T("Std.") }
}

/// Wunschmarge einstellen, Preis ablesen. Gerechnet wird mit dem Lohn der letzten 30 Tage; gespeichert wird hier nichts.
private struct WishSheet: View {
    let e: ObjectDetailResponse.Economics
    let hours: Double
    let shifts: Int
    @State private var want = 30.0
    private var labor: Double { e.labor ?? 0 }
    /// Je Einsatz oder Stunde nur, wenn es welche gab; sonst als Monatspreis.
    private var count: Double { e.billing == "einsatz" && shifts > 0 ? Double(shifts) : e.billing == "stunde" && hours > 0 ? hours : 1 }
    private var unit: String { count == 1 && e.billing != "einsatz" && e.billing != "stunde" || shifts == 0 && hours == 0 ? T("im Monat") : e.billing == "einsatz" ? T("pro Einsatz") : e.billing == "stunde" ? T("pro Stunde") : T("im Monat") }

    var body: some View {
        let price = labor / (1 - want / 100) / count
        ScrollView {
            VStack(alignment: .leading, spacing: 26) {
                Text(T("Was müsstest du verlangen?")).sheetTitle()
                VStack(alignment: .leading, spacing: 2) {
                    Text("\(Text(Money.eur(price)).font(.fixed(42, .heavy)).tracking(-1.2))\(Text(verbatim: " " + unit).font(.fixed(19, .semibold)).foregroundStyle(Palette.soft))")
                        .foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.65).contentTransition(.numericText(value: price)).animation(.snappy(duration: 0.25), value: price)
                    if let a = e.amount, abs(a - price) >= 0.5 {
                        Text(price > a ? T("%@ mehr als heute", Money.eur(price - a)) : T("%@ weniger als heute", Money.eur(a - price))).font(Typo.body).foregroundStyle(Palette.soft)
                    }
                }
                VStack(spacing: 12) {
                    HStack {
                        Text(T("Wunschmarge")).font(Typo.strong)
                        Spacer(minLength: 8)
                        Text(verbatim: "\(Int(want)) %").font(.pt(20, .heavy)).contentTransition(.numericText(value: want))
                    }
                    .foregroundStyle(Palette.ink)
                    Slider(value: $want, in: 0...70, step: 5).tint(Palette.calm).onChange(of: want) { _, _ in Haptics.select() }
                }
                .padding(18).cardGround(26)
                Text(T("Gerechnet mit den Lohnkosten der letzten 30 Tage. Material, Fahrt und Lohnnebenkosten kommen noch dazu.")).font(Typo.small).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
            }
            .padding(.horizontal, 24).padding(.top, 26).padding(.bottom, 32)
        }
        .sheetGround()
        .onAppear { if let p = e.marginPct, p > 0 { want = min(70, max(0, (p / 5).rounded() * 5)) } }
    }
}
