import SwiftUI

// Kalender der Leitung (Stefan, 02.01.2027, Punkt 26 und 57): Ein Tipp auf einen belegten Eintrag zeigt genau diese Schicht und lässt sie
// ändern, von Hand oder mit einem Satz an Nello („Lieber Anna, von 9 bis 13 Uhr"). Absagen geht hier mit Grund, auch Unwetter oder Schnee.
// Gespeichert wird über die Wege, die es schon gibt: `api/admin/assign` (Zeit), `api/admin/reassign` (Person), `api/schedule/cancel`.

/// Eben eingeplant: der Kalender zeigt den Einsatz sofort, ohne auf den Server zu warten.
struct PlannedEntry: Equatable {
    var email: String
    var date: String
    var startTime: String
    var endTime: String
    var label: String
    var title: String
    var mark: String { email.lowercased() + "|" + date + "|" + startTime }
}

/// Kleines Schild „Eingeplant" mit gezeichnetem Haken, das kurz an der neuen Zeile steht.
struct FreshPlanMark: View {
    var text: String = T("Eingeplant")
    var body: some View {
        HStack(spacing: 4) {
            SealCheck(size: 36).frame(width: 20, height: 16)
            Text(text).font(.pt(14, .semibold)).foregroundStyle(TagTone.green.ink).lineLimit(1).fixedSize()
        }
        .padding(.leading, 6).padding(.trailing, 10).frame(height: 26)
        .background(TagTone.green.fill, in: Capsule())
        .transition(.scale(scale: 0.7, anchor: .trailing).combined(with: .opacity))
        .accessibilityLabel(text)
    }
}

/// Beginn oder Ende als ruhige Kachel mit dem Rad des Systems.
struct PlanTimeTile: View {
    let label: String
    @Binding var at: Date
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(label).font(.pt(14, .medium)).foregroundStyle(Palette.soft)
            DatePicker(label, selection: $at, displayedComponents: .hourAndMinute).labelsHidden()
                .environment(\.locale, Locale(identifier: "de_DE"))
        }
        .padding(14).frame(maxWidth: .infinity, alignment: .leading)
        .background(Palette.surface, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
    }
}

struct PlanEntryEditSheet: View {
    enum Outcome { case changed(PlannedEntry), cancelled }

    let entry: ScheduleEntry
    let members: [CalMember]
    /// Sofort an den Kalender: was jetzt gilt.
    var done: (Outcome) -> Void
    /// „Alles zur Schicht": das volle Blatt mit Aufgaben, Weg und Räumen.
    var more: () -> Void

    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    @State private var who: String
    @State private var start: Date
    @State private var end: Date
    @State private var busy = false
    @State private var problem: String?
    /// Was der Server zu Person und Zeit anmerkt (Abwesenheit, Ruhezeit, Doppeltes). Gesehen heißt: „Trotzdem speichern".
    @State private var hints: [String] = []
    @State private var hintsFor = ""
    @State private var hearing = false
    @State private var cancelling = false
    @State private var reason: String?
    @State private var weather: String?

    private struct Hints: Decodable { var warnings: [String]? }
    private struct Why: Decodable { var weather: String?; var pick: String? }

    init(entry: ScheduleEntry, members: [CalMember], done: @escaping (Outcome) -> Void, more: @escaping () -> Void) {
        self.entry = entry; self.members = members; self.done = done; self.more = more
        _who = State(initialValue: (entry.userEmail ?? "").lowercased())
        _start = State(initialValue: Self.clock(entry.startTime ?? "08:00"))
        _end = State(initialValue: Self.clock(entry.endTime ?? entry.startTime ?? "12:00"))
    }

    private static let format: DateFormatter = { let f = DateFormatter(); f.locale = Locale(identifier: "en_US_POSIX"); f.dateFormat = "HH:mm"; return f }()
    private static func clock(_ s: String) -> Date { format.date(from: s) ?? Date() }
    private var from: String { Self.format.string(from: start) }
    private var to: String { Self.format.string(from: end) }
    private var owner: String { (entry.userEmail ?? "").lowercased() }
    private var site: String { entry.place(state.sites) }
    private var day: String { entry.date ?? Fmt.dayKey(Date()) }
    private var timeChanged: Bool { from != (entry.startTime ?? "") || to != (entry.endTime ?? "") }
    private var changed: Bool { who != owner || timeChanged }
    private var stamp: String { who + "|" + from + "|" + to }
    private func name(_ email: String) -> String { members.first { $0.email.lowercased() == email }?.displayName ?? email }

    var body: some View {
        FootScroll {
            VStack(alignment: .leading, spacing: 24) {
                if cancelling { cancelPart } else { editPart }
                if let problem {
                    Text(problem).font(.pt(15, .semibold)).foregroundStyle(Palette.danger).fixedSize(horizontal: false, vertical: true)
                        .padding(14).frame(maxWidth: .infinity, alignment: .leading)
                        .background(Palette.danger.opacity(0.1), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, Metrics.pagePadding).padding(.top, Metrics.gripSpace).padding(.bottom, 12)
        } foot: {
            if hearing { EmptyView() } else if cancelling {
                BigButton(title: T("Absagen"), busy: busy) { cancel() }
                quiet(T("Doch nicht"), Palette.ink) { withAnimation(.schifta) { cancelling = false; problem = nil } }
            } else {
                BigButton(title: !hints.isEmpty && hintsFor == stamp ? T("Trotzdem speichern") : T("Speichern"), busy: busy) { save() }.disabled(!changed)
                quiet(T("Einsatz absagen"), Palette.danger) { withAnimation(.schifta) { cancelling = true; problem = nil }; Task { await loadWeather() } }
            }
        }
        .pageBackground()
        .animation(.schifta, value: cancelling)
        .animation(.schifta, value: hints)
    }

    private func quiet(_ title: String, _ ink: Color, _ go: @escaping () -> Void) -> some View {
        Button { Haptics.tap(); go() } label: {
            Text(title).font(Typo.strong).foregroundStyle(ink).frame(maxWidth: .infinity, minHeight: 44).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle()).disabled(busy)
    }

    /// Genau diese Schicht: Objekt, Tag, Zeit und Person.
    private var head: some View {
        HStack(spacing: 14) {
            if !site.isEmpty { SitePhotoBadge(name: site, size: 56) }
            VStack(alignment: .leading, spacing: 2) {
                Text(site.isEmpty ? T("Ohne Objekt") : site).font(.pt(22, .heavy)).tracking(-0.4).foregroundStyle(Palette.ink).lineLimit(1)
                Text(Fmt.date(fromDayKey: day).map { Fmt.dayLong($0) } ?? day).font(.pt(15, .medium)).foregroundStyle(Palette.soft).lineLimit(1)
            }
            Spacer(minLength: 0)
        }
    }

    @ViewBuilder private var editPart: some View {
        // Sagen statt tippen: der Satz füllt Person und Zeit darunter, gespeichert wird erst mit der Taste.
        NelloFill(topic: "einsatz", ask: T("Was soll anders sein?"), sub: T("Sag es Nello, oder ändere es unten."), hint: T("Lieber Anna, von 9 bis 13 Uhr"), live: $hearing, known: {
            ["who": name(who), "date": day, "startTime": from, "endTime": to, "siteName": site]
        }) { f in
            if let n = f.words("who"), let m = members.first(where: { $0.displayName == n || ($0.name ?? "") == n }) { who = m.email.lowercased() }
            if let s = f.words("startTime") { start = Self.clock(s) }
            if let e = f.words("endTime") { end = Self.clock(e) }
        }
        if !hearing {
            head
            VStack(alignment: .leading, spacing: 10) {
                HStack(alignment: .firstTextBaseline) {
                    Text(T("Wann")).sectionHead()
                    Spacer(minLength: 8)
                    Text(verbatim: from + " – " + to).font(.pt(15, .semibold)).monospacedDigit().foregroundStyle(Palette.ink).contentTransition(.numericText())
                }
                HStack(spacing: 12) { PlanTimeTile(label: T("Beginn"), at: $start); PlanTimeTile(label: T("Ende"), at: $end) }
            }
            VStack(alignment: .leading, spacing: 10) {
                Text(T("Wer")).sectionHead()
                WrapRow(spacing: 8) {
                    ForEach(members) { m in FaceChip(name: m.displayName, email: m.email, on: who == m.email.lowercased()) { who = m.email.lowercased() } }
                }
            }
            if !hints.isEmpty, hintsFor == stamp {
                VStack(alignment: .leading, spacing: 6) {
                    Text(T("Bitte prüfen")).font(.pt(15, .semibold)).foregroundStyle(TagTone.yellow.ink)
                    ForEach(hints, id: \.self) { h in Text(h).font(.pt(15, .medium)).foregroundStyle(TagTone.yellow.ink).fixedSize(horizontal: false, vertical: true) }
                }
                .padding(14).frame(maxWidth: .infinity, alignment: .leading)
                .background(TagTone.yellow.wash, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                .transition(.opacity)
            }
            Button { Haptics.tap(); dismiss(); more() } label: {
                HStack(spacing: 12) {
                    Image("i3d-aufgaben").resizable().scaledToFit().frame(width: 26, height: 26)
                    Text(T("Alles zur Schicht")).font(Typo.strong).foregroundStyle(Palette.ink)
                    Spacer(minLength: 0)
                }
                .padding(.horizontal, 16).frame(maxWidth: .infinity, minHeight: 56, alignment: .leading)
                .background(Palette.surface, in: RoundedRectangle(cornerRadius: 20, style: .continuous)).contentShape(Rectangle())
            }
            .buttonStyle(PressStyle()).accessibilityHint(T("Aufgaben, Weg und Räume"))
        }
    }

    @ViewBuilder private var cancelPart: some View {
        Text(T("Einsatz absagen?")).sheetTitle()
        head
        HStack(spacing: 11) {
            Avatar(name: name(owner), size: 40, email: owner, opens: false, live: false)
            VStack(alignment: .leading, spacing: 1) {
                Text(Who.shown(name(owner), owner)).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1)
                Text(verbatim: entry.timeRange).font(.pt(15, .medium)).monospacedDigit().foregroundStyle(Palette.soft)
            }
            Spacer(minLength: 0)
        }
        if let weather, !weather.isEmpty {
            HStack(alignment: .firstTextBaseline, spacing: 8) {
                Image(systemName: "cloud.snow").font(.mark(14, .semibold)).foregroundStyle(TagTone.yellow.ink)
                Text(weather).font(.pt(15, .medium)).foregroundStyle(TagTone.yellow.ink).fixedSize(horizontal: false, vertical: true)
            }
            .padding(12).frame(maxWidth: .infinity, alignment: .leading)
            .background(TagTone.yellow.wash, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
        }
        VStack(alignment: .leading, spacing: 10) {
            Text(T("Grund")).sectionHead()
            WrapRow(spacing: 8) {
                ForEach(NelloCancel.standard) { r in PickChip(NelloCancel.word(r), on: reason == r.id) { reason = reason == r.id ? nil : r.id } }
            }
            Text(owner == (state.me?.email ?? "").lowercased() ? T("Der Einsatz wird aus dem Plan genommen.") : T("%@ bekommt sofort eine Nachricht.", name(owner).components(separatedBy: " ").first ?? ""))
                .font(.pt(14, .medium)).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
        }
    }

    /// Warnlage am Objekt für den Tag: nur ein Hinweis, der Grund ist dann vorgewählt.
    private func loadWeather() async {
        guard weather == nil, !site.isEmpty else { return }
        if let w: Why = try? await state.api.get("api/schedule/cancel", query: ["date": day, "site": site]) {
            withAnimation(.schifta) { weather = w.weather ?? ""; if reason == nil, let p = w.pick { reason = p } }
        }
    }

    private func save() {
        guard !busy, changed else { return }
        busy = true; problem = nil
        let mail = who, a = from, b = to, mark = stamp
        Task {
            do {
                // Erst nachsehen, ob etwas dagegen spricht. Die Leitung entscheidet, gesperrt wird nichts.
                if hintsFor != mark {
                    let h: Hints? = try? await state.api.get("api/admin/assign", query: ["forEmail": mail, "startTime": a, "endTime": b, "dates": day, "entryId": entry.id])
                    hintsFor = mark
                    if let w = h?.warnings, !w.isEmpty { hints = w; busy = false; Haptics.notify(.warning); return }
                    hints = []
                }
                if timeChanged {
                    _ = try await state.api.raw("POST", "api/admin/assign", body: ["kind": "schedule.update", "forEmail": owner, "entryId": entry.id, "startTime": a, "endTime": b])
                }
                if mail != owner {
                    _ = try await state.api.raw("POST", "api/admin/reassign", body: ["entryId": entry.id, "fromEmail": owner, "toEmail": mail])
                }
                Haptics.notify(.success)
                done(.changed(PlannedEntry(email: mail, date: day, startTime: a, endTime: b, label: site, title: entry.title ?? site)))
                dismiss()
            } catch { problem = state.handle(error); Haptics.notify(.error) }
            busy = false
        }
    }

    private func cancel() {
        guard !busy else { return }
        busy = true; problem = nil
        Task {
            do {
                _ = try await NelloCancelRun.send([(entryId: entry.id, email: owner)], reason: reason, state)
                Haptics.notify(.success)
                done(.cancelled)
                dismiss()
            } catch { problem = state.handle(error); Haptics.notify(.error) }
            busy = false
        }
    }
}
