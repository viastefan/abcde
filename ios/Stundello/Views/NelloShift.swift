import SwiftUI

/// „Ich starte jetzt hier in der Praxis": aus dem Satz wird eine Schicht-Karte im Gespräch (Stefan, 28.12.2026, 15:45). Nello bereitet vor,
/// starten und beenden tut immer der Mensch mit einem Tipp. Alles bleibt auf dem Gerät, kein Sprachmodell liest mit.
struct ShiftWish: Codable, Equatable {
    enum Kind: String, Codable { case start, pause, resume, end }
    var kind: Kind
    var site: String?
    /// Nur am selben Tag lässt sich die Karte noch bedienen.
    var day: String

    /// Nur kurze Sätze über die eigene Schicht. Fragen und Sätze über andere gehen wie immer an Nello.
    @MainActor static func read(_ text: String, _ state: AppState) -> ShiftWish? {
        let t = " " + text.lowercased().replacingOccurrences(of: "[^\\p{L}\\p{N}? ]", with: " ", options: .regularExpression) + " "
        guard text.count <= 90, !t.contains("?") else { return nil }
        func has(_ p: String) -> Bool { t.range(of: p, options: .regularExpression) != nil }
        let today = Fmt.dayKey(Date())
        // Morgen oder an einem anderen Tag ist Planung, kein Start.
        if has(" (morgen|übermorgen|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag|tomorrow|jutro|завтра) ") { return nil }
        let end = has(" (schicht|arbeit) (jetzt |bitte )?(beenden|stoppen|fertig) | (beende|stoppe) (jetzt |bitte )?(die |meine )?(schicht|arbeit) | mache? (jetzt )?feierabend |^ (jetzt |ich mache )?feierabend (machen )?$| ich bin (jetzt |hier )?fertig | (end|stop|finish) (my |the )?shift | i m done (for today )?$| kończę( zmianę| pracę)? | (закончить|завершить) смену | я закончила? ")
        let resume = has(" (pause (ist )?(vorbei|beenden|zu ende)|weiter gehts|weiter geht s|ich mache (jetzt )?weiter|weiterarbeiten) | (end|finish) (my )?break | back to work | koniec przerwy | (конец перерыва|продолжаю) ")
        let pause = has(" (ich mache (jetzt |kurz )?(eine )?pause|pause (starten|machen)|mach (jetzt |eine )?pause|starte (eine |meine )?pause) | (take|start) (a |my )?break | (robię|zaczynam) przerwę | (делаю|начинаю) перерыв ")
        let start = has(" (ich (starte|beginne|fange|fang) (jetzt|hier|heute|(die |meine )?schicht|in|im|bei|an|mit der (arbeit|schicht))|schicht (jetzt |bitte )?(starten|beginnen|anfangen)|(starte|beginne) (jetzt |bitte )?(die |meine |eine )?schicht|ich bin (jetzt )?(da|vor ort|angekommen)) | i m (starting|here) | start (my |the )?shift | zaczynam( zmianę| pracę)? | (начинаю|начать смену|я на месте) ")
        let kind: Kind? = resume ? .resume : pause ? .pause : end ? .end : start ? .start : nil
        guard let kind else { return nil }
        return ShiftWish(kind: kind, site: kind == .start ? place(t, state, today) : nil, day: today)
    }

    /// Welches Objekt ist gemeint? Erst der Name im Satz, dann der heutige Plan, dann das einzige Objekt.
    @MainActor private static func place(_ t: String, _ state: AppState, _ today: String) -> String? {
        let scored = state.sites.map { s -> (String, Int) in
            let words = s.name.lowercased().components(separatedBy: CharacterSet.alphanumerics.inverted).filter { $0.count > 2 }
            return (s.name, words.filter { t.contains(" " + $0 + " ") }.reduce(0) { $0 + $1.count })
        }
        if let best = scored.max(by: { $0.1 < $1.1 }), best.1 > 0, scored.filter({ $0.1 == best.1 }).count == 1 { return best.0 }
        let plan = state.schedule.filter { $0.date == today }.map { $0.place(state.sites) }.filter { !$0.isEmpty }
        if Set(plan).count == 1 { return plan.first }
        return state.sites.count == 1 ? state.sites.first?.name : nil
    }

    /// Was Nello dazu sagt.
    @MainActor func words(_ state: AppState) -> String {
        let runs = state.activeShift != nil
        switch kind {
        case .start: return runs ? T("Deine Schicht läuft schon.") : site == nil ? T("Gern. In welchem Objekt bist du?") : T("Alles bereit. Ein Tipp, und deine Zeit läuft.")
        case .pause: return runs ? T("Hier ist deine Schicht. Tippe auf Pause.") : T("Gerade läuft keine Schicht.")
        case .resume: return runs ? T("Schön. Tippe auf Weiter, dann zählt die Zeit wieder.") : T("Gerade läuft keine Schicht.")
        case .end: return runs ? T("Gut gemacht. Tippe auf Beenden, wenn alles fertig ist.") : T("Gerade läuft keine Schicht.")
        }
    }
}

struct NelloShiftCard: View {
    let wish: ShiftWish
    /// Schließt das Gespräch: Hinweise zum Standort und der Feierabend-Gruß stehen auf „Heute".
    var leave: () -> Void

    @EnvironmentObject private var state: AppState
    @State private var chosen: String?
    @State private var asking = false
    @State private var ending: Shift?
    @State private var worked: String?

    private var site: String? { chosen ?? wish.site }
    private var plan: ScheduleEntry? { state.schedule.first { $0.date == wish.day && $0.place(state.sites).lowercased() == (site ?? "").lowercased() } }

    var body: some View {
        Group {
            if let s = state.activeShift { running(s) }
            else if let worked { done(worked) }
            else if wish.kind == .start { if site == nil { choices } else { ready } }
        }
        .animation(.schifta, value: state.activeShift?.id)
        .animation(.schifta, value: chosen)
        .alert(T("Live-Standort einschalten?"), isPresented: $asking) {
            Button(T("Einschalten und starten")) { begin(live: true) }
            Button(T("Ohne Live-Standort starten")) { begin(live: false) }
            Button(T("Abbrechen"), role: .cancel) {}
        } message: {
            Text(T("%@. Deine Zeit läuft ab jetzt.", site ?? "") + "\n" + T("Geteilt wird nur während der Schicht und nur, solange die App offen ist."))
        }
        .sheet(item: $ending) { s in
            EndShiftSheet(shift: s) { reason in
                Haptics.notify(.success)
                worked = Fmt.duration(ms: s.netMs())
                Task { await state.shiftAction("stop", shift: s, earlyReason: reason) }
                leave()
            }
            .environmentObject(state)
        }
        // „Nicht am Objekt" und „Erst unterschreiben" zeigt die Hauptansicht: erst dieses Gespräch schließen, dann dort aufgehen lassen.
        .onChange(of: state.farStart) { _, f in if let f { state.farStart = nil; leave(); later { state.farStart = f } } }
        .onChange(of: state.signFirst) { _, on in if on { state.signFirst = false; leave(); later { state.signFirst = true } } }
    }

    private func later(_ go: @escaping @MainActor () -> Void) { Task { @MainActor in try? await Task.sleep(for: .milliseconds(650)); go() } }

    private func head(_ name: String, _ line: String) -> some View {
        HStack(spacing: 14) {
            SitePhotoBadge(name: name, size: 52)
            VStack(alignment: .leading, spacing: 2) {
                Text(name).font(.pt(18, .bold)).tracking(-0.3).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.8)
                Text(line).font(.pt(15, .medium)).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
            }
            Spacer(minLength: 0)
        }
    }

    private var ready: some View {
        VStack(alignment: .leading, spacing: 16) {
            head(site ?? "", plan.map { T("Heute geplant, %@", $0.timeRange) } ?? T("Heute nicht geplant"))
            // Dieselbe Regel wie auf „Heute": eine Kraft startet frühestens zehn Minuten vorher.
            if let why = state.tooEarly(site) {
                Text(why).font(.pt(15, .medium)).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
            } else {
                BigButton(title: T("Schicht starten"), busy: state.busyShift) { Haptics.firm(); asking = true }
            }
        }
        .padding(16).cardGround(26).environment(\.onCard, true)
    }

    /// Mehrere Objekte und keines genannt: antippen genügt.
    private var choices: some View {
        let today = state.schedule.filter { $0.date == wish.day }.map { $0.place(state.sites) }.filter { !$0.isEmpty }
        let names = (today + state.sites.map(\.name)).reduce(into: [String]()) { out, n in if !out.contains(n) { out.append(n) } }
        return VStack(spacing: 2) {
            ForEach(names.prefix(6), id: \.self) { n in
                Button { Haptics.select(); chosen = n } label: {
                    head(n, today.contains(n) ? T("Heute geplant") : T("Heute nicht geplant")).padding(.horizontal, 8).padding(.vertical, 7).contentShape(Rectangle())
                }
                .buttonStyle(PressStyle())
            }
        }
        .padding(8).cardGround(26)
    }

    private func running(_ s: Shift) -> some View {
        let rest = s.status == "paused"
        return VStack(alignment: .leading, spacing: 16) {
            head(s.label ?? T("Schicht"), rest ? T("Pause") : s.startDate.map { T("Läuft seit %@", Fmt.time($0)) } ?? "")
            TimelineView(.periodic(from: .now, by: 1)) { c in
                let sec = Int(max(0, s.netMs(now: c.date)) / 1000)
                Text(verbatim: String(format: "%d:%02d:%02d", sec / 3600, sec / 60 % 60, sec % 60))
                    .font(.fixed(44, .heavy)).tracking(-1.4).monospacedDigit().foregroundStyle(rest ? Palette.soft : Palette.ink).contentTransition(.numericText())
            }
            HStack(spacing: 10) {
                key(rest ? T("Weiter") : T("Pause"), rest ? "play.fill" : "pause.fill", main: wish.kind != .end) { Task { await state.shiftAction(rest ? "resume" : "pause", shift: s) } }
                key(T("Beenden"), "stop.fill", main: wish.kind == .end) { ending = s }
            }
            .disabled(state.busyShift)
        }
        .padding(16).cardGround(26).environment(\.onCard, true)
    }

    private func done(_ time: String) -> some View {
        HStack(spacing: 12) {
            Image(systemName: "checkmark").font(.mark(18, .bold)).foregroundStyle(TagTone.green.ink)
            Text(T("Fertig nach %@", time)).font(Typo.strong).foregroundStyle(Palette.ink)
            Spacer(minLength: 0)
        }
        .padding(18).cardGround(24)
    }

    private func key(_ title: String, _ symbol: String, main: Bool, _ go: @escaping () -> Void) -> some View {
        Button { Haptics.firm(); go() } label: {
            Label(title, systemImage: symbol).font(.pt(17, .semibold)).foregroundStyle(main ? Palette.pickedInk : Palette.ink).lineLimit(1).minimumScaleFactor(0.85)
                .frame(maxWidth: .infinity, minHeight: 46).background(main ? Palette.picked : Palette.fill, in: Capsule())
        }
        .buttonStyle(PressStyle())
    }

    private func begin(live: Bool) {
        Task {
            if !live { LiveShare.shared.decline(state) }
            else if state.location.isUndecided { await state.location.requestAuthorization() }
            await state.startShift(label: site)
            guard live, state.activeShift != nil else { return }
            if state.location.isAllowed { await LiveShare.shared.begin(state) }
            else { state.notice = T("Der Standort ist auf diesem iPhone aus. Du kannst ihn in den Einstellungen erlauben.") }
        }
    }
}
