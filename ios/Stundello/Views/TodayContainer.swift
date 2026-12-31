import SwiftUI

/// „Heute" als ein großer Container: Tagesplan mit allen Objekten des Tages (Zeit, Adresse,
/// Status), darin der farbige Start-Container für das gewählte Objekt. Mehrere Objekte an einem
/// Tag: das erste offene ist vorgewählt, ein Tipp auf ein anderes wählt es zum Starten. Beenden
/// hakt das Objekt ab, das nächste offene wird automatisch vorgewählt.
struct TodayContainer: View {
    @EnvironmentObject private var state: AppState
    let isLead: Bool
    /// Team-Stand der Leitung: wer gerade an welchem Objekt arbeitet.
    var overview: [OverviewMember] = []
    @Binding var selectedSite: String?
    let onStart: () -> Void
    let onPause: () -> Void
    let onResume: () -> Void
    let onEnd: () -> Void
    let onOpen: (ShiftTarget) -> Void
    /// Anderes Objekt: vor dem Start oder bei laufender Schicht.
    var onPlace: (() -> Void)? = nil
    /// Holt die eben geöffnete Schicht oben ins Bild.
    var onReveal: () -> Void = {}
    /// Meldet der Seite, dass die offenen Aufgaben schon hier stehen.
    var tasksOnTop: Binding<Bool> = .constant(false)

    @State private var selectedId: String?
    @State private var invitations: [Invitation] = []
    @State private var freshNames: Set<String> = []
    /// Hochzählen der Tages-Stunden im Erledigt-Zustand: Zwischenstand und für welche Summe schon gezählt wurde.
    @State private var counted: Int? = 0
    @State private var countedFor = -1
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    /// Neu angelegt, noch nie geplant und noch nicht bearbeitet: steht trotzdem schon hier (nur Leitung).
    private var fresh: [JobSite] {
        guard isLead, state.activeShift == nil else { return [] }
        // Ob jemand anderes dort schon eingeteilt ist, weiß nur der Server. Der eigene Plan kommt sofort dazu.
        let used = Set(state.schedule.map { name($0).lowercased() } + state.shifts.compactMap { $0.label?.lowercased() })
        return state.sites.filter { freshNames.contains($0.name.lowercased()) && !used.contains($0.name.lowercased()) }
        .sorted { ($0.addedAt ?? "") > ($1.addedAt ?? "") }
    }
    /// Im Fenster gewählt, steht aber nicht im Plan von heute: bekommt die große Karte, startet aber noch nicht.
    private var elsewhere: String? {
        guard state.activeShift == nil, let n = selectedSite, !n.isEmpty, state.sites.contains(where: { $0.name.lowercased() == n.lowercased() }),
              !entries.contains(where: { name($0).lowercased() == n.lowercased() }), !fresh.contains(where: { $0.name.lowercased() == n.lowercased() }) else { return nil }
        return n
    }
    /// Nach Feierabend geöffnet, aus „Als Nächstes" oder über „Ort ändern": steht dann ganz oben, alles andere darunter.
    @State private var openNext = false
    private var opened: String? {
        if let own = elsewhere { return own }
        guard openNext, allDone, let n = after.map({ name($0) }), !n.isEmpty else { return nil }
        return n
    }
    private func close() {
        withAnimation(.spring(response: 0.45, dampingFraction: 0.88)) { openNext = false; selectedSite = current.map { name($0) } }
    }
    /// Die Karte ganz oben: aufgeklappte nächste Schicht oder eine laufende, die nicht im Plan von heute steht. Beides ist dieselbe
    /// Karte an derselben Stelle, darum springt beim Starten nichts (Stefan, 26.12.2026, 11:05).
    private var stageSite: String? { looseShift ? (state.activeShift?.label ?? "") : (state.activeShift == nil ? opened : nil) }
    private func openedCard(_ own: String) -> some View {
        let live = state.activeShift != nil
        // Folgt die schmale „gearbeitet"-Zeile, rückt sie an die Taste heran statt mit doppeltem Rand darunter zu hängen (M31).
        let tight = !live && !todayDone.isEmpty && doneSmall && allDone
        return ShiftCard(shift: state.activeShift, overview: isLead ? overview : [], chosen: live ? nil : own, sites: state.sites, selectedSite: $selectedSite, busy: state.busyShift,
                  onStart: { startAt(own) }, onPause: onPause, onResume: onResume, onEnd: onEnd, onPlace: onPlace, onCalendar: openMonth, progress: progress, onClose: allDone ? { close() } : nil)
            .contentShape(RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous))
            // Ein Tipp auf die Karte zeigt wie bisher die Einzelheiten des Einsatzes.
            .onTapGesture {
                if live { onOpen(.active) }
                else if let e = state.nextShiftEntries.first(where: { name($0).lowercased() == own.lowercased() }) { onOpen(.entry(e)) }
                else if entries.isEmpty { onOpen(.idle) }
            }
            .padding(.bottom, tight ? -12 : 0)
            .transition(.asymmetric(insertion: .offset(y: 180).combined(with: .opacity), removal: .offset(y: 120).combined(with: .opacity)))
    }
    private func startAt(_ site: String) {
        selectedSite = site
        DispatchQueue.main.async { onStart() }
    }

    private func freshCard(_ s: JobSite) -> some View {
        ShiftCard(shift: nil, overview: overview, fresh: s.name, invitations: invitations, sites: state.sites, selectedSite: $selectedSite, busy: state.busyShift,
                  onStart: { startAt(s.name) }, onPause: onPause, onResume: onResume, onEnd: onEnd, onPlace: onPlace, onCalendar: openMonth)
            .transition(.asymmetric(insertion: .scale(scale: 0.96).combined(with: .opacity), removal: .opacity))
    }
    /// Neben geplanten Schichten oder einem zweiten neuen Objekt genügt eine Zeile.
    private func freshRow(_ s: JobSite) -> some View {
        HStack(spacing: 12) {
            SitePhotoBadge(name: s.name, size: 44, mark: true)
            VStack(alignment: .leading, spacing: 2) {
                // Objektnamen stehen in einer Zeile, lieber etwas kleiner als abgeschnitten.
                Text(s.name).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.7)
                Text(T("Noch keine Schicht")).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(1)
            }
            Spacer(minLength: 8)
            Button { Haptics.firm(); startAt(s.name) } label: {
                Image(systemName: "play.fill").font(.mark(14, .heavy)).foregroundStyle(Palette.ink).frame(width: 42, height: 42).background(Palette.ink.opacity(0.06), in: Circle())
            }
            .buttonStyle(PressStyle()).disabled(state.busyShift).accessibilityLabel(T("%@ starten", s.name))
        }
        .padding(.horizontal, 16).padding(.vertical, 13)
        .frame(maxWidth: .infinity)
        // Wie jeder zweite Container unter der großen Karte: dezentes Grau (Stefan, 31.12.2026, 01:02; davor 00:45 „normal weiß").
        .background(Palette.ink.opacity(0.045), in: RoundedRectangle(cornerRadius: 30, style: .continuous))
        .transition(.opacity)
    }

    private var today: String { Fmt.dayKey(Date()) }

    private var entries: [ScheduleEntry] {
        state.schedule.filter { $0.date == today }.sorted { ($0.startTime ?? "") < ($1.startTime ?? "") }
    }

    private func name(_ e: ScheduleEntry) -> String { (e.label ?? e.title ?? "").trimmingCharacters(in: .whitespaces) }

    private enum Status { case open, running, done }

    /// Jede beendete Schicht hakt genau EINEN Einsatz ab, und nur einen, den es da schon gab.
    /// Teilt die Leitung denselben Ort danach noch einmal ein, steht er frisch hier (wie Clock.tsx).
    private var doneIds: Set<String> {
        var out = Set<String>()
        let done = state.shifts
            .filter { $0.isDone && ($0.startDate.map { Calendar.current.isDateInToday($0) } ?? false) }
            .sorted { ($0.startDate ?? .distantPast) < ($1.startDate ?? .distantPast) }
        for s in done {
            let n = (s.label ?? "").trimmingCharacters(in: .whitespaces).lowercased()
            let end = s.endDate ?? Date()
            if let hit = entries.first(where: { e in
                !out.contains(e.id) && name(e).lowercased() == n && (ISODate.parse(e.createdAt).map { $0 <= end } ?? true)
            }) { out.insert(hit.id) }
        }
        return out
    }

    private func status(_ e: ScheduleEntry) -> Status {
        if doneIds.contains(e.id) { return .done }
        if let a = state.activeShift, (a.label ?? "").lowercased() == name(e).lowercased() { return .running }
        return .open
    }

    /// Frisch von der Leitung eingeteilt: trägt ein paar Stunden lang „Neu".
    private func isNew(_ e: ScheduleEntry) -> Bool {
        guard let by = e.assignedBy, !by.isEmpty, by.lowercased() != (state.me?.email ?? "").lowercased(),
              let made = ISODate.parse(e.createdAt) else { return false }
        return now.timeIntervalSince(made) < 6 * 3600
    }

    /// Was jetzt dran ist, kommt vor dem, dessen Zeit schon um ist.
    private var nextOpen: ScheduleEntry? {
        let c = Calendar.current.dateComponents([.hour, .minute], from: now)
        let hm = String(format: "%02d:%02d", c.hour ?? 0, c.minute ?? 0)
        let open = entries.filter { status($0) == .open }
        return open.first(where: { e in
            guard let end = e.endTime, !end.isEmpty else { return true }
            return end < (e.startTime ?? "") || end > hm
        }) ?? open.first
    }

    /// Läuft eine Schicht, die zu keinem Plan-Eintrag passt (z. B. ohne Objekt)?
    private var looseShift: Bool {
        guard let a = state.activeShift else { return false }
        return !entries.contains { name($0).lowercased() == (a.label ?? "").lowercased() && status($0) != .done }
    }

    private var current: ScheduleEntry? {
        if let a = state.activeShift {
            let mine = entries.filter { name($0).lowercased() == (a.label ?? "").lowercased() }
            return mine.first(where: { status($0) != .done }) ?? mine.first
        }
        if let id = selectedId, let e = entries.first(where: { $0.id == id }), status(e) != .done { return e }
        return nextOpen ?? entries.first
    }

    /// Eben beendet: bleibt fünf Minuten als kleine Zeile stehen und steht danach nur
    /// noch im Stundenzettel (Stefan, 15.12.2026).
    private var ended: [Shift] {
        state.shifts
            .filter { $0.isDone && ($0.endDate.map { now.timeIntervalSince($0) < 300 } ?? false) }
            .sorted { ($0.endDate ?? .distantPast) > ($1.endDate ?? .distantPast) }
    }
    private var endedToday: Bool {
        state.shifts.contains { $0.isDone && ($0.endDate.map { Calendar.current.isDateInToday($0) } ?? false) }
    }

    private var doneCount: Int { entries.filter { status($0) == .done }.count }

    /// Alles für heute ist erledigt und es läuft nichts mehr.
    private var allDone: Bool {
        guard state.activeShift == nil else { return false }
        // Auch ohne Plan zählt, was heute gearbeitet wurde: vorher stand dann nur „Noch eine Schicht starten" da (Szene 13).
        if entries.isEmpty { return !todayDone.isEmpty && !again && fresh.isEmpty }
        return doneCount == entries.count
    }

    /// Eine Zeile unter den Objekten des Tages: was mit der heutigen Zeit ist.
    private var standing: AnyView? {
        let done = todayDone
        guard !done.isEmpty else { return nil }
        if let back = done.first(where: { $0.approval?.status == "zurueck" }) {
            let why = (back.approval?.comment ?? "").trimmingCharacters(in: .whitespaces)
            // Ein Tipp öffnet die Schicht, dort lässt sich die Zeit korrigieren.
            return AnyView(Button { Haptics.tap(); state.noteTarget = .worked(back.id, nil) } label: {
                HStack(spacing: 10) {
                    Text(why.isEmpty ? T("Die Leitung hat die Zeit zurückgegeben.") : T("Zurückgegeben: %@", why)).font(.pt(15, .medium)).foregroundStyle(Palette.danger)
                        .multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true).frame(maxWidth: .infinity, alignment: .leading)
                    Image(systemName: "chevron.right").font(.mark(13, .semibold)).foregroundStyle(Palette.danger)
                }
                .padding(.horizontal, 14).padding(.vertical, 10)
                .background(Palette.danger.opacity(0.10), in: RoundedRectangle(cornerRadius: 18, style: .continuous)).contentShape(Rectangle())
            }.buttonStyle(PressStyle()))
        }
        let early: String? = done.compactMap { s -> String? in
            switch s.earlyReason { case "fertig": return T("Fertig"); case "abgebrochen": return T("Abgebrochen"); case "abgeloest": return T("Wurde abgelöst"); case "anderes": return T("Anderes"); default: return nil }
        }.first
        let ok = done.allSatisfy { $0.approval?.status == "freigegeben" }
        let text = [early.map { T("Früher beendet: %@", $0) }, ok ? T("Von der Leitung freigegeben") : T("Wartet auf Freigabe")].compactMap { $0 }.joined(separator: " · ")
        return AnyView(Text(text).font(.pt(15, .medium)).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
            .padding(.horizontal, 6).frame(maxWidth: .infinity, alignment: .leading))
    }

    /// Die heute beendeten Schichten, früheste zuerst.
    private var todayDone: [Shift] {
        state.shifts
            .filter { $0.isDone && ($0.endDate.map { Calendar.current.isDateInToday($0) } ?? false) }
            .sorted { ($0.startDate ?? .distantPast) < ($1.startDate ?? .distantPast) }
    }

    /// Alles erledigt (Stefan, 23.12.2026, zweiter Anlauf: „wie Apple, nicht überfordern"): eine große Zahl sagt,
    /// was heute gearbeitet wurde, eine kurze Zeile den Stand, darunter die Objekte des Tages in einer ruhigen Karte.
    /// Kein Haken neben einer Überschrift, kein langer Satz. Ein Tipp öffnet den Stundenzettel.
    private func countUp(to total: Int) async {
        guard total > 1, !reduceMotion, countedFor != total else { counted = nil; countedFor = total; return }
        countedFor = total
        let steps = 14
        for i in 0...steps {
            let t = Double(i) / Double(steps)
            let eased = 1 - pow(1 - t, 3)
            withAnimation(.easeOut(duration: 0.08)) { counted = Int((Double(total) * eased).rounded()) }
            try? await Task.sleep(nanoseconds: 45_000_000)
        }
        counted = nil
        Haptics.tap()
    }

    /// „Sa., 26. Dezember" für die Tageskarte.
    private var shortDay: String {
        let f = DateFormatter()
        f.locale = Locale(identifier: L10n.shared.localeIdentifier)
        f.setLocalizedDateFormatFromTemplate("EEEdMMMM")
        return f.string(from: Date())
    }

    private func openMonth() { state.planAsMonth = true; state.openPlan() }
    private var progress: String? { entries.count > 1 && !allDone ? T("%d von %d erledigt", doneCount, entries.count) : nil }

    private var placeShown: Bool { onPlace != nil && !state.sites.isEmpty && !idleCardShown }

    /// Steht oben eine Schicht offen oder läuft sie, fährt „gearbeitet" auf eine ruhige Zeile zusammen (Stefan, 26.12.2026, 11:04).
    private var doneSmall: Bool { stageSite != nil }
    private var doneStrip: some View {
        let total = max(1, Int((todayDone.reduce(0) { $0 + $1.netMs() } / 60_000).rounded()))
        return Button { Haptics.tap(); state.homeRoute = .hours } label: {
            HStack(spacing: 9) {
                Image(systemName: "checkmark.circle.fill").font(.mark(17, .semibold)).foregroundStyle(Palette.faint)
                Text(T("Heute")).font(.pt(15, .medium)).foregroundStyle(Palette.soft)
                Spacer(minLength: 8)
                Text(short(total) + " " + T("gearbeitet")).font(.pt(15, .semibold)).foregroundStyle(Palette.soft)
            }
            .lineLimit(1).padding(.leading, 14).padding(.trailing, 16).frame(maxWidth: .infinity, minHeight: 48)
            .background(Palette.fill, in: Capsule()).contentShape(Capsule())
        }
        .buttonStyle(PressStyle())
    }

    @AppStorage("heute-abgeschlossen") private var closedDay = ""
    private static var dayKey: String {
        let f = DateFormatter(); f.locale = Locale(identifier: "en_US_POSIX"); f.dateFormat = "yyyy-MM-dd"
        return f.string(from: Date())
    }

    /// Abgeschlossener Tag: eine ruhige Zeile mit Bild des Objekts und der Zeit. Ein Tipp öffnet die Karte wieder.
    private var doneMini: some View {
        let list = todayDone
        let total = Int((list.reduce(0) { $0 + $1.netMs() } / 60_000).rounded())
        let first = doneGroups(list).first?.name ?? ""
        return Button { Haptics.tap(); withAnimation(.schifta) { closedDay = "" } } label: {
            HStack(spacing: 12) {
                if !first.isEmpty { SitePhotoBadge(name: first, size: 40, mark: true) }
                Text(T("Heute abgeschlossen")).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1).frame(maxWidth: .infinity, alignment: .leading)
                Text(short(total)).font(.pt(15, .semibold)).foregroundStyle(Palette.soft).lineLimit(1).fixedSize()
                RowArrow()
            }
            .padding(.horizontal, 16).padding(.vertical, 12).cardGround(24).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle()).accessibilityHint(T("Zeigt die Karte wieder."))
    }

    private var doneCard: some View {
        let list = todayDone
        let total = Int((list.reduce(0) { $0 + $1.netMs() } / 60_000).rounded())
        let groups = doneGroups(list)
        let shown = max(1, min(total, counted ?? total))
        // Die Zahl im Mittelpunkt (Stefan, 25.12.2026, Variante B): nach Feierabend zählt, wie viel es war.
        // Groß die Stunden, darunter ein Balken je Objekt, dann die Objekte, der Ausblick und zwei kleine Kacheln.
        // 26.12.2026, 12:15 (Stefan: „Haken in den Container einbetten mit Farben, allgemein neuartiger"): der blaue Teil füllt die
        // Karte bis an den Rand. Der Haken ist groß in den Verlauf eingelassen, statt als Münze darauf zu liegen, und die Objekte des
        // Tages stehen als Glas-Zeilen im selben Bild. Darunter auf Weiß, was als Nächstes kommt.
        return VStack(alignment: .leading, spacing: 10) {
            VStack(alignment: .leading, spacing: 18) {
                Button { Haptics.tap(); openMonth() } label: {
                    VStack(alignment: .leading, spacing: 1) {
                        Text(T("Heute") + ", " + shortDay).font(.pt(15, .medium)).foregroundStyle(Palette.soft).lineLimit(1)
                        if !list.isEmpty {
                            // Zahl und Wort sind EIN Satz auf einer Grundlinie, mit normalem Wortabstand (Stefan, 26.12.2026, 11:01).
                            // Die Zahl zählt beim Erscheinen einmal hoch (24.12.2026); mit „Bewegung reduzieren" steht sie sofort da.
                            Text("\(Text(shown >= 60 ? String(format: "%d:%02d", shown / 60, shown % 60) : "\(shown)").font(.fixed(40, .heavy)).tracking(-1).foregroundStyle(Palette.ink))\(Text(verbatim: " ").font(.fixed(20, .semibold)))\(Text(isLead && (state.company?.members?.items.count ?? 0) > 1 ? (shown >= 60 ? T("Std. selbst gearbeitet") : T("Min. selbst gearbeitet")) : (shown >= 60 ? T("Std. gearbeitet") : T("Min. gearbeitet"))).font(.fixed(20, .semibold)).foregroundStyle(Palette.soft))")
                                .lineLimit(1).minimumScaleFactor(0.8)
                                .task(id: total) { await countUp(to: total) }
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading).contentShape(Rectangle())
                }
                .buttonStyle(PressStyle()).accessibilityHint(T("Kalender"))
                if !list.isEmpty {
                    Button { Haptics.tap(); state.homeRoute = .hours } label: {
                        VStack(spacing: 12) {
                            ForEach(groups) { grp in
                                // Objektnamen stehen immer in einer Zeile (Regel, Stefan, 26.12.2026, 08:02).
                                HStack(spacing: 10) {
                                    SitePhotoBadge(name: grp.name, size: 40, mark: true)
                                    Text(grp.name).font(.pt(15, .semibold)).lineLimit(1).frame(maxWidth: .infinity, alignment: .leading)
                                    Text(short(grp.minutes)).font(.pt(15, .semibold)).lineLimit(1).fixedSize()
                                }
                                .foregroundStyle(Palette.ink)
                            }
                        }
                        .padding(.leading, 10).padding(.trailing, 16).padding(.vertical, 10)
                        .background(Palette.wellKey, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(PressStyle()).accessibilityHint(T("Stundenzettel"))
                    // Wie es um die Zeit steht (Stefan, 30.12.2026, 16:18): früher beendet und warum, zurückgegeben mit dem Satz der
                    // Leitung, freigegeben oder noch offen. Bei der Leitung selbst steht nichts, ihre Zeit braucht keine Freigabe.
                    if !isLead, let s = standing { s }
                    // Abschließen: die Karte wird für heute zu einer ruhigen Zeile (Stefan, 30.12.2026, 20:08: „wegklicken oder abschließen, dezenter").
                    // Daneben das Protokoll der letzten Schicht als PDF (Stefan, 31.12.2026, 02:39: „nach jeder Schicht auch zu downloaden").
                    HStack(spacing: 8) {
                        if let last = list.max(by: { ($0.endAt ?? "") < ($1.endAt ?? "") }) {
                            ProtocolKey(id: last.id, day: String(last.startAt.prefix(10))) { busy in
                                HStack(spacing: 7) {
                                    if busy { ProgressView().tint(Palette.ink) } else { Image(systemName: "arrow.down.doc").font(.mark(14, .semibold)) }
                                    Text(T("Protokoll")).font(.pt(15, .semibold))
                                }
                                .foregroundStyle(Palette.ink).frame(maxWidth: .infinity, minHeight: 44).background(Palette.wellKey, in: Capsule()).contentShape(Capsule())
                            }
                        }
                        Button { Haptics.tap(); withAnimation(.schifta) { closedDay = Self.dayKey } } label: {
                            Text(T("Abschließen")).font(.pt(15, .semibold)).foregroundStyle(Palette.soft).frame(maxWidth: .infinity, minHeight: 44).background(Palette.wellKey, in: Capsule()).contentShape(Capsule())
                        }
                        .buttonStyle(PressStyle()).accessibilityHint(T("Blendet die Karte für heute aus. Ein Tipp holt sie zurück."))
                    }
                }
            }
            .padding(.horizontal, 14).padding(.top, 22).padding(.bottom, 14)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background {
                let shape = UnevenRoundedRectangle(topLeadingRadius: 38, bottomLeadingRadius: 28, bottomTrailingRadius: 28, topTrailingRadius: 38, style: .continuous)
                // War es nur ein Objekt, trägt die Karte dessen Farbe (Stefan, 26.12.2026, 13:14), sonst die Farbe der App.
                SunkFill(tone: groups.count == 1 ? siteColors.color(for: groups[0].name) : nil, shape: shape)
                    .overlay(alignment: .topTrailing) {
                        SunkCheck().frame(width: 140, height: 104).offset(x: 28, y: -13)
                            .accessibilityElement(children: .ignore)
                            .accessibilityLabel(T("Alles erledigt") + ", " + T("an die Leitung gemeldet"))
                    }
                    .clipShape(shape)
                    // Im Kern des Behälters sitzt der Verlauf bündig, ohne weißen Rahmen darum.
                    .padding(.horizontal, -8).padding(.top, -8)
            }
            // Ist genau diese Schicht oben schon geöffnet, steht sie hier nicht noch einmal (Stefan, 26.12.2026, 10:14).
            if let e = after, opened?.lowercased() != name(e).lowercased() { nextTile(e) }
            // Offene Aufgaben und „Ort ändern" teilen sich eine Zeile (Stefan, 26.12.2026, 08:15). „Ort ändern" steht nur da,
            // wenn es mehr als ein Objekt zur Wahl gibt.
            let counts = countTiles
            let place = placeShown && state.sites.count > 1
            // Nur die Leitung startet frei noch eine Schicht. Wer nichts mehr geplant hat, sieht die Taste nicht (Stefan, 30.12.2026, 04:13).
            if counts.isEmpty, placeShown, isLead, let onPlace {
                // Nichts offen: dann ist die nächste sinnvolle Sache eine weitere Schicht, als ganze Zeile statt allein in der Ecke.
                Button { Haptics.tap(); onPlace() } label: {
                    HStack(spacing: 8) {
                        Image(systemName: "play.fill").font(.mark(13, .bold))
                        Text(T("Noch eine Schicht starten")).font(.pt(15, .semibold)).lineLimit(1)
                    }
                    .foregroundStyle(Palette.ink).frame(maxWidth: .infinity, minHeight: 48).background(Palette.fill, in: Capsule()).contentShape(Capsule())
                }
                .buttonStyle(PressStyle())
            } else if !counts.isEmpty || place {
                HStack(spacing: 8) {
                    if let first = counts.first { countButton(first) } else { Spacer(minLength: 0) }
                    if place, let onPlace {
                        Button { Haptics.tap(); onPlace() } label: {
                            HStack(spacing: 6) {
                                Image(systemName: "play.fill").font(.mark(12, .bold))
                                Text(T("Noch eine Schicht")).font(.pt(15, .semibold)).lineLimit(1).minimumScaleFactor(0.9)
                            }
                            // Beide Tasten der Zeile gleich breit und gleich gebaut (Stefan, 30.12.2026, 15:11).
                            .foregroundStyle(Palette.ink)
                            .padding(.horizontal, 12).frame(maxWidth: .infinity, minHeight: 48)
                            .background(Palette.fill, in: Capsule())
                            .contentShape(Capsule())
                        }
                        .buttonStyle(PressStyle())
                    }
                }
                ForEach(counts.dropFirst()) { c in countButton(c) }
            }
        }
    }

    /// Die Zahl weiß im farbigen Kreis ganz links, dahinter ausgeschrieben, was offen ist (Stefan, 26.12.2026, 09:54).
    private func countButton(_ c: CountTile) -> some View {
        Button { Haptics.tap(); c.run() } label: {
            HStack(spacing: 10) {
                Text(c.title).font(.pt(15, .heavy)).foregroundStyle(Palette.startGlyph).contentTransition(.numericText())
                    .padding(.horizontal, 8).frame(minWidth: 32, minHeight: 32).background(Palette.calm, in: Capsule())
                // Reicht der Platz nicht, steht nur das Hauptwort da („Aufgaben") statt eines abgeschnittenen Satzes (Bild 26.12.2026, 22:19).
                ViewThatFits(in: .horizontal) {
                    Text(c.sub).fixedSize()
                    Text(c.sub.split(separator: " ").last.map(String.init) ?? c.sub).lineLimit(1)
                }
                .font(.pt(15, .semibold)).foregroundStyle(Palette.ink)
                Spacer(minLength: 0)
            }
            .lineLimit(1).padding(.leading, 8).padding(.trailing, 14)
            .frame(maxWidth: .infinity, minHeight: 48)
            .background(Palette.fill, in: Capsule())
            .contentShape(Capsule())
        }
        .buttonStyle(PressStyle())
        .accessibilityElement(children: .combine)
    }

    /// Der nächste Einsatz als ruhige Kachel.
    private func nextTile(_ e: ScheduleEntry) -> some View {
        let tomorrow = Calendar.current.date(byAdding: .day, value: 1, to: Date()).map { Fmt.dayKey($0) }
        let day = e.date == tomorrow ? T("Morgen") : (e.date.flatMap { Fmt.date(fromDayKey: $0) }.map { Fmt.dayShort($0) } ?? "")
        let time = e.startTime ?? ""
        let n = name(e)
        return Button {
            Haptics.tap()
            guard !e.place(state.sites).isEmpty else { onOpen(.entry(e)); return }
            withAnimation(.spring(response: 0.5, dampingFraction: 0.86)) { selectedSite = n; openNext = true }
        } label: {
            coming(e)
        }
        .buttonStyle(PressStyle())
        .accessibilityElement(children: .ignore).accessibilityAddTraits(.isButton)
        .accessibilityLabel([T("Als Nächstes"), e.place(state.sites).isEmpty ? T("Ohne Objekt") : n, day, time].filter { !$0.isEmpty }.joined(separator: ", "))
    }

    /// Kleine Zahl-Kachel unter dem Ausblick.
    private struct CountTile: Identifiable {
        let id: String
        let title: String
        let sub: String
        let run: () -> Void
    }

    private var tasksShown: Bool { allDone && !doneSmall && countTiles.contains { $0.id == "aufgaben" } }

    private var countTiles: [CountTile] {
        var out: [CountTile] = []
        // Die Zeile bleibt stehen, wenn alles abgegeben ist (Stefan, 26.12.2026, 08:57: „wo ist der Button hin"):
        // erst offene Aufgaben, dann was auf die Abnahme wartet, zuletzt „abgenommen".
        let open = state.tasks.filter(\.needsWork).count
        let waiting = state.tasks.filter { $0.stage == .waiting }.count
        let today = state.tasks.filter { $0.date == Fmt.dayKey(Date()) && $0.stage == .accepted }.count
        if isLead, waiting > 0 {
            out.append(CountTile(id: "aufgaben", title: "\(waiting)", sub: T("zum Abnehmen"), run: { state.homeRoute = .tasks }))
        } else if open == 0, waiting > 0 {
            out.append(CountTile(id: "aufgaben", title: "\(waiting)", sub: waiting == 1 ? T("wartet auf Abnahme") : T("warten auf Abnahme"), run: { state.homeRoute = .tasks }))
        } else if open == 0, today > 0 {
            out.append(CountTile(id: "aufgaben", title: "\(today)", sub: today == 1 ? T("Aufgabe abgenommen") : T("Aufgaben abgenommen"), run: { state.homeRoute = .tasks }))
        } else if open > 0 {
            out.append(CountTile(id: "aufgaben", title: "\(open)", sub: open == 1 ? T("offene Aufgabe") : T("offene Aufgaben"), run: { state.homeRoute = .tasks }))
        }
        // Nachrichten und Neues stehen schon weiter oben auf der Seite: nichts steht zweimal (Regel, Stefan, 26.12.2026, 10:44).
        return out
    }

    /// Erledigte Schichten eines Objekts als eine Zeile.
    private struct DoneGroup: Identifiable {
        let id: String
        let name: String
        let sub: String
        let minutes: Int
        let color: Color
    }

    /// Farben des Balkens: das erste Objekt in Grün, die weiteren in ruhigen Grautönen. Objektfarben taugen hier nicht,
    /// zwei Objekte derselben Art hätten dieselbe Farbe.
    private static let barTones: [Color] = [Palette.link, Palette.ink.opacity(0.55), Palette.ink.opacity(0.32), Palette.ink.opacity(0.18)]

    private func doneGroups(_ list: [Shift]) -> [DoneGroup] {
        var order: [String] = []
        var by: [String: [Shift]] = [:]
        for s in list {
            let n = (s.label ?? "").isEmpty ? T("Schicht") : (s.label ?? "")
            if by[n] == nil { order.append(n) }
            by[n, default: []].append(s)
        }
        return order.map { n in
            let all = by[n] ?? []
            let minutes = Int((all.reduce(0) { $0 + $1.netMs() } / 60_000).rounded())
            let starts = all.compactMap { $0.startDate }, ends = all.compactMap { $0.endDate }
            var sub = ""
            if let a = starts.min(), let b = ends.max() { sub = Fmt.time(a) + " – " + Fmt.time(b) }
            // Kurz, damit es neben den Zeiten in eine Zeile passt: „· 2×" statt „· 2 Schichten".
            if all.count > 1 { sub += (sub.isEmpty ? "" : " · ") + "\(all.count)×" }
            return DoneGroup(id: n, name: n, sub: sub, minutes: minutes, color: Self.barTones[min(order.firstIndex(of: n) ?? 0, Self.barTones.count - 1)])
        }
    }

    /// Eine Zeile unter „Als Nächstes".
    private struct NextItem: Identifiable {
        let id: String
        var site: String? = nil
        var symbol: String = ""
        let title: String
        let sub: String
        let run: () -> Void
    }

    private var nextItems: [NextItem] {
        var out: [NextItem] = []
        if let e = after {
            let tomorrow = Calendar.current.date(byAdding: .day, value: 1, to: Date()).map { Fmt.dayKey($0) }
            let day = e.date == tomorrow ? T("Morgen") : (e.date.flatMap { Fmt.date(fromDayKey: $0) }.map { Fmt.dayShort($0) } ?? "")
            let time = [e.startTime ?? "", e.endTime ?? ""].filter { !$0.isEmpty }.joined(separator: " – ")
            let n = name(e)
            out.append(NextItem(id: "einsatz", site: n.isEmpty ? nil : n, symbol: "calendar", title: n.isEmpty ? T("Nächster Einsatz") : n,
                                sub: [day, time].filter { !$0.isEmpty }.joined(separator: " · "), run: { onOpen(.entry(e)) }))
        }
        let open = state.tasks.filter { !$0.isComplete }
        if !open.isEmpty {
            let first = open.first(where: { $0.isHigh }) ?? open[0]
            out.append(NextItem(id: "aufgaben", symbol: "checklist",
                                title: open.count == 1 ? T("1 offene Aufgabe") : T("%@ offene Aufgaben", "\(open.count)"),
                                sub: first.title ?? "", run: { state.homeRoute = .tasks }))
        }
        if state.chatUnread > 0 {
            out.append(NextItem(id: "chat", symbol: "bubble.left.and.bubble.right",
                                title: state.chatUnread == 1 ? T("1 neue Nachricht") : T("%@ neue Nachrichten", "\(state.chatUnread)"),
                                sub: T("Im Chat"), run: { state.selectedTab = state.lens == .admin ? 1 : 3 }))
        }
        if let n = state.inboxLatest {
            let more = state.inboxUnread > 1 ? T("und %@ weitere", "\(state.inboxUnread - 1)") : ""
            let body = (n.body ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            out.append(NextItem(id: "neues", symbol: "megaphone", title: (n.title ?? "").isEmpty ? T("Neues von der Leitung") : (n.title ?? ""),
                                sub: [body, more].filter { !$0.isEmpty }.joined(separator: " · "), run: { state.homeRoute = .inbox }))
        }
        return out
    }

    /// „04:47 – 08:17"
    private func clock(_ s: Shift) -> String {
        guard let a = s.startDate, let b = s.endDate else { return "" }
        return Fmt.time(a) + " – " + Fmt.time(b)
    }

    /// Kurz für die rechte Spalte: „3:30 Std." oder „12 Min."
    private func short(_ m: Int) -> String {
        let h = m / 60, r = m % 60
        return h > 0 ? String(format: "%d:%02d", h, r) + " " + T("Std.") : T("%@ Min.", "\(max(1, r))")
    }

    /// Steht gerade eine Ruhe-Karte mit „Schicht starten" da? Sie trägt „Woanders starten" selbst.
    private var idleCardShown: Bool {
        // Die laufende Karte trägt „Ort ändern" selbst im Kopf.
        if state.activeShift != nil { return true }
        guard !state.needsFirstSite else { return false }
        if opened != nil { return true }
        if entries.isEmpty { return fresh.isEmpty && !(endedToday && !again) }
        return entries.contains { current?.id == $0.id && status($0) != .done }
    }

    /// Der nächste Einsatz nach heute (eigene Einsätze), für die Zeile „Danach".
    private var after: ScheduleEntry? {
        let today = Fmt.dayKey(Date())
        return state.nextShiftEntries.first { ($0.date ?? "") > today }
    }

    /// Was als Nächstes kommt (Stefan, 26.12.2026, 12:34 und 13:27: „cleaner"): der Tag als Kachel in der Farbe des Objekts, daneben Objekt und
    /// Uhrzeit. Kein „Danach", kein „Als Nächstes": das Datum sagt es schon. Eine eigene ruhige Fläche trennt es von der Schicht darüber.
    private func coming(_ e: ScheduleEntry) -> some View {
        let d = Fmt.date(fromDayKey: e.date), n = e.place(state.sites)
        let job = n.isEmpty ? (e.title ?? "") : ""
        let tomorrow = Calendar.current.date(byAdding: .day, value: 1, to: Date()).map { Fmt.dayKey($0) }
        let time = e.timeRange.isEmpty ? "" : T("%@ Uhr", e.timeRange)
        return HStack(spacing: 13) {
            DayTile(date: d ?? Date(), size: 50, ground: Palette.surface)
            VStack(alignment: .leading, spacing: 1) {
                Text(n.isEmpty ? T("Ohne Objekt") : n).font(Typo.strong).foregroundStyle(Palette.ink)
                Text([job, e.date == tomorrow ? T("Morgen") : "", time].filter { !$0.isEmpty }.joined(separator: ", ")).font(Typo.small).foregroundStyle(Palette.soft).minimumScaleFactor(0.9)
            }
            .lineLimit(1)
            Spacer(minLength: 4)
        }
        .padding(.leading, 8).padding(.trailing, 16).padding(.vertical, 8)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Palette.fill, in: RoundedRectangle(cornerRadius: 24, style: .continuous))
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
    }

    private func afterRow(_ e: ScheduleEntry) -> some View {
        Button { Haptics.tap(); onOpen(.entry(e)) } label: { coming(e) }.buttonStyle(PressStyle())
    }

    @ObservedObject private var siteColors = SiteIconStore.shared
    @State private var now = Date()
    /// Nach Feierabend ohne Plan: erst ein Tipp öffnet wieder die große Karte.
    @State private var again = false
    private let tick = Timer.publish(every: 10, on: .main, in: .common).autoconnect()

    /// Neue Objekte ohne Schicht stehen als eigene Zeilen UNTER dem großen Container, eng daran (Stefan, 31.12.2026, 00:02).
    /// Wieder raus (Stefan, 31.12.2026, 02:39: „wieso überhaupt ein Container da, wenn noch keine Schicht darin eingetragen ist?"):
    /// unter der großen Karte stehen nur geplante Einsätze, die man zur passenden Zeit am passenden Ort beginnen kann.
    private var freshBelow: [JobSite] { [] }

    /// Der zweite Container steht nie im ersten: weitere Einsätze des Tages kommen unter die große Karte, in dezentem Grau.
    private var rowsBelow: [ScheduleEntry] {
        if state.needsFirstSite { return [] }
        return entries.filter { e in status(e) != .done && !(current?.id == e.id && elsewhere == nil) }
    }
    /// Mehr als zehn Minuten vor dem geplanten Beginn lässt sich ein Einsatz nicht starten (Stefan, 31.12.2026, 01:01).
    private func tooEarly(_ e: ScheduleEntry) -> Bool {
        guard let d = e.date, let a = ShiftCard.minutes(e.startTime) else { return false }
        if d > today { return true }
        guard d == today else { return false }
        return Calendar.current.startOfDay(for: Date()).addingTimeInterval(Double(a) * 60).timeIntervalSinceNow > 600
    }

    var body: some View {
        VStack(spacing: 8) {
        VStack(alignment: .leading, spacing: 12) {
            // Tag, Kalender und Ort stehen im Kopf der Karte selbst (Stefan, 26.12.2026, 11:17: „das Heute hier kann raus").
            if let own = stageSite { openedCard(own) }
            // Alles erledigt (Stefan, 23.12.2026): der Kopf sagt es schon, hier steht, was heute gelaufen ist.
            if !todayDone.isEmpty, doneSmall, allDone || looseShift { doneStrip.transition(.opacity) }
            else if allDone { if closedDay == Self.dayKey { doneMini.transition(.opacity) } else { doneCard.transition(.opacity) } }
            // Im Erledigt-Zustand stehen die Schichten schon in der Karte darüber.
            ForEach(allDone || looseShift ? [] : ended) { s in endedRow(s) }
            // Ohne ein einziges Objekt gibt es hier nichts zu starten.
            ForEach(state.needsFirstSite ? [] : entries) { e in
                let st = status(e)
                if current?.id == e.id && st != .done && elsewhere == nil {
                    ShiftCard(
                        shift: state.activeShift,
                        next: e,
                        more: 0,
                        overview: isLead ? overview : [],
                        sites: state.sites,
                        selectedSite: $selectedSite,
                        busy: state.busyShift,
                        onStart: onStart, onPause: onPause, onResume: onResume, onEnd: onEnd,
                        onPlace: onPlace, onCalendar: openMonth, progress: progress
                    )
                    .contentShape(RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous))
                    .onTapGesture {
                        if state.activeShift != nil { onOpen(.active) } else { onOpen(.entry(e)) }
                    }
                    .transition(.asymmetric(insertion: .scale(scale: 0.96).combined(with: .opacity), removal: .opacity))
                }
                // Weitere Einsätze stehen nicht im Container, sondern darunter (`rowsBelow`; Stefan, 31.12.2026, 01:02).
            }
            if state.needsFirstSite {
                FirstSiteCard()
            } else if entries.isEmpty, elsewhere != nil {
                // Die Zeilen der neuen Objekte stehen unter dem Container (`freshBelow`).
                EmptyView()
            } else if entries.isEmpty, let s = fresh.first {
                freshCard(s)
            } else if entries.isEmpty, allDone, onPlace != nil, !state.sites.isEmpty {
                // „Noch eine Schicht starten" steht schon in der Tageskarte.
                EmptyView()
            } else if entries.isEmpty && state.activeShift == nil && endedToday && !again && isLead {
                Button { Haptics.tap(); selectedSite = nil; withAnimation(.schifta) { again = true } } label: {
                    HStack(spacing: 10) {
                        Image(systemName: "play.fill").font(.mark(14, .heavy))
                        Text(T("Noch eine Schicht starten")).font(Typo.strong)
                    }
                    .foregroundStyle(Palette.ink).frame(maxWidth: .infinity, minHeight: 48)
                    .background(Palette.fill, in: Capsule())
                }
                .buttonStyle(PressStyle())
            } else if entries.isEmpty, stageSite == nil {
                ShiftCard(shift: nil, next: nil, more: 0, overview: isLead ? overview : [], sites: state.sites, selectedSite: $selectedSite, busy: state.busyShift,
                          onStart: onStart, onPause: onPause, onResume: onResume, onEnd: onEnd, onPlace: onPlace, onCalendar: openMonth)
                    .contentShape(RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous))
                    .onTapGesture { onOpen(.idle) }
            }
            // Läuft schon eine Schicht ohne Objekt: gleich eins anlegen.
            if state.sites.isEmpty, state.activeShift != nil, state.lens == .admin {
                Button { Haptics.tap(); state.noteTarget = .site } label: {
                    HStack(spacing: 8) {
                        Image(systemName: "plus").font(.mark(15, .heavy))
                        Text(T("Objekt hinzufügen")).font(.pt(15, .bold))
                    }
                    .foregroundStyle(allDone ? Palette.link : Palette.ink).padding(.horizontal, allDone ? 12 : 18).frame(height: 44)
                    .background(allDone ? Color.clear : Palette.fill, in: Capsule())
                }
                .buttonStyle(PressStyle()).frame(maxWidth: .infinity, alignment: allDone ? .leading : .center)
            }
            // Immer da, sobald es Objekte gibt (Stefan, 22.12.2026): bei mehreren Standorten braucht man die Wahl
            // auch an Tagen ohne geplante Schicht. Vorher verschwand der Knopf dann, und es wirkte wie gestrichen.
            // Zeigt eine Ruhe-Karte die Taste schon unter ihrem Start, steht sie hier nicht doppelt.
            // Nach einer fertigen Schicht genügt EINE Taste (Stefan, 26.12.2026): „Noch eine Schicht starten" öffnet die
            // Karte, und dort steht „Woanders starten" direkt unter dem Start. Die Wahl des Objekts bleibt also erreichbar.
            // Steht oben die Karte eines neu angelegten Objekts, bleibt diese Taste weg: dort sind schon Planen, Start und Karte,
            // mehr Tasten überladen den Blick (Stefan, 30.12.2026, 20:47: „zu viel buttons"). Der Ort lässt sich über die drei Punkte ändern.
            if let onPlace, placeShown, fresh.isEmpty, !(allDone && !todayDone.isEmpty) {
                Button { Haptics.tap(); onPlace() } label: {
                    HStack(spacing: 8) {
                        Image(systemName: "mappin.and.ellipse").font(.mark(15, .bold))
                        Text(state.activeShift == nil ? T("Ort ändern") : T("Objekt ändern")).font(.pt(15, .bold))
                    }
                    .foregroundStyle(allDone ? Palette.link : Palette.ink).padding(.horizontal, allDone ? 12 : 18).frame(height: 44)
                    .background(allDone ? Color.clear : Palette.fill, in: Capsule())
                }
                .buttonStyle(PressStyle()).frame(maxWidth: .infinity, alignment: allDone ? .leading : .center)
            }
            // Was nach heute kommt, in einer leisen Zeile am Fuß. Im Erledigt-Zustand steht es schon in der Karte unter „Als Nächstes".
            if !allDone || doneSmall, let e = after, stageSite?.lowercased() != name(e).lowercased() || state.activeShift != nil { afterRow(e).padding(.horizontal, 14).padding(.bottom, 14) }
        }
        .environment(\.shiftCardInset, true)
        .onAppear { tasksOnTop.wrappedValue = tasksShown }
        .onChange(of: tasksShown) { _, now in withAnimation(.schifta) { tasksOnTop.wrappedValue = now } }
        .onDisappear { tasksOnTop.wrappedValue = false }
        .padding(10)
        .background {
            Color.clear.cardGround(40)
        }
        if !state.waiting.isEmpty { WaitingRow().transition(.opacity) }
        ForEach(rowsBelow) { e in row(e, status(e)) }
        ForEach(freshBelow) { freshRow($0) }
        }
        .onChange(of: current?.id) { _, _ in if let c = current, state.activeShift == nil { selectedSite = name(c) } }
        .onAppear { if let c = current, state.activeShift == nil, selectedSite == nil { selectedSite = name(c) } }
        #if DEBUG
        .task { if Szenen.aktiv == 11, let e = after { selectedSite = name(e); openNext = true } }
        #endif
        // Kein zweites Blatt nach dem Schichtende: die Bestätigung und der Hinweis oben reichen.
        .animation(.schifta, value: current?.id)
        .animation(.spring(response: 0.6, dampingFraction: 0.88), value: state.activeShift?.id)
        .animation(.schifta, value: doneCount)
        .animation(.schifta, value: fresh.map(\.id))
        .task(id: "\(state.sites.count)|\(state.company?.members?.items.count ?? 0)|\(state.livePulse)|\(state.planTick)") {
            guard isLead else { return }
            struct New: Decodable { struct Site: Decodable { var name: String }; var sites: [Site]? }
            if let r: New = try? await state.api.get("api/sites/fresh") { withAnimation(.schifta) { freshNames = Set((r.sites ?? []).map { $0.name.lowercased() }) } }
            guard !freshNames.isEmpty else { return }
            if let r: InvitationsResponse = try? await state.api.get("api/admin/invitations") { withAnimation(.schifta) { invitations = r.invitations?.items ?? [] } }
        }
        .animation(.spring(response: 0.55, dampingFraction: 0.82), value: ended.map(\.id))
        .onReceive(tick) { now = $0 }
        .onChange(of: state.activeShift?.id) { _, id in
            now = Date(); again = false; openNext = false
            // Nach dem Ende steht wieder der Plan da, nicht das zuletzt gewählte Objekt.
            if id == nil { selectedSite = current.map { name($0) } }
        }
        .animation(.spring(response: 0.5, dampingFraction: 0.86), value: opened)
        .onChange(of: opened) { _, now in if now != nil, allDone { onReveal() } }
    }

    /// Beendete Schicht, zusammengefahren: Name, „Abgeschlossen" und die Uhrzeit.
    private func endedRow(_ s: Shift) -> some View {
        let n = (s.label ?? "").isEmpty ? T("Schicht") : (s.label ?? "")
        return Button { state.homeRoute = .hours } label: {
            HStack(spacing: 12) {
                SitePhotoBadge(name: n, size: 40)
                    .overlay(alignment: .bottomTrailing) {
                        Image(systemName: "checkmark").font(.mark(10, .heavy)).foregroundStyle(.white)
                            .frame(width: 20, height: 20).background(Palette.calm, in: Circle()).offset(x: 5, y: 5)
                    }
                VStack(alignment: .leading, spacing: 1) {
                    Text(n).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1)
                    Text(T("Erledigt") + ", " + span(s)).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.85)
                }
                Spacer(minLength: 0)
            }
            .padding(.leading, 12).padding(.trailing, 18).padding(.vertical, 11)
            .background(Palette.fill, in: RoundedRectangle(cornerRadius: 28, style: .continuous))
            .contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
        .transition(.asymmetric(insertion: .scale(scale: 1.04, anchor: .top).combined(with: .opacity),
                                removal: .scale(scale: 0.9).combined(with: .opacity)))
    }
    private func span(_ s: Shift) -> String {
        guard let a = s.startDate, let b = s.endDate else { return "" }
        return Fmt.time(a) + " " + T("bis") + " " + Fmt.time(b)
    }

    /// Kompakte Zeile je Objekt in seiner Farbe; Tipp wählt es (die Play-Karte klappt dort auf).
    private func row(_ e: ScheduleEntry, _ st: Status) -> some View {
        let n = name(e), site = e.place(state.sites)
        return HStack(spacing: 8) { Button {
            guard state.activeShift == nil, st != .done else { onOpen(.entry(e)); return }
            Haptics.tap()
            withAnimation(.schifta) { selectedId = e.id; selectedSite = n }
        } label: {
            HStack(spacing: 12) {
                Group {
                    if site.isEmpty { Image(systemName: "mappin.slash").font(.mark(17, .semibold)).foregroundStyle(Palette.soft).frame(width: 40, height: 40) }
                    else { SitePhotoBadge(name: site, size: 40) }
                }
                    .overlay(alignment: .bottomTrailing) {
                        if st == .done { Image(systemName: "checkmark.circle.fill").font(.mark(17, .bold)).foregroundStyle(Palette.startGlyph, Palette.live).offset(x: 5, y: 5) }
                    }
                VStack(alignment: .leading, spacing: 2) {
                    HStack(spacing: 7) {
                        Text(site.isEmpty ? T("Ohne Objekt") : site).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1)
                        if st == .open, e.isNow(now) { NowTag() }
                        if isNew(e) { Text(T("Neu")).font(.pt(14, .heavy)).foregroundStyle(Palette.startGlyph).padding(.horizontal, 9).padding(.vertical, 2).background(Palette.calm, in: Capsule()).fixedSize() }
                    }
                    if st == .done {
                        Text(T("Abgeschlossen · an die Leitung gemeldet")).font(.pt(14, .semibold)).foregroundStyle(Palette.live).lineLimit(2).multilineTextAlignment(.leading)
                    } else {
                        // Nur die Zeit: eine abgeschnittene Adresse hilft niemandem, sie steht nach dem Antippen in der Karte (26.12.2026).
                        Text([site.isEmpty ? (e.title ?? "") : "", e.timeRange.isEmpty ? "" : T("%@ Uhr", e.timeRange)].filter { !$0.isEmpty }.joined(separator: ", ")).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(2).multilineTextAlignment(.leading)
                    }
                }
                .layoutPriority(1)
                Spacer(minLength: 8)
                if st == .done {
                    Text(e.timeRange).font(.pt(15, .bold)).foregroundStyle(Palette.faint)
                        .lineLimit(1).fixedSize(horizontal: true, vertical: false)
                }
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
        // Startet genau diesen Einsatz, ohne Umweg über die große Karte (Stefan, 15.12.2026).
        if st != .done && state.activeShift == nil && !tooEarly(e) {
            Button {
                Haptics.firm()
                selectedId = e.id
                selectedSite = n
                DispatchQueue.main.async { onStart() }
            } label: {
                Image(systemName: "play.fill").font(.mark(14, .heavy)).foregroundStyle(Palette.smallKeyGlyph)
                    .frame(width: 40, height: 40).background(Palette.smallKey, in: Circle())
            }
            .buttonStyle(PressStyle()).disabled(state.busyShift)
            .accessibilityLabel(T("%@ starten", n))
        }
        }
            .padding(.horizontal, 16).padding(.vertical, 13)
            .frame(maxWidth: .infinity)
            .background(Palette.ink.opacity(0.045), in: RoundedRectangle(cornerRadius: 30, style: .continuous))
            .opacity(st == .done ? 0.8 : 1)
    }
}

/// Pop-up nach dem letzten Objekt des Tages.
struct DayDoneSheet: View {
    @Environment(\.dismiss) private var dismiss
    let count: Int
    let names: [String]
    var body: some View {
        VStack(spacing: 16) {
            SealCheck(size: 150).padding(.top, 18)
            Text(T("Geschafft. Heute ist alles erledigt.")).font(.pt(26, .heavy)).tracking(-0.6).multilineTextAlignment(.center).foregroundStyle(Palette.ink)
            Text(T("%d Objekte abgeschlossen. Deine Zeiten sind eingetragen und an die Leitung weitergeleitet.", count))
                .font(Typo.body).foregroundStyle(Palette.soft).multilineTextAlignment(.center)
            HStack(spacing: 8) { ForEach(names.prefix(5), id: \.self) { SitePhotoBadge(name: $0, size: 30) } }
            Spacer(minLength: 0)
            Button { dismiss() } label: {
                Text(T("Feierabend")).font(.pt(19, .heavy)).foregroundStyle(Palette.keyGlyph)
                    .frame(maxWidth: .infinity, minHeight: 48).background(Palette.key, in: Capsule())
            }.buttonStyle(PressStyle())
        }
        .padding(.horizontal, Metrics.pagePadding).padding(.bottom, 20)
        .pageBackground()
        .onAppear { Haptics.notify(.success) }
    }
}

/// Der erledigte Tag als großer Haken, in den Verlauf eingelassen: innen heller, oben eine Schattenkante, unten eine Lichtkante.
/// Er zeichnet sich beim Erscheinen einmal, danach ist Ruhe.
private struct SunkCheck: View {
    @Environment(\.accessibilityReduceMotion) private var still
    @State private var drawn = false
    private struct Line: Shape {
        func path(in r: CGRect) -> Path {
            var p = Path()
            p.move(to: CGPoint(x: r.minX + r.width * 0.14, y: r.minY + r.height * 0.54))
            p.addLine(to: CGPoint(x: r.minX + r.width * 0.40, y: r.minY + r.height * 0.84))
            p.addLine(to: CGPoint(x: r.minX + r.width * 0.86, y: r.minY + r.height * 0.18))
            return p
        }
    }
    var body: some View {
        let line = Line().trim(from: 0, to: drawn || still ? 1 : 0)
        let pen = StrokeStyle(lineWidth: 20, lineCap: .round, lineJoin: .round)
        Pressed(depth: 2.6) { line.stroke(style: pen) }
        .compositingGroup()
        .onAppear { withAnimation(.easeOut(duration: 0.8).delay(0.25)) { drawn = true } }
    }
}

