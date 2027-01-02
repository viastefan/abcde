import SwiftUI

// Schicht starten per Stimme (Stefan, 02.01.2027, Punkt 62): Orb tippen, „Schicht starten" sagen. Nello ordnet auf dem Gerät zu; gibt es
// mehrere mögliche Schichten, fragt er mit kurzer Auswahl „Welche?". Dann geht der Wunsch an „Heute" (`AppState.voiceStart`), und dort
// drückt sich die Start-Taste sichtbar selbst: derselbe Weg, dieselben Sperren (Ort, Zeit, Freigabe) wie beim Tipp.
// Den Start löst der Mensch aus, mit seiner Stimme in der App. Kein Konnektor und kein fremdes Modell setzt diesen Wert.

/// Der Wunsch, eine Schicht an diesem Objekt jetzt zu starten.
struct VoiceStart: Equatable {
    let site: String
    /// Der geplante Einsatz von heute, wenn es einen gibt.
    var entryId: String?
    let at: Date
}

extension VoiceStart {
    /// Die heutigen Einsätze, die noch nicht vorbei sind: zuerst gefragt bei „Welche?".
    @MainActor static func todays(_ state: AppState, day: String) -> [ScheduleEntry] {
        state.schedule.filter { $0.date == day && !$0.place(state.sites).isEmpty }.sorted { ($0.startTime ?? "") < ($1.startTime ?? "") }
    }
    @MainActor static func make(_ site: String, _ state: AppState, day: String) -> VoiceStart {
        let entry = todays(state, day: day).first { $0.place(state.sites).lowercased() == site.lowercased() }
        return VoiceStart(site: site, entryId: entry?.id, at: Date())
    }
    /// Woraus bei „Welche?" gewählt wird. Eine Kraft wählt nur aus dem, was heute für sie geplant ist (die Objekte gehören der Leitung,
    /// Stefan, 02.01.2027, Punkt 1); die Leitung sieht danach auch ihre übrigen Objekte.
    @MainActor static func choices(_ state: AppState, day: String) -> [String] {
        let planned = todays(state, day: day).map { $0.place(state.sites) }
        let all = state.lens == .admin ? planned + state.sites.map(\.name) : planned
        return all.reduce(into: [String]()) { out, n in if !out.contains(n) { out.append(n) } }
    }
    /// Die Antwort auf „Welche?": ein Name aus der Auswahl im Satz, nur auf dem Gerät gesucht.
    @MainActor static func named(_ text: String, _ state: AppState, day: String) -> String? {
        let names = choices(state, day: day)
        if let hit = NelloDesk.site(in: text, names) { return hit }
        // Ein einzelnes Wort genügt, wenn es nur zu einem Objekt passt („Praxis").
        let words = text.lowercased().components(separatedBy: CharacterSet.alphanumerics.inverted).filter { $0.count > 3 }
        let fits = names.filter { n in words.contains { n.lowercased().contains($0) } }
        return fits.count == 1 ? fits.first : nil
    }
}

/// Im Gespräch: das Objekt steht fest (dann nur noch eine ruhige Zeile, „Heute" übernimmt), oder Nello fragt „Welche?".
struct VoiceStartCard: View {
    let wish: ShiftWish
    let pick: (String) -> Void
    @EnvironmentObject private var state: AppState

    private var todays: [ScheduleEntry] { VoiceStart.todays(state, day: wish.day) }
    private var names: [String] { VoiceStart.choices(state, day: wish.day) }
    private func line(_ name: String) -> String {
        todays.first { $0.place(state.sites) == name }.map { T("Heute geplant, %@", $0.timeRange) } ?? T("Heute nicht geplant")
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            if let site = wish.site {
                row(site).padding(.horizontal, 8).padding(.vertical, 7)
            } else if names.isEmpty {
                Text(T("Im Plan steht gerade keine weitere Schicht für dich.")).font(Typo.body).foregroundStyle(Palette.soft)
                    .fixedSize(horizontal: false, vertical: true).padding(.horizontal, 8).padding(.vertical, 8)
            } else {
                Text(T("Welche?")).font(.pt(20, .heavy)).tracking(-0.3).foregroundStyle(Palette.ink).padding(.horizontal, 8).padding(.top, 6)
                VStack(spacing: 2) {
                    ForEach(names.prefix(5), id: \.self) { n in
                        Button { Haptics.select(); pick(n) } label: { row(n).padding(.horizontal, 8).padding(.vertical, 7).contentShape(Rectangle()) }
                            .buttonStyle(PressStyle())
                    }
                }
            }
        }
        .padding(8).frame(maxWidth: .infinity, alignment: .leading).cardGround(26).environment(\.onCard, true)
    }

    private func row(_ name: String) -> some View {
        HStack(spacing: 14) {
            SitePhotoBadge(name: name, size: 48)
            VStack(alignment: .leading, spacing: 2) {
                Text(name).font(.pt(17, .bold)).tracking(-0.3).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.8)
                Text(line(name)).font(.pt(15, .medium)).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.85)
            }
            Spacer(minLength: 0)
        }
    }
}

/// Liegt über der App. Solange „Heute" den Wunsch nicht selbst übernimmt, startet dieser Ersatzweg mit denselben Regeln wie die Karte im
/// Gespräch bisher: zu früh heißt warten, ein Einsatz eines anderen Tages fragt nach, vor dem Start kommt immer die kurze Nachfrage, und der
/// Server prüft Ort und Freigabe (`startShift`).
struct VoiceStartHost: ViewModifier {
    @EnvironmentObject private var state: AppState
    @State private var site = ""
    @State private var asking = false
    @State private var startWith: Bool?

    func body(content: Content) -> some View {
        content
            .onChange(of: state.voiceStart) { _, wish in
                guard let wish else { return }
                // Der Start gehört auf „Heute": dorthin wechseln, ein offenes Gespräch mit Nello schließt sich.
                if state.selectedTab != 0 { state.selectedTab = 0 }
                Task { @MainActor in
                    try? await Task.sleep(for: .milliseconds(1200))
                    guard state.voiceStart == wish else { return }
                    state.voiceStart = nil
                    fallback(wish)
                }
            }
            .centerPopup(isPresented: $asking, onDismiss: { if let live = startWith { startWith = nil; begin(live: live) } }) {
                StartPopup(site: site) { startWith = $0 }.environmentObject(state)
            }
    }

    private func fallback(_ wish: VoiceStart) {
        guard state.activeShift == nil else { state.notice = T("Deine Schicht läuft schon."); return }
        if let why = state.tooEarly(wish.site) { Haptics.notify(.warning); state.notice = why; return }
        let wanted = wish.site.lowercased(), today = Fmt.dayKey(Date())
        // Ein geplanter Einsatz startet an seinem Tag, wie auf „Heute".
        if state.unplannedOK?.lowercased() != wanted, !state.schedule.contains(where: { $0.date == today && $0.place(state.sites).lowercased() == wanted }),
           let e = state.nextShiftEntries.first(where: { ($0.label ?? $0.title ?? "").lowercased() == wanted }), let d = e.date, d > today {
            Haptics.notify(.warning)
            state.farStart = FarStart(reason: "not-today", label: wish.site, site: wish.site, date: d)
            return
        }
        site = wish.site
        state.voicePress = wish.site
        Haptics.firm()
        Task { @MainActor in
            try? await Task.sleep(for: .milliseconds(420))
            state.voicePress = nil
            asking = true
        }
    }

    private func begin(live: Bool) {
        let label = site
        Task {
            if !live { LiveShare.shared.decline(state) }
            else if state.location.isUndecided { await state.location.requestAuthorization() }
            await state.startShift(label: label)
            guard live, state.activeShift != nil else { return }
            if state.location.isAllowed { await LiveShare.shared.begin(state) }
            else { state.notice = T("Der Standort ist auf diesem iPhone aus. Du kannst ihn in den Einstellungen erlauben.") }
        }
    }
}
