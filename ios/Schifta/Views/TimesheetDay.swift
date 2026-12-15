import SwiftUI

// Der Tag in Stunden und Geld und der Verlauf jeder Schicht: `GET /api/timesheet`.
// Gleich wie DayWages.tsx und ShiftEvents.tsx im Web.

struct DayRow: Decodable, Identifiable, Equatable {
    struct Goodwill: Decodable, Equatable { var minutes: Int; var byName: String? }
    var id: String
    var email: String
    var name: String
    var label: String?
    var status: String?
    var startAt: String
    var endAt: String?
    var minutes: Int
    var goodwill: Goodwill?
    var roundTo: Int?
    var early: Int?
    var rate: Double?
    var wage: Double?
    var locked: Bool?
}

struct DayRowsResponse: Decodable { var day: String?; var rows: LossyList<DayRow>?; var lead: Bool?; var total: Double? }

struct ShiftEventItem: Decodable, Equatable {
    var at: String
    var kind: String
    var title: String
    var text: String?
    var photo: String?
    var tone: Color {
        switch kind {
        case "start", "weiter", "freigabe": return Color(hex: 0x2F9A5C)
        case "pause": return Color(hex: 0xB7ACA2)
        case "fahrt", "unterschrift": return Color(hex: 0x5590B5)
        case "foto": return Color(hex: 0x8A6FC0)
        case "ende": return Palette.ink
        case "zurueck", "hinweis": return Color(hex: 0xD4462B)
        case "kulanz": return Color(hex: 0xC79A2B)
        default: return Palette.live
        }
    }
}

/// Verlauf einer Schicht: was wann passiert ist, mit Fotos.
struct ShiftEventsList: View {
    @EnvironmentObject private var state: AppState
    let id: String
    var email: String? = nil
    @State private var events: [ShiftEventItem]?
    private struct R: Decodable { var events: LossyList<ShiftEventItem>? }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            if let events {
                ForEach(Array(events.enumerated()), id: \.offset) { i, e in
                    HStack(alignment: .top, spacing: 14) {
                        VStack(spacing: 4) {
                            Circle().fill(e.tone).frame(width: 12, height: 12).padding(.top, 5)
                            if i < events.count - 1 { Capsule().fill(Palette.ink.opacity(0.12)).frame(width: 2).frame(maxHeight: .infinity) }
                        }
                        Text(Fmt.time(iso: e.at)).font(Typo.small).monospacedDigit().foregroundStyle(Palette.soft).frame(width: 46, alignment: .leading).padding(.top, 1)
                        VStack(alignment: .leading, spacing: 1) {
                            Text(e.title).font(Typo.strong).foregroundStyle(Palette.ink)
                            if let t = e.text, !t.isEmpty { Text(t).font(Typo.small).foregroundStyle(Palette.soft) }
                        }
                        Spacer(minLength: 0)
                        if let p = absoluteURL(e.photo) {
                            AsyncImage(url: p) { $0.image?.resizable().scaledToFill() }.frame(width: 64, height: 64).clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
                        }
                    }
                    .padding(.bottom, i < events.count - 1 ? 14 : 0)
                    .accessibilityElement(children: .combine)
                }
            } else {
                ProgressView().frame(maxWidth: .infinity, minHeight: 70)
            }
        }
        .task {
            let q = email.map { ["shift": id, "email": $0] } ?? ["shift": id]
            let r: R? = try? await state.api.get("api/timesheet", query: q)
            withAnimation(.schifta) { events = r?.events?.items ?? [] }
        }
    }
}

/// Eine eigene Schicht im Stundenzettel: Objekt, Zeit, Dauer. Ein Tipp zeigt den Verlauf.
struct ShiftLogRow: View {
    let shift: Shift
    @State private var open = false
    var body: some View {
        Card(padding: 16) {
            VStack(alignment: .leading, spacing: 18) {
                Button { Haptics.tap(); withAnimation(.schifta) { open.toggle() } } label: {
                    HStack(spacing: 14) {
                        SitePhotoBadge(name: shift.label ?? T("Schicht"), size: 50, mark: true)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(shift.label ?? T("Ohne Objekt")).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1)
                            Text((shift.startDate.map { Fmt.dayShort($0) + ", " } ?? "") + T("%@ bis %@", Fmt.time(iso: shift.startAt), Fmt.time(iso: shift.endAt))).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.85)
                        }
                        Spacer(minLength: 4)
                        VStack(alignment: .trailing, spacing: 2) {
                            Text(Fmt.duration(ms: shift.netMs())).font(Typo.strong).monospacedDigit().foregroundStyle(Palette.ink)
                            if shift.approval?.status == "freigegeben" { Image(systemName: "checkmark.circle.fill").font(.system(size: 15, weight: .bold)).foregroundStyle(Color(hex: 0x2F9A5C)).accessibilityLabel(T("Freigegeben")) }
                            else if shift.approval?.status == "zurueck" { Text(T("Zurückgegeben")).font(Typo.small.weight(.semibold)).foregroundStyle(Palette.danger) }
                        }
                    }
                    .contentShape(Rectangle())
                }
                .buttonStyle(PressStyle())
                if open { ShiftEventsList(id: shift.id).transition(.opacity.combined(with: .move(edge: .top))) }
            }
        }
    }
}

/// Für die Leitung: wer war heute wo, wie lange, was kostet es. „Aufrunden" schenkt den
/// Rest bis zur vollen Stunde. Tage davor über die Reihe darüber.
struct DayWagesCard: View {
    @EnvironmentObject private var state: AppState
    /// Auf „Heute": nur, wenn schon jemand gearbeitet hat, ohne Tage.
    var home = false
    @State private var day = Calendar.current.startOfDay(for: Date())
    @State private var data: DayRowsResponse?
    @State private var open = ""
    @State private var busy = ""

    private var rows: [DayRow] { (data?.rows?.items ?? []).filter { $0.minutes > 0 || $0.status != "done" } }
    private var days: [Date] { (0..<14).reversed().compactMap { Calendar.current.date(byAdding: .day, value: -$0, to: Calendar.current.startOfDay(for: Date())) } }

    private var visible: Bool { !home || rows.contains(where: { $0.status == "done" }) }

    var body: some View {
        VStack(spacing: 0) {
            if visible {
                VStack(alignment: .leading, spacing: Metrics.headingGap) {
                    HStack(alignment: .firstTextBaseline) {
                        Text(home ? T("Heute gearbeitet") : T("Team")).font(home ? .system(size: 26, weight: .heavy) : Typo.title).foregroundStyle(Palette.ink)
                        Spacer()
                        if let t = data?.total, t > 0 { Text(Fmt.euro(t)).font(Typo.title).monospacedDigit().foregroundStyle(Palette.ink).contentTransition(.numericText(value: t)) }
                    }
                    if !home { dayRow }
                    Card(padding: 8) {
                        VStack(spacing: 0) {
                            if data == nil { ProgressView().frame(maxWidth: .infinity, minHeight: 90) }
                            else if rows.isEmpty { Text(T("An dem Tag hat niemand gearbeitet")).font(Typo.body).foregroundStyle(Palette.soft).frame(maxWidth: .infinity, minHeight: 80) }
                            ForEach(rows) { row($0) }
                        }
                    }
                }
            }
        }
        // Ohne Inhalt auch kein Abstand auf „Heute".
        .padding(.bottom, visible ? 0 : -Metrics.sectionGap)
        .task(id: day) { await load() }
    }

    private var dayRow: some View {
        ScrollViewReader { proxy in
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 6) {
                    ForEach(days, id: \.self) { d in
                        let on = Calendar.current.isDate(d, inSameDayAs: day)
                        Button { Haptics.select(); open = ""; withAnimation(.schifta) { day = d } } label: {
                            VStack(spacing: 2) {
                                Text(d.formatted(.dateTime.weekday(.short))).font(Typo.small)
                                Text(d.formatted(.dateTime.day())).font(Typo.section)
                            }
                            .foregroundStyle(on ? Palette.startGlyph : Palette.ink).frame(width: 52, height: 64)
                            .background(on ? Palette.ink : Palette.surface, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
                        }
                        .buttonStyle(PressStyle()).id(d).accessibilityLabel(Fmt.dayLong(d)).accessibilityAddTraits(on ? .isSelected : [])
                    }
                }
                .padding(.horizontal, Metrics.pagePadding)
            }
            .padding(.horizontal, -Metrics.pagePadding)
            .onAppear { proxy.scrollTo(day, anchor: .trailing) }
        }
    }

    private func row(_ r: DayRow) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            Button { Haptics.tap(); withAnimation(.schifta) { open = open == r.id ? "" : r.id } } label: {
                HStack(spacing: 14) {
                    Avatar(name: r.name, size: 48, email: r.email)
                        .overlay(alignment: .bottomTrailing) { if let l = r.label, !l.isEmpty { SiteBadge(name: l, size: 23).offset(x: 6, y: 3) } }
                    VStack(alignment: .leading, spacing: 2) {
                        Text(r.name.components(separatedBy: " ").first ?? r.name).font(Typo.strong).foregroundStyle(Palette.ink)
                        Text([r.label, T("%@ bis %@", Fmt.time(iso: r.startAt), r.endAt == nil ? T("jetzt") : Fmt.time(iso: r.endAt))].compactMap { $0 }.joined(separator: ", ")).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(2).multilineTextAlignment(.leading)
                    }
                    Spacer(minLength: 4)
                    VStack(alignment: .trailing, spacing: 2) {
                        Text(r.wage.map { Fmt.euro($0) } ?? Fmt.duration(ms: Double(r.minutes) * 60_000)).font(Typo.strong).monospacedDigit().foregroundStyle(Palette.ink)
                        if r.wage != nil { Text(Fmt.duration(ms: Double(r.minutes + (r.goodwill?.minutes ?? 0)) * 60_000)).font(Typo.small).monospacedDigit().foregroundStyle(Palette.soft) }
                    }
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(PressStyle())
            HStack(spacing: 8) {
                if let e = r.early { chip(T("%d min früher fertig", e), Color(hex: 0x2F9A5C)) }
                if r.status != "done" { chip(T("Läuft"), Palette.live) }
                if r.locked != true, let up = r.roundTo {
                    Button { round(r, "round") } label: { Text(T("Aufrunden, +%d min", up)).font(Typo.small.weight(.bold)).foregroundStyle(Palette.ink).padding(.horizontal, 14).frame(height: 38).background(Palette.fill, in: Capsule()) }
                        .buttonStyle(PressStyle()).disabled(busy == r.id)
                } else if r.locked != true, r.goodwill != nil {
                    Button { round(r, "unround") } label: { Label(T("Aufgerundet"), systemImage: "checkmark").font(Typo.small.weight(.bold)).foregroundStyle(Color(light: 0x8D6A12, dark: 0xEAC465)).padding(.horizontal, 14).frame(height: 38).background(Color(hex: 0xC79A2B).opacity(0.18), in: Capsule()) }
                        .buttonStyle(PressStyle()).disabled(busy == r.id).accessibilityHint(T("Nimmt das Aufrunden zurück"))
                }
            }
            .padding(.leading, 62)
            if open == r.id { ShiftEventsList(id: r.id, email: r.email).padding(.horizontal, 4).padding(.top, 4).transition(.opacity) }
        }
        .padding(.horizontal, 12).padding(.vertical, 12)
    }

    private func chip(_ t: String, _ c: Color) -> some View {
        Text(t).font(Typo.small.weight(.bold)).foregroundStyle(c).padding(.horizontal, 12).frame(height: 32).background(c.opacity(0.14), in: Capsule())
    }

    private func load() async {
        if let r: DayRowsResponse = try? await state.api.get("api/timesheet", query: ["day": Fmt.dayKey(day)]), !Task.isCancelled { withAnimation(.schifta) { data = r } }
    }

    private func round(_ r: DayRow, _ action: String) {
        busy = r.id
        Task {
            do {
                _ = try await state.api.raw("POST", "api/timesheet", body: ["action": action, "shift": r.id, "email": r.email])
                Haptics.notify(.success)
            } catch { state.notice = state.handle(error) }
            await load()
            busy = ""
        }
    }
}
