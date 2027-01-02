import SwiftUI

// Zuschläge der Firma (Stefan, 30.12.2026, 14:19: „Frühschicht bzw. Nachtschicht Zuschläge bestimmen lassen, alles dann ins
// System auf Lohn etc berechnen"). `GET`/`PUT /api/admin/payroll/settings`. Der Server rechnet damit Lohn, Lohnzettel und Export.
// Im Früh-Fenster zählt nur der Früh-Zuschlag, nie zusätzlich die Nacht.
struct SurchargeView: View {
    @EnvironmentObject private var state: AppState
    private struct Settings: Decodable {
        var nightPct: Double?; var sundayPct: Double?; var holidayPct: Double?; var earlyPct: Double?
        var nightFrom: String?; var nightTo: String?; var earlyFrom: String?; var earlyTo: String?
    }
    private struct Answer: Decodable { var settings: Settings? }
    private struct Ok: Decodable {}

    @State private var pct: [String: Double] = ["night": 25, "early": 0, "sunday": 50, "holiday": 100]
    /// Nur was hier geändert wurde, geht an den Server. Vorher schickte die Seite alles mit und rundete dabei fremde Werte
    /// (12,5 % aus dem Browser wurden still zu 12 %).
    @State private var changed: Set<String> = []
    @State private var times: [String: Date] = [:]
    @State private var loaded = false
    @State private var failed = false
    @State private var saving = false
    @State private var saved = false
    @State private var dirty = false
    @State private var error: String?

    private static let clock: DateFormatter = { let f = DateFormatter(); f.dateFormat = "HH:mm"; f.locale = Locale(identifier: "de_DE"); return f }()
    private let steps: [Double] = [0, 10, 15, 25, 50, 100]
    private func percent(_ v: Double) -> String { v.formatted(.number.precision(.fractionLength(0...2)).locale(Locale(identifier: L10n.shared.localeIdentifier))) + " %" }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                if !loaded { SkeletonCards(count: 4, height: 120) }
                else if failed {
                    Text(T("Die Zuschläge konnten nicht geladen werden. Zieh die Seite nach unten, um es noch einmal zu versuchen."))
                        .font(Typo.body).foregroundStyle(Palette.danger).padding(16).frame(maxWidth: .infinity, alignment: .leading)
                        .background(Palette.danger.opacity(0.10), in: RoundedRectangle(cornerRadius: 20, style: .continuous))
                } else {
                    source
                    block("night", T("Nacht"), note: T("Nachtarbeit braucht einen angemessenen Ausgleich, als Zuschlag oder freie Tage (§ 6 Abs. 5 ArbZG)."), window: ("nightFrom", "nightTo"))
                    block("early", T("Früh"), note: T("Gilt, wenn Vertrag oder Tarif ihn nennen."), window: ("earlyFrom", "earlyTo"))
                    block("sunday", T("Sonntag"), note: T("Gilt, wenn Vertrag oder Tarif ihn nennen."), window: nil)
                    block("holiday", T("Feiertag"), note: T("Gilt, wenn Vertrag oder Tarif ihn nennen."), window: nil)
                    Text(T("Gilt für alle im Team. Jede Person bekommt Bescheid, wenn du etwas änderst.") + " " + T("Das ist keine Rechtsberatung."))
                        .font(Typo.small).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
                    if let error {
                        Text(error).font(Typo.body).foregroundStyle(Palette.danger).padding(16).frame(maxWidth: .infinity, alignment: .leading)
                            .background(Palette.danger.opacity(0.10), in: RoundedRectangle(cornerRadius: 20, style: .continuous))
                    }
                }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 8).padding(.bottom, 150)
        }
        .pageBackground()
        .pageTitle(T("Zuschläge"))
        .refreshable { await load() }
        .task { await load() }
        .safeAreaInset(edge: .bottom) {
            if loaded, !failed, dirty || saved {
                PrimaryButton(title: saved ? T("Gespeichert") : T("Speichern"), isLoading: saving, isEnabled: dirty) { save() }
                    .padding(.horizontal, Metrics.pagePadding).padding(.bottom, 96)
            }
        }
    }

    /// Woher die Sätze kommen: aus dem Arbeitsvertrag oder dem Tarif. Hier wird eingetragen, was dort vereinbart ist, und von hier
    /// geht es zu den Verträgen (Stefan, 02.01.2027: „rechtlicher, mit Vertrag kombinieren").
    private var source: some View {
        NavigationLink { ContractsNativeView() } label: {
            HStack(spacing: 14) {
                Image("i3d-vertrag").resizable().scaledToFit().frame(width: 30, height: 30)
                VStack(alignment: .leading, spacing: 2) {
                    Text(T("Die Sätze kommen aus dem Vertrag")).font(.pt(15, .semibold)).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.85)
                    Text(T("Trag ein, was im Arbeitsvertrag oder Tarif steht. Zu den Verträgen.")).font(.pt(14, .medium)).foregroundStyle(Palette.soft)
                        .multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                }
                Spacer(minLength: 0)
            }
            .padding(.horizontal, 18).padding(.vertical, 14).frame(maxWidth: .infinity, alignment: .leading).cardGround(22).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
    }

    /// Ein Zuschlag. Die Stufen stehen in einem festen Raster, vier nebeneinander und alle gleich breit: vorher lief die Reihe rechts aus
    /// der Karte hinaus (Stefan, 02.01.2027: „Container gehen rechts aus der Box").
    private func block(_ key: String, _ title: String, note: String, window: (String, String)?) -> some View {
        let value = pct[key] ?? 0
        let columns = Array(repeating: GridItem(.flexible(), spacing: 8), count: 4)
        return VStack(alignment: .leading, spacing: 14) {
            VStack(alignment: .leading, spacing: 3) {
                HStack(alignment: .firstTextBaseline) {
                    Text(title).font(.pt(18, .semibold)).foregroundStyle(Palette.ink)
                    Spacer(minLength: 8)
                    Text(value == 0 ? T("Aus") : "+" + percent(value)).font(.fixed(18, .bold)).foregroundStyle(value == 0 ? Palette.soft : Palette.ink)
                        .contentTransition(.numericText())
                }
                Text(note).font(.pt(14, .medium)).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
            }
            LazyVGrid(columns: columns, spacing: 8) {
                ForEach(steps, id: \.self) { s in
                    let on = value == s
                    Button { Haptics.select(); withAnimation(.schifta) { pct[key] = s; touched(key + "Pct") } } label: {
                        Text(s == 0 ? T("Aus") : percent(s)).font(.fixed(15, .semibold)).foregroundStyle(on ? Palette.pickedInk : Palette.ink).lineLimit(1).minimumScaleFactor(0.8)
                            .frame(maxWidth: .infinity, minHeight: 40).background(on ? Palette.picked : Palette.wellKey, in: Capsule()).contentShape(Capsule())
                    }
                    .buttonStyle(PressStyle()).accessibilityAddTraits(on ? .isSelected : [])
                }
                Button { Haptics.select(); withAnimation(.schifta) { pct[key] = max(0, value - 5); touched(key + "Pct") } } label: { stepKey("minus") }.buttonStyle(PressStyle())
                    .accessibilityLabel(T("Weniger"))
                Button { Haptics.select(); withAnimation(.schifta) { pct[key] = min(300, value + 5); touched(key + "Pct") } } label: { stepKey("plus") }.buttonStyle(PressStyle())
                    .accessibilityLabel(T("Mehr"))
            }
            if let window, value > 0 {
                // Passt die Zeile nicht in die Breite (große Schrift), stehen Von und Bis untereinander statt über den Rand.
                ViewThatFits(in: .horizontal) {
                    HStack(spacing: 12) { clock(T("Von"), window.0); clock(T("bis"), window.1); Spacer(minLength: 0) }
                    VStack(alignment: .leading, spacing: 8) { clock(T("Von"), window.0); clock(T("bis"), window.1) }
                }
                .transition(.opacity)
            }
        }
        .padding(18).frame(maxWidth: .infinity, alignment: .leading).cardGround(28)
    }

    private func clock(_ word: String, _ key: String) -> some View {
        HStack(spacing: 10) {
            Text(word).font(Typo.body).foregroundStyle(Palette.soft)
            DatePicker("", selection: time(key), displayedComponents: .hourAndMinute).labelsHidden().environment(\.locale, Locale(identifier: "de_DE"))
        }
    }

    private func stepKey(_ symbol: String) -> some View {
        Image(systemName: symbol).font(.mark(14, .bold)).foregroundStyle(Palette.ink).frame(maxWidth: .infinity, minHeight: 40).background(Palette.wellKey, in: Capsule()).contentShape(Capsule())
    }

    private func time(_ key: String) -> Binding<Date> {
        Binding(get: { times[key] ?? Date() }, set: { times[key] = $0; touched(key) })
    }
    private func touched(_ key: String) { changed.insert(key); dirty = true; saved = false; error = nil }

    private func load() async {
        do {
            let r: Answer = try await state.api.get("api/admin/payroll/settings")
            guard let s = r.settings else { failed = true; loaded = true; return }
            pct = ["night": s.nightPct ?? 25, "early": s.earlyPct ?? 0, "sunday": s.sundayPct ?? 50, "holiday": s.holidayPct ?? 100]
            let pairs: [(String, String)] = [("nightFrom", s.nightFrom ?? "20:00"), ("nightTo", s.nightTo ?? "06:00"), ("earlyFrom", s.earlyFrom ?? "04:00"), ("earlyTo", s.earlyTo ?? "06:00")]
            for (k, v) in pairs { times[k] = Self.clock.date(from: v) ?? Date() }
            failed = false; dirty = false; saved = false; changed = []
        } catch is CancellationError { return }
        catch { if loaded, !failed { state.notice = state.handle(error) } else { failed = true } }
        loaded = true
    }

    private func save() {
        guard !saving, !changed.isEmpty else { return }
        saving = true; error = nil
        var body: [String: Any] = [:]
        for k in ["night", "early", "sunday", "holiday"] where changed.contains(k + "Pct") { body[k + "Pct"] = pct[k] ?? 0 }
        for k in ["nightFrom", "nightTo", "earlyFrom", "earlyTo"] where changed.contains(k) { if let d = times[k] { body[k] = Self.clock.string(from: d) } }
        let payload: [String: Any] = ["settings": body], sent = changed
        Task {
            do {
                let _: Ok = try await state.api.request("PUT", "api/admin/payroll/settings", body: payload)
                Haptics.notify(.success)
                // Was während des Speicherns noch geändert wurde, bleibt offen.
                withAnimation(.schifta) { if changed == sent { changed = []; dirty = false; saved = true } }
            } catch {
                let text = state.handle(error)
                self.error = text.isEmpty ? T("Das Speichern hat nicht geklappt. Bitte versuch es noch einmal.") : text
            }
            saving = false
        }
    }
}
