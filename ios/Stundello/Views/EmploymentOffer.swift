import SwiftUI

/// Anstellung gleich nach dem Einladen (Stefan, 30.12.2026, J1): Art, Stundenlohn, Stunden je Woche, Beginn. Die Person bekommt das
/// als Angebot, liest es in der App und unterschreibt dort (`POST api/employment`, `mode: angebot`). Ist sie noch nicht in der Firma
/// (Einladung an ein bestehendes Konto), hängen die Angaben an der Einladung (`POST api/invite/<token>/anstellung`).
/// Lohndaten gehen nie an ein Sprachmodell. Befristete Verträge bleiben Papier (Schriftform) und stehen deshalb nicht zur Wahl.
struct EmploymentOfferSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let email: String
    let name: String
    /// Nur bei einer Einladung, die noch nicht angenommen ist.
    var token: String? = nil
    /// Das Angebot ist raus oder gespeichert.
    var done: () -> Void = {}

    @State private var kind = "Minijob"
    @State private var rate = ""
    @State private var hours = ""
    @State private var starts = false
    @State private var start = Date()
    @State private var busy = false
    @State private var error: String?
    @FocusState private var typing: Bool

    private struct Ok: Decodable { var ok: Bool? }
    /// Die Werte gehen deutsch an den Server, gezeigt werden sie in der Sprache der Person.
    private static let kinds = ["Minijob", "Teilzeit", "Vollzeit", "Werkstudent"]
    private static let arts = ["Minijob": "minijob", "Teilzeit": "teilzeit", "Vollzeit": "vollzeit", "Werkstudent": "werkstudent"]

    private var rateValue: Double? {
        guard let v = Double(rate.replacingOccurrences(of: ",", with: ".").trimmingCharacters(in: .whitespaces)), v > 0, v <= 500 else { return nil }
        return v
    }
    private var hoursValue: Double? {
        guard let v = Double(hours.replacingOccurrences(of: ",", with: ".").trimmingCharacters(in: .whitespaces)), v > 0, v <= 60 else { return nil }
        return v
    }
    private var ready: Bool { rateValue != nil && (hours.trimmingCharacters(in: .whitespaces).isEmpty || hoursValue != nil) }
    private var first: String { name.split(separator: " ").first.map(String.init) ?? name }

    var body: some View {
        FormSheet(title: T("Anstellung"), button: T("Angebot senden"), ready: ready, busy: busy, error: error, go: send) {
            HStack(spacing: 14) {
                Avatar(name: name, size: 52, email: email, opens: false, live: false)
                VStack(alignment: .leading, spacing: 2) {
                    Text(name).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1)
                    Text(T("Liest und unterschreibt in der App.")).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.85)
                }
                Spacer(minLength: 0)
            }
            .padding(14).cardGround(22).environment(\.onCard, true)

            VStack(alignment: .leading, spacing: 10) {
                Text(T("Art")).sectionHead()
                WrapRow(spacing: 8) {
                    ForEach(Self.kinds, id: \.self) { k in PickChip(T(k), on: kind == k) { kind = k } }
                }
            }

            HStack(alignment: .top, spacing: 10) {
                VStack(alignment: .leading, spacing: 8) {
                    Text(T("Stundenlohn")).sectionHead()
                    HStack(spacing: 6) {
                        TextField("0,00", text: $rate).keyboardType(.decimalPad).focused($typing)
                        Text(verbatim: "€").font(Typo.strong).foregroundStyle(Palette.soft)
                    }
                    .fieldStyle()
                }
                VStack(alignment: .leading, spacing: 8) {
                    Text(T("Stunden je Woche")).sectionHead()
                    TextField(T("offen"), text: $hours).keyboardType(.decimalPad).focused($typing).fieldStyle()
                }
            }

            VStack(alignment: .leading, spacing: 4) {
                Toggle(isOn: $starts.animation(.schifta)) { Text(T("Beginn festlegen")).font(Typo.body).foregroundStyle(Palette.ink) }
                    .tint(Palette.calm)
                if starts {
                    DatePicker(T("Erster Tag"), selection: $start, displayedComponents: .date).font(Typo.body).foregroundStyle(Palette.ink)
                        .transition(.opacity)
                }
            }
            .padding(.horizontal, 16).padding(.vertical, 10).cardGround(22).environment(\.onCard, true)
        }
        .presentationDetents(Metrics.tall).schiftaSheet()
    }

    private func send() {
        guard let r = rateValue, !busy else { return }
        typing = false
        busy = true; error = nil
        Task {
            defer { busy = false }
            do {
                if let token, !token.isEmpty {
                    var b: [String: Any] = ["art": Self.arts[kind] ?? "minijob", "stundenlohn": r, "befristet": false]
                    if let h = hoursValue { b["stundenJeWoche"] = h }
                    if starts { b["beginn"] = Fmt.dayKey(start) }
                    let _: Ok = try await state.api.request("POST", "api/invite/\(token)/anstellung", body: b)
                    state.notice = T("Gespeichert. %@ sieht die Angaben beim Annehmen.", first)
                } else {
                    var b: [String: Any] = ["email": email.lowercased(), "hourlyRate": r, "kind": kind, "mode": "angebot"]
                    if let h = hoursValue { b["hoursPerWeek"] = h }
                    if starts { b["startDate"] = Fmt.dayKey(start) }
                    let _: Ok = try await state.api.request("POST", "api/employment", body: b)
                    state.notice = T("Angebot ist raus. %@ unterschreibt in der App.", first)
                }
                Haptics.notify(.success)
                done()
                dismiss()
            } catch {
                Haptics.notify(.error)
                self.error = state.handle(error)
            }
        }
    }
}

/// „Start erst nach Unterschrift" (Stefan, 30.12.2026, J4): Die Firma startet Schichten erst mit unterschriebenem Vertrag.
/// Das Blatt sagt das in einem Satz und führt mit einem Tipp zum Vertrag.
struct SignFirstSheet: View {
    @EnvironmentObject private var state: AppState
    @State private var open = false

    var body: some View {
        NavigationStack {
            FootScroll {
                VStack(alignment: .leading, spacing: 12) {
                    Image("i3d-vertrag").resizable().scaledToFit().frame(width: 56, height: 56).accessibilityHidden(true)
                    Text(T("Erst unterschreiben")).sheetTitle()
                    Text(T("Deine Firma startet Schichten erst mit unterschriebenem Vertrag. Das dauert eine Minute."))
                        .font(Typo.body).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
                }
                .frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal, 24).padding(.top, Metrics.gripSpace)
            } foot: {
                PrimaryButton(title: T("Vertrag öffnen"), solid: true) { Haptics.tap(); open = true }
            }
            .pageBackground()
            .navigationDestination(isPresented: $open) { ProtectionView() }
        }
        .presentationDetents([.height(340), .large]).schiftaSheet()
    }
}
