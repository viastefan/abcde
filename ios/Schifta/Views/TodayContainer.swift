import SwiftUI

/// „Heute" als ein großer Container: Tagesplan mit allen Objekten des Tages (Zeit, Adresse,
/// Status), darin der farbige Start-Container für das gewählte Objekt. Mehrere Objekte an einem
/// Tag: das erste offene ist vorgewählt, ein Tipp auf ein anderes wählt es zum Starten. Beenden
/// hakt das Objekt ab, das nächste offene wird automatisch vorgewählt.
struct TodayContainer: View {
    @EnvironmentObject private var state: AppState
    let isLead: Bool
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

    private var current: ScheduleEntry? {
        if let a = state.activeShift, let e = entries.first(where: { name($0).lowercased() == (a.label ?? "").lowercased() }) { return e }
        if let id = selectedId, let e = entries.first(where: { $0.id == id }), status(e) != .done { return e }
        return entries.first(where: { status($0) == .open }) ?? entries.first
    }

    private var doneCount: Int { entries.filter { status($0) == .done }.count }

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            header
            if entries.count > 0 { plan }
            ShiftCard(
                shift: state.activeShift,
                next: current,
                more: 0,
                sites: state.sites,
                selectedSite: $selectedSite,
                busy: state.busyShift,
                onStart: onStart, onPause: onPause, onResume: onResume, onEnd: onEnd
            )
            .contentShape(RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous))
            .onTapGesture {
                if state.activeShift != nil { onOpen(.active) }
                else if let e = current { onOpen(.entry(e)) }
                else { onOpen(.idle) }
            }
        }
        .padding(14)
        .background {
            ZStack {
                Palette.surface
                LinearGradient(colors: [Palette.live.opacity(0.10), Palette.live.opacity(0.02)], startPoint: .topLeading, endPoint: .bottomTrailing)
            }
            .clipShape(RoundedRectangle(cornerRadius: 40, style: .continuous))
        }
        .onChange(of: current?.id) { _, _ in if let c = current, state.activeShift == nil { selectedSite = name(c) } }
        .onAppear { if let c = current, state.activeShift == nil, selectedSite == nil { selectedSite = name(c) } }
        .animation(.schifta, value: current?.id)
    }

    private var header: some View {
        HStack(alignment: .firstTextBaseline) {
            VStack(alignment: .leading, spacing: 2) {
                Text(T("Heute")).font(.system(size: 26, weight: .heavy)).tracking(-0.6).foregroundStyle(Palette.ink)
                Text(Fmt.dayLong(Date())).font(Typo.small.weight(.semibold)).foregroundStyle(Palette.soft)
            }
            Spacer()
            if entries.count > 1 {
                Text(T("%d von %d erledigt", doneCount, entries.count)).font(Typo.strong).foregroundStyle(Palette.soft)
            }
            Button { state.homeRoute = .plan } label: {
                Image(systemName: "calendar").font(.system(size: 15, weight: .bold)).foregroundStyle(Palette.ink)
                    .frame(width: 38, height: 38).background(Palette.fill, in: Circle())
            }
            .buttonStyle(PressStyle())
        }
        .padding(.horizontal, 8).padding(.top, 6)
    }

    private var plan: some View {
        VStack(spacing: 0) {
            ForEach(Array(entries.enumerated()), id: \.element.id) { i, e in
                let st = status(e)
                let isCurrent = current?.id == e.id
                Button {
                    guard state.activeShift == nil, st != .done else { return }
                    withAnimation(.schifta) { selectedId = e.id }
                } label: {
                    HStack(spacing: 14) {
                        ZStack {
                            Circle().stroke(st == .done ? Palette.live : (isCurrent ? Palette.live : Palette.faint), lineWidth: 2.5).frame(width: 26, height: 26)
                            if st == .done { Circle().fill(Palette.live).frame(width: 26, height: 26); Image(systemName: "checkmark").font(.system(size: 12, weight: .heavy)).foregroundStyle(.white) }
                            else if st == .running { Circle().fill(Palette.live).frame(width: 10, height: 10) }
                        }
                        VStack(alignment: .leading, spacing: 2) {
                            Text(name(e)).font(Typo.strong).foregroundStyle(st == .done ? Palette.faint : Palette.ink)
                                .strikethrough(st == .done, color: Palette.faint)
                                .lineLimit(2).minimumScaleFactor(0.85)
                            if let line = state.site(forEntry: e)?.addressLine { Text(line).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(1) }
                        }
                        Spacer(minLength: 8)
                        VStack(alignment: .trailing, spacing: 2) {
                            Text(e.timeRange).font(Typo.small.weight(.bold)).monospacedDigit().foregroundStyle(st == .done ? Palette.faint : Palette.ink)
                                .lineLimit(1).fixedSize(horizontal: true, vertical: false)
                            if st == .running { Text(T("Läuft")).font(.system(size: 12, weight: .heavy)).foregroundStyle(Palette.live) }
                        }
                    }
                    .padding(.horizontal, 12).padding(.vertical, 12)
                    .background(isCurrent && st != .done ? Palette.live.opacity(0.12) : Color.clear, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
                }
                .buttonStyle(.plain)
                if i < entries.count - 1 { Divider().padding(.leading, 52).opacity(0.5) }
            }
        }
    }
}
