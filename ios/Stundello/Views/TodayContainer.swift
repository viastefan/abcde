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
        return ShiftCard(shift: state.activeShift, overview: isLead ? overview : [], chosen: live ? nil : own, sites: state.sites, selectedSite: $selectedSite, busy: state.busyShift,
                  onStart: { startAt(own) }, onPause: onPause, onResume: onResume, onEnd: onEnd, onPlace: onPlace, onClose: allDone ? { close() } : nil)
            .contentShape(RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous))
            // Ein Tipp auf die Karte zeigt wie bisher die Einzelheiten des Einsatzes.
            .onTapGesture {
                if live { onOpen(.active) }
                else if let e = state.nextShiftEntries.first(where: { name($0).lowercased() == own.lowercased() }) { onOpen(.entry(e)) }
                else if entries.isEmpty { onOpen(.idle) }
            }
            .transition(.asymmetric(insertion: .offset(y: 180).combined(with: .opacity), removal: .offset(y: 120).combined(with: .opacity)))
    }
    private func startAt(_ site: String) {
        selectedSite = site
        DispatchQueue.main.async { onStart() }
    }

    private func freshCard(_ s: JobSite) -> some View {
        ShiftCard(shift: nil, overview: overview, fresh: s.name, invitations: invitations, sites: state.sites, selectedSite: $selectedSite, busy: state.busyShift,
                  onStart: { startAt(s.name) }, onPause: onPause, onResume: onResume, onEnd: onEnd)
            .transition(.asymmetric(insertion: .scale(scale: 0.96).combined(with: .opacity), removal: .opacity))
    }
    /// Neben geplanten Schichten oder einem zweiten neuen Objekt genügt eine Zeile.
    private func freshRow(_ s: JobSite) -> some View {
        let c = siteColors.color(for: s.name)
        return HStack(spacing: 12) {
            SitePhotoBadge(name: s.name, size: 40)
            VStack(alignment: .leading, spacing: 2) {
                Text(s.name).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1)
                Text(T("Noch keine Schicht")).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(1)
            }
            Spacer(minLength: 8)
            Button { Haptics.firm(); startAt(s.name) } label: {
                Image(systemName: "play.fill").font(.mark(14, .heavy)).foregroundStyle(.white).frame(width: 40, height: 40).background(c, in: Circle())
            }
            .buttonStyle(PressStyle()).disabled(state.busyShift).accessibilityLabel(T("%@ starten", s.name))
        }
        .padding(.horizontal, 12).padding(.vertical, 11)
        .background(c.opacity(0.11), in: RoundedRectangle(cornerRadius: 28, style: .continuous))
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

    /// „Samstag 26. Dezember": der Wochentag kräftig, das Datum ruhig daneben, keine Großbuchstaben (Stefan, 26.12.2026, 07:57).
    private var dayLine: Text {
        let parts = Fmt.dayLong(Date()).split(separator: ",", maxSplits: 1).map { $0.trimmingCharacters(in: .whitespaces) }
        let first = Text(parts.first ?? "").font(.pt(18, .bold)).foregroundStyle(Palette.ink)
        guard parts.count > 1 else { return first }
        return first + Text(" " + parts[1]).font(.pt(18, .medium)).foregroundStyle(Palette.soft)
    }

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
                Text(short(total) + " " + T("gearbeitet")).font(.pt(15, .semibold)).monospacedDigit().foregroundStyle(Palette.soft)
                Image(systemName: "chevron.right").font(.mark(12, .heavy)).foregroundStyle(Palette.faint)
            }
            .lineLimit(1).padding(.leading, 14).padding(.trailing, 16).frame(maxWidth: .infinity, minHeight: 48)
            .background(Palette.fill, in: Capsule()).contentShape(Capsule())
        }
        .buttonStyle(PressStyle())
    }

    private var doneCard: some View {
        let list = todayDone
        let total = Int((list.reduce(0) { $0 + $1.netMs() } / 60_000).rounded())
        let groups = doneGroups(list)
        let shown = max(1, min(total, counted ?? total))
        // Die Zahl im Mittelpunkt (Stefan, 25.12.2026, Variante B): nach Feierabend zählt, wie viel es war.
        // Groß die Stunden, darunter ein Balken je Objekt, dann die Objekte, der Ausblick und zwei kleine Kacheln.
        return VStack(alignment: .leading, spacing: 8) {
            // Flach und in einer Zeile: links die Zeit, rechts was sie sagt (Stefan, 26.12.2026, 07:57). Ohne Balken.
            // Datum und Kalender stehen mit in der Karte, die eigene Kopfzeile darüber entfällt; ein Tipp öffnet den Monat (08:07).
            Button { Haptics.tap(); state.planAsMonth = true; state.openPlan() } label: {
            // Oben das Datum, darunter groß die Zeit (Stefan, 26.12.2026, 08:09).
            VStack(alignment: .leading, spacing: 2) {
                HStack(spacing: 8) {
                    HStack(spacing: 6) {
                        Image(systemName: "calendar").font(.mark(13, .semibold))
                        Text(shortDay).font(.pt(14, .medium)).lineLimit(1)
                    }
                    .foregroundStyle(Color.white.opacity(0.85))
                    Spacer(minLength: 0)
                }
                if !list.isEmpty {
                    // Zahl und Wort sind EIN Satz auf einer Grundlinie, mit normalem Wortabstand (Stefan, 26.12.2026, 11:01).
                    // Die Zahl zählt beim Erscheinen einmal hoch (24.12.2026); mit „Bewegung reduzieren" steht sie sofort da.
                    (Text(shown >= 60 ? String(format: "%d:%02d", shown / 60, shown % 60) : "\(shown)")
                        .font(.fixed(34, .heavy)).tracking(-0.8).foregroundStyle(Color.white)
                     + Text(verbatim: " ").font(.fixed(20, .semibold))
                     + Text(shown >= 60 ? T("Std. gearbeitet") : T("Min. gearbeitet")).font(.fixed(20, .semibold)).foregroundStyle(Color.white.opacity(0.9)))
                        .lineLimit(1).minimumScaleFactor(0.8)
                        .padding(.trailing, 40)
                        .task(id: total) { await countUp(to: total) }
                }
            }
            .padding(.leading, 18).padding(.trailing, 14).padding(.top, 14).padding(.bottom, 10)
            .frame(maxWidth: .infinity, alignment: .leading)
            // Der Haken sitzt unten rechts, auf Höhe der Stunden (Stefan, 26.12.2026, 09:55).
            .overlay(alignment: .bottomTrailing) {
                DoneCoin().padding(.trailing, 16).padding(.bottom, 20)
                    .accessibilityElement(children: .ignore)
                    .accessibilityLabel(T("Alles erledigt") + ", " + T("an die Leitung gemeldet"))
            }
            .background { DoneGlow().clipShape(RoundedRectangle(cornerRadius: 30, style: .continuous)) }
            .contentShape(Rectangle())
            }
            .buttonStyle(PressStyle())
            .accessibilityHint(T("Kalender"))
            if !list.isEmpty {
                VStack(alignment: .leading, spacing: 12) {
                Button { Haptics.tap(); state.homeRoute = .hours } label: {
                    // Je Objekt eine Zeile mit Bild, Name und Dauer in einer ruhigen Fläche, rechts der Pfeil zum
                    // Stundenzettel (Stefan, 26.12.2026, 06:58: „das hier alles besser darstellen").
                    VStack(alignment: .leading, spacing: 12) {
                        ForEach(groups) { grp in
                            // Objektnamen stehen immer in einer Zeile (Regel, Stefan, 26.12.2026, 08:02).
                            HStack(spacing: 9) {
                                SitePhotoBadge(name: grp.name, size: 32)
                                Text(grp.name).font(.pt(15, .semibold)).foregroundStyle(Palette.ink).lineLimit(1)
                                    .frame(maxWidth: .infinity, alignment: .leading)
                                Text(short(grp.minutes)).font(.pt(15, .semibold)).monospacedDigit()
                                    .foregroundStyle(Palette.ink).lineLimit(1).fixedSize()
                            }
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .contentShape(Rectangle())
                }
                .buttonStyle(PressStyle())
                }
                // Ohne grauen Kasten und ohne Pfeile: die Objekte stehen frei auf der weißen Karte, die Zeiten bündig rechts (26.12.2026, 08:30).
                .padding(.leading, 14).padding(.trailing, 18).padding(.vertical, 10)
            }
            // Ist genau diese Schicht oben schon geöffnet, steht sie hier nicht noch einmal (Stefan, 26.12.2026, 10:14).
            if let e = after, opened?.lowercased() != name(e).lowercased() { nextTile(e) }
            // Offene Aufgaben und „Ort ändern" teilen sich eine Zeile (Stefan, 26.12.2026, 08:15). „Ort ändern" steht nur da,
            // wenn es mehr als ein Objekt zur Wahl gibt.
            let counts = countTiles
            let place = placeShown && state.sites.count > 1
            if counts.isEmpty, placeShown, let onPlace {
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
                                Text(T("Noch eine Schicht")).font(.pt(14, .semibold)).lineLimit(1).fixedSize()
                            }
                            // Ohne Fläche, damit nur die offenen Aufgaben auffallen (Stefan, 26.12.2026, 08:30: „nicht färben").
                            .foregroundStyle(Palette.ink)
                            .padding(.leading, 10).padding(.trailing, 18).frame(minHeight: 48)
                            .contentShape(Rectangle())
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
                Text(c.title).font(.pt(15, .heavy)).monospacedDigit().foregroundStyle(Palette.startGlyph).contentTransition(.numericText())
                    .padding(.horizontal, 8).frame(minWidth: 32, minHeight: 32).background(Palette.action, in: Capsule())
                Text(c.sub).font(.pt(15, .semibold)).foregroundStyle(Palette.ink).minimumScaleFactor(0.92)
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
            guard !n.isEmpty else { onOpen(.entry(e)); return }
            withAnimation(.spring(response: 0.5, dampingFraction: 0.86)) { selectedSite = n; openNext = true }
        } label: {
            HStack(spacing: 12) {
                if !n.isEmpty { SitePhotoBadge(name: n, size: 44) }
                VStack(alignment: .leading, spacing: 1) {
                    Text(T("Als Nächstes")).font(.pt(13, .semibold)).foregroundStyle(Palette.soft)
                    Text([day, time].filter { !$0.isEmpty }.joined(separator: ", ")).font(Typo.strong).monospacedDigit().foregroundStyle(Palette.ink)
                        .lineLimit(1).minimumScaleFactor(0.92)
                    if !n.isEmpty { Text(n).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(1) }
                }
                .layoutPriority(1)
                Spacer(minLength: 6)
                Image(systemName: "chevron.right").font(.mark(12, .heavy)).foregroundStyle(Palette.faint)
            }
            .padding(.horizontal, 14).padding(.vertical, 12)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Palette.fill, in: RoundedRectangle(cornerRadius: 30, style: .continuous))
            .contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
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

    private func afterRow(_ e: ScheduleEntry) -> some View {
        let tomorrow = Calendar.current.date(byAdding: .day, value: 1, to: Date()).map { Fmt.dayKey($0) }
        let day = e.date == tomorrow ? T("morgen") : (e.date.flatMap { Fmt.date(fromDayKey: $0) }.map { Fmt.dayShort($0) } ?? "")
        return Button { Haptics.tap(); onOpen(.entry(e)) } label: {
            HStack(spacing: 12) {
                SitePhotoBadge(name: name(e), size: 40)
                VStack(alignment: .leading, spacing: 1) {
                    Text(T("Danach") + ", " + [day, e.startTime ?? ""].filter { !$0.isEmpty }.joined(separator: " ")).font(Typo.small).monospacedDigit().foregroundStyle(Palette.soft)
                    Text(name(e)).font(Typo.strong).foregroundStyle(Palette.ink)
                }
                .lineLimit(1)
                Spacer(minLength: 4)
                Image(systemName: "chevron.right").font(.mark(12, .heavy)).foregroundStyle(Palette.faint)
            }
            .padding(.leading, 12).padding(.trailing, 16).padding(.vertical, 8)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }

    @ObservedObject private var siteColors = SiteIconStore.shared
    @State private var now = Date()
    /// Nach Feierabend ohne Plan: erst ein Tipp öffnet wieder die große Karte.
    @State private var again = false
    private let tick = Timer.publish(every: 10, on: .main, in: .common).autoconnect()

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            // War heute schon etwas fertig, bleibt der Aufbau beim Starten stehen: kein Kopf, der plötzlich dazukommt.
            if todayDone.isEmpty || !(allDone || looseShift) { header }
            if let own = stageSite { openedCard(own) }
            // Alles erledigt (Stefan, 23.12.2026): der Kopf sagt es schon, hier steht, was heute gelaufen ist.
            if !todayDone.isEmpty, doneSmall, allDone || looseShift { doneStrip.transition(.opacity) }
            else if allDone { doneCard.transition(.opacity) }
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
                        onPlace: onPlace
                    )
                    .contentShape(RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous))
                    .onTapGesture {
                        if state.activeShift != nil { onOpen(.active) } else { onOpen(.entry(e)) }
                    }
                    .transition(.asymmetric(insertion: .scale(scale: 0.96).combined(with: .opacity), removal: .opacity))
                } else if st != .done {
                    row(e, st)
                }
            }
            if state.needsFirstSite {
                FirstSiteCard()
            } else if entries.isEmpty, elsewhere != nil {
                ForEach(fresh.prefix(3)) { freshRow($0) }
            } else if entries.isEmpty, let s = fresh.first {
                freshCard(s)
                ForEach(fresh.dropFirst().prefix(2)) { freshRow($0) }
            } else if entries.isEmpty, allDone, onPlace != nil, !state.sites.isEmpty {
                // „Noch eine Schicht starten" steht schon in der Tageskarte.
                EmptyView()
            } else if entries.isEmpty && state.activeShift == nil && endedToday && !again {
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
                          onStart: onStart, onPause: onPause, onResume: onResume, onEnd: onEnd, onPlace: onPlace)
                    .contentShape(RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous))
                    .onTapGesture { onOpen(.idle) }
            }
            if !entries.isEmpty { ForEach(fresh.prefix(3)) { freshRow($0) } }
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
            if let onPlace, placeShown, !(allDone && !todayDone.isEmpty) {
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
            if !allDone || doneSmall, let e = after, stageSite?.lowercased() != name(e).lowercased() || state.activeShift != nil { afterRow(e) }
        }
        .environment(\.shiftCardInset, true)
        .onAppear { tasksOnTop.wrappedValue = tasksShown }
        .onChange(of: tasksShown) { _, now in withAnimation(.schifta) { tasksOnTop.wrappedValue = now } }
        .onDisappear { tasksOnTop.wrappedValue = false }
        .padding(10)
        .background {
            Palette.surface
                .clipShape(RoundedRectangle(cornerRadius: 40, style: .continuous))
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
                            .frame(width: 20, height: 20).background(Palette.action, in: Circle()).offset(x: 5, y: 5)
                    }
                VStack(alignment: .leading, spacing: 1) {
                    Text(n).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1)
                    Text(T("Erledigt") + ", " + span(s)).font(Typo.small).monospacedDigit().foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.85)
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
        let n = name(e)
        return HStack(spacing: 8) { Button {
            guard state.activeShift == nil, st != .done else { onOpen(.entry(e)); return }
            Haptics.tap()
            withAnimation(.schifta) { selectedId = e.id; selectedSite = n }
        } label: {
            HStack(spacing: 12) {
                SitePhotoBadge(name: n, size: 40)
                    .overlay(alignment: .bottomTrailing) {
                        if st == .done { Image(systemName: "checkmark.circle.fill").font(.mark(17, .bold)).foregroundStyle(Palette.startGlyph, Palette.live).offset(x: 5, y: 5) }
                    }
                VStack(alignment: .leading, spacing: 2) {
                    HStack(spacing: 7) {
                        Text(n).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1)
                        if st == .open, e.isNow(now) { NowTag() }
                        if isNew(e) { Text(T("Neu")).font(.pt(14, .heavy)).foregroundStyle(Palette.startGlyph).padding(.horizontal, 9).padding(.vertical, 2).background(Palette.action, in: Capsule()).fixedSize() }
                    }
                    if st == .done {
                        Text(T("Abgeschlossen · an die Leitung gemeldet")).font(.pt(14, .semibold)).foregroundStyle(Palette.live).lineLimit(1)
                    } else {
                        // Nur die Zeit: eine abgeschnittene Adresse hilft niemandem, sie steht nach dem Antippen in der Karte (26.12.2026).
                        Text(e.timeRange.isEmpty ? "" : T("%@ Uhr", e.timeRange)).font(Typo.small).monospacedDigit().foregroundStyle(Palette.soft).lineLimit(1)
                    }
                }
                .layoutPriority(1)
                Spacer(minLength: 8)
                if st == .done {
                    Text(e.timeRange).font(.pt(15, .bold)).monospacedDigit().foregroundStyle(Palette.faint)
                        .lineLimit(1).fixedSize(horizontal: true, vertical: false)
                }
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
        // Startet genau diesen Einsatz, ohne Umweg über die große Karte (Stefan, 15.12.2026).
        if st != .done && state.activeShift == nil {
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
            .padding(.horizontal, 12).padding(.vertical, 11)
            .background(Palette.fill, in: RoundedRectangle(cornerRadius: 28, style: .continuous))
            .opacity(st == .done ? 0.8 : 1)
    }

    private var header: some View {
        HStack(alignment: allDone ? .center : .firstTextBaseline) {
            VStack(alignment: .leading, spacing: 2) {
                // Ist alles erledigt, sagt es der Kopf selbst: kein zweites „Heute" darunter (Stefan, 23.12.2026).
                if allDone {
                    // Nur das Datum, klein und ruhig wie „Nächste Schicht": die große Zahl darunter ist die Überschrift.
                    dayLine.lineLimit(1).fixedSize()
                } else {
                    Text(T("Heute")).font(.pt(26, .heavy)).tracking(-0.6).foregroundStyle(Palette.ink)
                    // Das Datum bricht nie um (23.12.2026: „Mittwoch, 23." und „Dezember" standen untereinander, weil der Zähler daneben Platz nahm).
                    Text(Fmt.dayLong(Date())).font(.pt(15, .semibold)).foregroundStyle(Palette.soft).lineLimit(1).fixedSize()
                }
            }
            .layoutPriority(1)
            Spacer(minLength: 8)
            if entries.count > 1, !allDone {
                Text(T("%d von %d erledigt", doneCount, entries.count)).font(.pt(15, .bold)).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.92)
            }
            Button { Haptics.tap(); state.planAsMonth = true; state.openPlan() } label: {
                Image(systemName: "calendar").font(.mark(15, .bold)).foregroundStyle(Palette.ink)
                    .frame(width: 38, height: 38).background(Palette.fill, in: Circle())
            }
            .buttonStyle(PressStyle()).accessibilityLabel(T("Plan"))
        }
        .padding(.horizontal, 10).padding(.top, 8).padding(.bottom, 2)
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

/// Der Haken zeichnet sich einmal, ohne Kreis und ohne Wellen.
/// Der erledigte Tag als kleine weiße Münze mit Haken (Stefan, 26.12.2026, 08:54: „rund, kleiner, animieren, 3D").
/// Sie dreht sich beim Erscheinen einmal um sich selbst, dann zeichnet sich der Haken. Danach ist Ruhe.
private struct DoneCoin: View {
    @Environment(\.accessibilityReduceMotion) private var still
    @State private var turned = false
    var body: some View {
        ZStack {
            // Der Rand der Münze: ein Hauch tiefer und dunkler, dadurch hat sie Dicke.
            Circle().fill(LinearGradient(colors: [Color(hex: 0xB9CCDF), Color(hex: 0x8FA9C4)], startPoint: .top, endPoint: .bottom)).offset(y: 1.5)
            Circle().fill(LinearGradient(colors: [.white, Color(hex: 0xE6EEF6)], startPoint: .topLeading, endPoint: .bottomTrailing))
            DrawnCheck().frame(width: 10, height: 7.5)
        }
        .frame(width: 24, height: 24)
        .rotation3DEffect(.degrees(turned || still ? 0 : -360), axis: (x: 0.12, y: 1, z: 0), perspective: 0.55)
        .scaleEffect(turned || still ? 1 : 0.6)
        .onAppear { withAnimation(.spring(response: 0.95, dampingFraction: 0.72).delay(0.2)) { turned = true } }
    }
}

private struct DrawnCheck: View {
    @Environment(\.accessibilityReduceMotion) private var still
    @State private var drawn = false
    private struct Line: Shape {
        func path(in r: CGRect) -> Path {
            var p = Path()
            p.move(to: CGPoint(x: r.minX, y: r.minY + r.height * 0.55))
            p.addLine(to: CGPoint(x: r.minX + r.width * 0.36, y: r.maxY))
            p.addLine(to: CGPoint(x: r.maxX, y: r.minY))
            return p
        }
    }
    var body: some View {
        let to: CGFloat = drawn || still ? 1 : 0
        let pen = StrokeStyle(lineWidth: 2.6, lineCap: .round, lineJoin: .round)
        Line().trim(from: 0, to: to)
            .stroke(LinearGradient(colors: [Color(hex: 0x2C4A6E), Color(hex: 0x5D7A98)], startPoint: .bottomLeading, endPoint: .topTrailing), style: pen)
            .onAppear { withAnimation(.easeOut(duration: 0.55).delay(0.65)) { drawn = true } }
    }
}

/// Der Markenverlauf der Tageskarte: das Licht wandert ganz langsam, mit „Bewegung reduzieren" steht es.
struct DoneGlow: View {
    @Environment(\.accessibilityReduceMotion) private var still
    @State private var on = false
    var body: some View {
        ZStack {
            LinearGradient(stops: [.init(color: Color(hex: 0x0A132A), location: 0), .init(color: Color(hex: 0x2C4A6E), location: 0.5),
                                   .init(color: Color(hex: 0x5D7A98), location: 1)], startPoint: .topLeading, endPoint: .bottomTrailing)
            GeometryReader { g in
                RadialGradient(colors: [Color(hex: 0x7AC3FF).opacity(0.5), Color(hex: 0x7AC3FF).opacity(0)], center: .center, startRadius: 0, endRadius: g.size.width * 0.42)
                    .frame(width: g.size.width * 0.84, height: g.size.width * 0.84)
                    .position(x: g.size.width * (on ? 0.95 : 0.45), y: g.size.height * (on ? 0.9 : 1.15))
            }
        }
        .onAppear {
            guard !still else { return }
            withAnimation(.easeInOut(duration: 7).repeatForever(autoreverses: true)) { on = true }
        }
        .accessibilityHidden(true)
    }
}
