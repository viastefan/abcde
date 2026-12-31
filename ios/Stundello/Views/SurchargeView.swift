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
                    block("night", T("Nacht"), window: ("nightFrom", "nightTo"))
                    block("early", T("Früh"), window: ("earlyFrom", "earlyTo"))
                    block("sunday", T("Sonntag"), window: nil)
                    block("holiday", T("Feiertag"), window: nil)
                    Text(T("Gilt für alle im Team. Jede Person bekommt Bescheid, wenn du etwas änderst.")).font(Typo.body).foregroundStyle(Palette.soft)
                        .fixedSize(horizontal: false, vertical: true)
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

    private func block(_ key: String, _ title: String, window: (String, String)?) -> some View {
        let value = pct[key] ?? 0
        return VStack(alignment: .leading, spacing: 14) {
            HStack(alignment: .firstTextBaseline) {
                Text(title).font(.pt(18, .semibold)).foregroundStyle(Palette.ink)
                Spacer(minLength: 8)
                Text(value == 0 ? T("Aus") : "+" + percent(value)).font(.fixed(18, .bold)).foregroundStyle(value == 0 ? Palette.soft : Palette.link)
                    .contentTransition(.numericText())
            }
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    ForEach(steps, id: \.self) { s in
                        let on = value == s
                        Button { Haptics.select(); withAnimation(.schifta) { pct[key] = s; touched(key + "Pct") } } label: {
                            Text(s == 0 ? T("Aus") : percent(s)).font(.fixed(15, .semibold)).foregroundStyle(on ? Palette.pickedInk : Palette.ink)
                                .padding(.horizontal, 14).frame(minHeight: 40).background(on ? Palette.picked : Palette.wellKey, in: Capsule())
                        }
                        .buttonStyle(PressStyle()).accessibilityAddTraits(on ? .isSelected : [])
                    }
                    Button { Haptics.select(); withAnimation(.schifta) { pct[key] = max(0, value - 5); touched(key + "Pct") } } label: { stepKey("minus") }.buttonStyle(PressStyle())
                        .accessibilityLabel(T("Weniger"))
                    Button { Haptics.select(); withAnimation(.schifta) { pct[key] = min(300, value + 5); touched(key + "Pct") } } label: { stepKey("plus") }.buttonStyle(PressStyle())
                        .accessibilityLabel(T("Mehr"))
                }
            }
            .scrollClipDisabled()
            if let window, value > 0 {
                HStack(spacing: 12) {
                    Text(T("Von")).font(Typo.body).foregroundStyle(Palette.soft)
                    DatePicker("", selection: time(window.0), displayedComponents: .hourAndMinute).labelsHidden().environment(\.locale, Locale(identifier: "de_DE"))
                    Text(T("bis")).font(Typo.body).foregroundStyle(Palette.soft)
                    DatePicker("", selection: time(window.1), displayedComponents: .hourAndMinute).labelsHidden().environment(\.locale, Locale(identifier: "de_DE"))
                    Spacer(minLength: 0)
                }
                .transition(.opacity)
            }
        }
        .padding(18).frame(maxWidth: .infinity, alignment: .leading).cardGround(28)
    }

    private func stepKey(_ symbol: String) -> some View {
        Image(systemName: symbol).font(.mark(14, .bold)).foregroundStyle(Palette.ink).frame(width: 44, height: 40).background(Palette.wellKey, in: Capsule())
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
