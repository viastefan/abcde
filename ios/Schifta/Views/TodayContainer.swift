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

    @State private var selectedId: String?

    private var today: String { Fmt.dayKey(Date()) }

    private var entries: [ScheduleEntry] {
        state.schedule.filter { $0.date == today }.sorted { ($0.startTime ?? "") < ($1.startTime ?? "") }
    }

    private func name(_ e: ScheduleEntry) -> String { (e.label ?? e.title ?? "").trimmingCharacters(in: .whitespaces) }

    private enum Status { case open, running, done }

    private func status(_ e: ScheduleEntry) -> Status {
        let n = name(e).lowercased()
        if let a = state.activeShift, (a.label ?? "").lowercased() == n { return .running }
        let done = state.shifts.contains { s in
            s.isDone && (s.label ?? "").lowercased() == n && (s.startDate.map { Calendar.current.isDateInToday($0) } ?? false)
        }
        return done ? .done : .open
    }

    /// Läuft eine Schicht, die zu keinem Plan-Eintrag passt (z. B. ohne Objekt)?
    private var looseShift: Bool {
        guard let a = state.activeShift else { return false }
        return !entries.contains { name($0).lowercased() == (a.label ?? "").lowercased() }
    }

    private var current: ScheduleEntry? {
        if let a = state.activeShift {
            return entries.first(where: { name($0).lowercased() == (a.label ?? "").lowercased() })
        }
        if let id = selectedId, let e = entries.first(where: { $0.id == id }), status(e) != .done { return e }
        return entries.first(where: { status($0) == .open }) ?? entries.first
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

    @ObservedObject private var siteColors = SiteIconStore.shared
    @State private var dayDone = false
    @State private var now = Date()
    /// Nach Feierabend ohne Plan: erst ein Tipp öffnet wieder die große Karte.
    @State private var again = false
    private let tick = Timer.publish(every: 10, on: .main, in: .common).autoconnect()

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            header
            ForEach(ended) { s in endedRow(s) }
            if looseShift && !entries.isEmpty {
                ShiftCard(shift: state.activeShift, next: nil, more: 0, sites: state.sites, selectedSite: $selectedSite, busy: state.busyShift,
                          onStart: onStart, onPause: onPause, onResume: onResume, onEnd: onEnd)
                    .contentShape(RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous))
                    .onTapGesture { onOpen(.active) }
            }
            ForEach(entries) { e in
                let st = status(e)
                if current?.id == e.id && st != .done {
                    ShiftCard(
                        shift: state.activeShift,
                        next: e,
                        more: 0,
                        overview: isLead ? overview : [],
                        sites: state.sites,
                        selectedSite: $selectedSite,
                        busy: state.busyShift,
                        onStart: onStart, onPause: onPause, onResume: onResume, onEnd: onEnd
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
            if entries.isEmpty && state.activeShift == nil && endedToday && !again {
                Button { Haptics.tap(); selectedSite = nil; withAnimation(.schifta) { again = true } } label: {
                    HStack(spacing: 10) {
                        Image(systemName: "play.fill").font(.mark(14, .heavy))
                        Text(T("Noch eine Schicht starten")).font(Typo.strong)
                    }
                    .foregroundStyle(Palette.ink).frame(maxWidth: .infinity, minHeight: 56)
                    .background(Palette.fill, in: Capsule())
                }
                .buttonStyle(PressStyle())
            } else if entries.isEmpty {
                ShiftCard(shift: state.activeShift, next: nil, more: 0, overview: isLead ? overview : [], sites: state.sites, selectedSite: $selectedSite, busy: state.busyShift,
                          onStart: onStart, onPause: onPause, onResume: onResume, onEnd: onEnd)
                    .contentShape(RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous))
                    .onTapGesture { onOpen(state.activeShift != nil ? .active : .idle) }
            }
            if !entries.isEmpty && doneCount == entries.count {
                HStack(spacing: 12) {
                    Image(systemName: "checkmark.seal.fill").font(.mark(22, .bold)).foregroundStyle(Palette.live)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(T("Heute ist alles erledigt")).font(Typo.strong).foregroundStyle(Palette.ink)
                        Text(T("Alle Zeiten sind eingetragen und an die Leitung gemeldet.")).font(Typo.small).foregroundStyle(Palette.soft)
                    }
                }
                .padding(14).frame(maxWidth: .infinity, alignment: .leading)
                .background(Palette.fill, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
            }
        }
        .padding(10)
        .background {
            Palette.surface
                .clipShape(RoundedRectangle(cornerRadius: 40, style: .continuous))
        }
        .onChange(of: current?.id) { _, _ in if let c = current, state.activeShift == nil { selectedSite = name(c) } }
        .onAppear { if let c = current, state.activeShift == nil, selectedSite == nil { selectedSite = name(c) } }
        .onChange(of: doneCount) { old, new in
            guard new > old, !entries.isEmpty, new == entries.count else { return }
            let key = "schifta.dayDone." + today
            guard !UserDefaults.standard.bool(forKey: key) else { return }
            UserDefaults.standard.set(true, forKey: key)
            DispatchQueue.main.asyncAfter(deadline: .now() + 3.2) { dayDone = true }
        }
        .sheet(isPresented: $dayDone) {
            DayDoneSheet(count: entries.count, names: entries.map { name($0) })
                .presentationDetents([.medium]).presentationDragIndicator(.visible).presentationCornerRadius(40)
        }
        .animation(.schifta, value: current?.id)
        .animation(.schifta, value: doneCount)
        .animation(.spring(response: 0.55, dampingFraction: 0.82), value: ended.map(\.id))
        .onReceive(tick) { now = $0 }
        .onChange(of: state.activeShift?.id) { _, _ in now = Date(); again = false }
    }

    /// Beendete Schicht, zusammengefahren: Name, „Abgeschlossen" und die Uhrzeit.
    private func endedRow(_ s: Shift) -> some View {
        let n = (s.label ?? "").isEmpty ? T("Schicht") : (s.label ?? "")
        let c = siteColors.color(for: n)
        return Button { state.homeRoute = .hours } label: {
            HStack(spacing: 12) {
                Image(systemName: "checkmark").font(.mark(17, .heavy)).foregroundStyle(.white)
                    .frame(width: 42, height: 42).background(c, in: Circle())
                VStack(alignment: .leading, spacing: 1) {
                    Text(n).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1)
                    Text(T("Abgeschlossen")).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(1)
                }
                Spacer(minLength: 8)
                Text(span(s)).font(Typo.small.weight(.bold)).monospacedDigit().foregroundStyle(Palette.ink)
                    .lineLimit(1).fixedSize(horizontal: true, vertical: false)
            }
            .padding(.leading, 11).padding(.trailing, 18).padding(.vertical, 10)
            .background(c.opacity(0.12), in: Capsule())
            .contentShape(Capsule())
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
        let c = siteColors.color(for: n)
        return Button {
            guard state.activeShift == nil, st != .done else { onOpen(.entry(e)); return }
            Haptics.tap()
            withAnimation(.schifta) { selectedId = e.id }
        } label: {
            HStack(spacing: 12) {
                SitePhotoBadge(name: n, size: 40)
                    .overlay(alignment: .bottomTrailing) {
                        if st == .done { Image(systemName: "checkmark.circle.fill").font(.mark(17, .bold)).foregroundStyle(.white, Palette.live).offset(x: 5, y: 5) }
                    }
                VStack(alignment: .leading, spacing: 2) {
                    Text(n).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1)
                    if st == .done {
                        Text(T("Abgeschlossen · an die Leitung gemeldet")).font(.pt(14, .semibold)).foregroundStyle(Palette.live).lineLimit(1)
                    } else if let line = state.site(forEntry: e)?.addressLine {
                        Text(line).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(1)
                    }
                }
                Spacer(minLength: 8)
                Text(e.timeRange).font(Typo.small.weight(.bold)).monospacedDigit().foregroundStyle(st == .done ? Palette.faint : Palette.ink)
                    .lineLimit(1).fixedSize(horizontal: true, vertical: false)
                if st != .done && state.activeShift == nil {
                    Image(systemName: "play.fill").font(.mark(12, .heavy)).foregroundStyle(.white)
                        .frame(width: 30, height: 30).background(c, in: Circle())
                }
            }
            .padding(.horizontal, 12).padding(.vertical, 11)
            .background(c.opacity(st == .done ? 0.06 : 0.11), in: RoundedRectangle(cornerRadius: 24, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 24, style: .continuous).stroke(c.opacity(st == .done ? 0 : 0.25), lineWidth: 1))
            .opacity(st == .done ? 0.8 : 1)
        }
        .buttonStyle(PressStyle())
    }

    private var header: some View {
        HStack(alignment: .firstTextBaseline) {
            VStack(alignment: .leading, spacing: 2) {
                Text(T("Heute")).font(.pt(26, .heavy)).tracking(-0.6).foregroundStyle(Palette.ink)
                Text(Fmt.dayLong(Date())).font(Typo.small.weight(.semibold)).foregroundStyle(Palette.soft)
            }
            Spacer()
            if entries.count > 1 {
                Text(T("%d von %d erledigt", doneCount, entries.count)).font(Typo.strong).foregroundStyle(Palette.soft)
            }
            Button { state.homeRoute = .plan } label: {
                Image(systemName: "calendar").font(.mark(15, .bold)).foregroundStyle(Palette.ink)
                    .frame(width: 38, height: 38).background(Palette.fill, in: Circle())
            }
            .buttonStyle(PressStyle())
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
            IrisOrb(size: 70, speaking: true).padding(.top, 30)
            Text(T("Geschafft. Heute ist alles erledigt.")).font(.pt(26, .heavy)).tracking(-0.6).multilineTextAlignment(.center).foregroundStyle(Palette.ink)
            Text(T("%d Objekte abgeschlossen. Deine Zeiten sind eingetragen und an die Leitung weitergeleitet.", count))
                .font(Typo.body).foregroundStyle(Palette.soft).multilineTextAlignment(.center)
            HStack(spacing: 8) { ForEach(names.prefix(5), id: \.self) { SiteBadge(name: $0, size: 30) } }
            Spacer(minLength: 0)
            Button { dismiss() } label: {
                Text(T("Feierabend")).font(.pt(19, .heavy)).foregroundStyle(Palette.startGlyph)
                    .frame(maxWidth: .infinity, minHeight: 58).background(Palette.ink, in: Capsule())
            }.buttonStyle(PressStyle())
        }
        .padding(.horizontal, Metrics.pagePadding).padding(.bottom, 20)
        .pageBackground()
        .onAppear { Haptics.notify(.success) }
    }
}
