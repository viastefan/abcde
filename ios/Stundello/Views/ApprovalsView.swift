import SwiftUI

// MARK: - Zeiten freigeben (Leitung): `GET/PATCH /api/admin/times`

/// Gegenstück zu TimeApprovals.tsx (Stefan, 16.12.2026). Was passt, geht mit einer Taste.
/// Was die Prüfung bemerkt hat, steht mit Grund da und wird einzeln entschieden.
struct ApprovalsView: View {
    struct Row: Decodable, Identifiable, Hashable {
        struct Approval: Decodable, Hashable { var status: String? }
        var id: String; var userEmail: String; var userName: String
        var startAt: String; var endAt: String?; var label: String?
        var netMinutes: Int; var breakMinutes: Int?
        var approval: Approval?; var check: ProtectionData.Check?; var note: String?; var own: Bool?
        var hints: [ProtectionData.Point] { (check?.points ?? []).filter { $0.level == "hinweis" } }
        /// Auffällig nach der neuen Prüfung des Servers, auch ohne alten Hinweis: gehört nicht zu „alle passenden".
        var flagged: Bool { !hints.isEmpty || check?.flagged == true }
        /// Sätze, die nur die neue Prüfung kennt.
        var more: [String] { hints.isEmpty ? (check?.findings ?? []) : [] }
    }
    private struct Listing: Decodable { var times: LossyList<Row>? }
    private struct Ok: Decodable { var decided: Int? }
    private struct Person: Identifiable { var id: String; var name: String; var rows: [Row] }

    @EnvironmentObject private var state: AppState
    @State private var rows: [Row] = []
    @State private var loaded = false
    @State private var failed = false
    @State private var busy = false
    @State private var open: String?
    @State private var asking: ApproveAsk?
    @State private var sure: Row?
    @AppStorage("freigaben-gewischt") private var swiped = false
    @State private var back: Row?
    /// Stapel oder Liste. Der Stapel ist der schnelle Weg, die Liste zeigt alles nach Person.
    @AppStorage("freigaben-liste-2") private var asList = false
    /// Als Blatt geöffnet (von „Heute"): mit X oben rechts.
    var inSheet = false
    @Environment(\.dismiss) private var dismiss
    /// Gerade freigegeben, aber noch nicht verschickt: so lange lässt es sich zurücknehmen.
    @State private var waiting: [Row] = []
    @State private var sending: Task<Void, Never>?

    private var mine: [Row] { rows.filter { $0.own == true } }
    /// Auffälliges zuerst: das braucht einen Blick, der Rest geht schnell.
    private var stack: [Row] { rows.filter { $0.own != true && !$0.hints.isEmpty } + rows.filter { $0.own != true && $0.hints.isEmpty } }

    private var people: [Person] {
        var order: [String] = []
        var map: [String: [Row]] = [:]
        for r in rows {
            if map[r.userEmail] == nil { order.append(r.userEmail) }
            map[r.userEmail, default: []].append(r)
        }
        return order.map { Person(id: $0, name: map[$0]?.first?.userName ?? $0, rows: map[$0] ?? []) }
    }

    /// In der Liste ist nur bei der ersten Person mit passenden Zeiten die Taste blau.
    private var mainPerson: String? { people.first { p in !p.rows.contains { $0.own == true } && p.rows.contains { $0.hints.isEmpty } }?.id }

    /// Steht oben keine blaue Sammeltaste, ist nur die erste Karte der Liste blau.
    private var mainRow: String? { mainPerson == nil ? rows.first { $0.own != true }?.id : nil }

    /// Vor „Alle passenden freigeben": wie viele, wie lange und was der Server danach tut (api/admin/times).
    private func askAll(_ list: [Row], name: String? = nil, email: String? = nil) -> ApproveAsk {
        let ids = list.map(\.id)
        let first = name?.components(separatedBy: " ").first ?? ""
        let told = name == nil ? T("Alle bekommen eine Nachricht.") : T("%@ bekommt eine Nachricht.", first)
        return ApproveAsk(title: ids.count == 1 ? T("1 Schicht freigeben?") : T("%d Schichten freigeben?", ids.count), name: name, email: email,
                          rows: [(T("Arbeitszeit"), Money.hours(list.reduce(0) { $0 + $1.netMinutes }))],
                          effects: [T("Die Zeiten sind dann fest."), T("Sie zählen für den Lohn."), told], button: T("Freigeben")) { decide(ids) }
    }

    /// Vor „Trotzdem freigeben": dazu, was die Prüfung bemängelt.
    private func askAnyway(_ r: Row) -> ApproveAsk {
        ApproveAsk(title: T("Trotzdem freigeben?"), name: r.userName, email: r.userEmail, line: when(r),
                   rows: [(T("Arbeitszeit"), Money.hours(r.netMinutes))],
                   effects: [T("Die Zeit ist dann fest."), T("Sie zählt für den Lohn."), T("%@ bekommt eine Nachricht.", r.userName.components(separatedBy: " ").first ?? "")],
                   warning: r.hints.map { Say.point($0) }.joined(separator: "\n"), button: T("Freigeben")) { decide([r.id]) }
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 30) {
                if !loaded { SkeletonCards(count: 3, height: 110) }
                else if failed && rows.isEmpty {
                    EmptyState(symbol: "wifi.slash", title: T("Gerade nicht erreichbar"), text: T("Zieh nach unten, um es noch einmal zu versuchen."))
                } else if rows.isEmpty {
                    EmptyState(symbol: "checkmark.circle", title: T("Alles freigegeben"), text: T("Neue Zeiten stehen hier, sobald jemand eine Schicht beendet."))
                }
                if asList || stack.isEmpty { ForEach(people) { p in personSection(p) } } else { deck }
                if !stack.isEmpty {
                    Button { Haptics.select(); withAnimation(.schifta) { asList.toggle() } } label: {
                        // Klein und leise ganz unten: der Stapel ist der normale Weg.
                        Text(asList ? T("Als Stapel zeigen") : T("Alle als Liste zeigen")).font(.pt(14, .medium)).foregroundStyle(Palette.faint).frame(maxWidth: .infinity, minHeight: 44)
                    }
                    .buttonStyle(PressStyle())
                }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 8).padding(.bottom, 60)
        }
        .pageBackground()
        .pageTitle(T("Zeiten freigeben"))
        .overlay(alignment: .topTrailing) {
            if inSheet {
                Button { Haptics.tap(); dismiss() } label: {
                    Image(systemName: "xmark").font(.mark(15, .semibold)).foregroundStyle(Palette.ink).frame(width: 44, height: 44).background(Palette.fill, in: Circle())
                }
                .buttonStyle(PressStyle()).accessibilityLabel(T("Schließen")).padding(.trailing, Metrics.pagePadding).padding(.top, 10)
            }
        }
        .refreshable { await load() }
        .task { await load() }
        .onDisappear { flush() }
        // Höhe nach Inhalt (Regel, Stefan, 30.12.2026, 20:04): das kurze Blatt füllt nicht den ganzen Bildschirm.
        .sheet(item: $back) { r in SendBackSheet(row: r) { Task { await load() } }.presentationDetents([.height(340), .large]).presentationDragIndicator(.visible) }
        .approveSheet($asking)
    }

    /// Karten zum Wischen (Anregung: beui.dev, MIT): nach rechts freigeben, nach links zurückschicken. Dieselben zwei Wege stehen als Tasten darunter.
    private var deck: some View {
        let fine = stack.filter { !$0.flagged }
        return VStack(spacing: 18) {
            // Die Wisch-Hinweise stehen nur, bis einmal gewischt wurde (Stefan, 30.12.2026, 20:04).
            if !swiped { explain.transition(.opacity) }
            // Jeder Wisch nach rechts fragt mit dem Fenster des Systems nach (Stefan, 30.12.2026, 20:05: „als Safety").
            SwipeDeck(items: stack, right: T("Freigeben"), left: T("Zurück"), asksRight: true) { r in Haptics.tap(); sure = r } onLeft: { r in withAnimation(.schifta) { swiped = true }; back = r } card: { r in face(r) }
                .alert(T("Schicht freigeben?"), isPresented: Binding(get: { sure != nil }, set: { if !$0 { sure = nil } }), presenting: sure) { r in
                    Button(T("Freigeben")) { withAnimation(.schifta) { swiped = true }; approve(r) }
                    Button(T("Abbrechen"), role: .cancel) {}
                } message: { r in
                    Text(r.userName + ", " + Money.hours(r.netMinutes))
                }
            HStack(spacing: 10) {
                Button { if let r = stack.first { back = r } } label: {
                    Text(T("Zurückschicken")).font(Typo.strong).foregroundStyle(Palette.ink).frame(maxWidth: .infinity, minHeight: 48).background(Palette.fill, in: Capsule())
                }
                Button { if let r = stack.first { approve(r) } } label: {
                    Text(T("Freigeben")).font(Typo.strong).foregroundStyle(Palette.startGlyph).frame(maxWidth: .infinity, minHeight: 48).background(Palette.action, in: Capsule())
                }
            }
            .buttonStyle(PressStyle()).disabled(busy)
            HStack {
                Text(stack.count == 1 ? T("Noch 1 Schicht") : T("Noch %d Schichten", stack.count)).font(.pt(15, .medium)).foregroundStyle(Palette.soft).contentTransition(.numericText())
                Spacer(minLength: 8)
                if !waiting.isEmpty {
                    Button { undo() } label: { Text(T("Rückgängig")).font(.pt(15, .semibold)).foregroundStyle(Palette.link).frame(minHeight: 44).contentShape(Rectangle()) }
                        .buttonStyle(PressStyle()).transition(.opacity)
                } else if fine.count > 1 {
                    Button { asking = askAll(fine) } label: { Text(T("Alle %d passenden freigeben", fine.count)).font(.pt(15, .semibold)).foregroundStyle(Palette.link).frame(minHeight: 44).contentShape(Rectangle()) }
                        .buttonStyle(PressStyle()).disabled(busy)
                }
            }
            if !mine.isEmpty { Text(T("Deine eigenen Zeiten gibt die Inhaberin oder eine andere Leitung frei.")).font(Typo.small).foregroundStyle(Palette.soft).frame(maxWidth: .infinity, alignment: .leading) }
        }
    }

    /// Was hier passiert, in zwei Zeilen (Stefan, 30.12.2026, 02:58: „besser darstellen und besser erklären, das Swipen ist geil").
    private var explain: some View {
        // Links und rechts nebeneinander, so wie man wischt (Stefan, 30.12.2026, 20:04).
        HStack(alignment: .top, spacing: 10) {
            way("arrow.left", T("Links: zurück")).frame(maxWidth: .infinity, alignment: .leading)
            way("arrow.right", T("Rechts: freigeben")).frame(maxWidth: .infinity, alignment: .leading)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
    private func way(_ symbol: String, _ text: String) -> some View {
        HStack(alignment: .top, spacing: 10) {
            Image(systemName: symbol).font(.mark(13, .bold)).foregroundStyle(Spark.blue)
                .frame(width: 26, height: 26).background(Spark.blue.opacity(0.12), in: RoundedRectangle(cornerRadius: 9, style: .continuous))
            Text(text).font(.pt(15, .medium)).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true).padding(.top, 3)
        }
    }
    /// Urteil der Prüfung als ruhige Zeile über die ganze Breite: passt (blau) oder bitte ansehen (10 % Rot, normale Schrift;
    /// Stefan, 30.12.2026, 04:31).
    private func verdict(_ text: String, fine: Bool) -> some View {
        let tone = fine ? Spark.blue : Palette.danger
        return HStack(alignment: .top, spacing: 10) {
            Image(systemName: fine ? "checkmark" : "eye").font(.mark(13, .semibold)).foregroundStyle(tone).padding(.top, 3)
            Text(text).font(.pt(15, .medium)).foregroundStyle(Palette.ink).fixedSize(horizontal: false, vertical: true).frame(maxWidth: .infinity, alignment: .leading)
        }
        .padding(.horizontal, 14).padding(.vertical, 11)
        .background(tone.opacity(0.1), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
    }

    private func face(_ r: Row) -> some View {
        let name = (r.label ?? "").trimmingCharacters(in: .whitespaces), tone = name.isEmpty ? Palette.noSite : SiteIconStore.shared.color(for: name)
        return VStack(alignment: .leading, spacing: 0) {
            VStack(alignment: .leading, spacing: 14) {
                HStack(spacing: 12) {
                    Avatar(name: r.userName, size: 46, email: r.userEmail, live: false)
                    VStack(alignment: .leading, spacing: 1) {
                        Text(Who.shown(r.userName, r.userEmail)).font(.pt(17, .semibold)).lineLimit(1)
                        Text(name.isEmpty ? T("Ohne Objekt") : name).font(.pt(15, .medium)).opacity(0.86).lineLimit(1)
                    }
                    Spacer(minLength: 0)
                }
                Text(Money.hours(r.netMinutes)).font(.pt(44, .heavy)).tracking(-1.6).lineLimit(1)
            }
            .foregroundStyle(Palette.ink).padding(20).frame(maxWidth: .infinity, alignment: .leading)
            .background(Palette.surface)
            VStack(alignment: .leading, spacing: 12) {
                Text(when(r)).font(.pt(15, .medium)).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.8)
                DayTrack(from: r.startAt, to: r.endAt, tint: tone)
                if !r.flagged, r.note == nil { verdict(T("Passt zum Plan"), fine: true) }
                ForEach(r.more.prefix(3), id: \.self) { m in verdict(m, fine: false) }
                ForEach(r.hints.prefix(3), id: \.self) { h in verdict(Say.point(h), fine: false) }
                if let n = r.note { Text(T("Antwort: %@", n)).font(.pt(15, .medium)).foregroundStyle(Palette.soft).lineLimit(2) }
                Spacer(minLength: 0)
            }
            .padding(20).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading).background(Palette.surface)
        }
        .frame(height: stack.prefix(3).contains { $0.hints.count + ($0.note == nil ? 0 : 1) > 1 } ? 420 : 320).clipShape(RoundedRectangle(cornerRadius: 32, style: .continuous))
        .overlay { RoundedRectangle(cornerRadius: 32, style: .continuous).strokeBorder(Palette.edge, lineWidth: 0.8) }
    }

    /// Verschwindet sofort und geht nach vier Sekunden raus, dazwischen reicht „Rückgängig". Beim Verlassen der Seite sofort.
    private func approve(_ r: Row) {
        Haptics.firm()
        withAnimation(.schifta) { rows.removeAll { $0.id == r.id }; waiting.append(r) }
        sending?.cancel()
        sending = Task {
            try? await Task.sleep(nanoseconds: 4_000_000_000)
            if !Task.isCancelled { flush() }
        }
    }
    private func undo() {
        sending?.cancel(); Haptics.tap()
        withAnimation(.schifta) { rows = waiting.reversed() + rows; waiting = [] }
    }
    private func flush() {
        sending?.cancel()
        let ids = waiting.map(\.id)
        guard !ids.isEmpty else { return }
        waiting = []
        Task {
            do {
                for start in stride(from: 0, to: ids.count, by: 200) {
                    let _: Ok = try await state.api.request("PATCH", "api/admin/times", body: ["decision": "freigegeben", "ids": Array(ids[start..<min(start + 200, ids.count)])])
                }
            } catch { state.notice = state.handle(error); await load() }
        }
    }

    private func personSection(_ p: Person) -> some View {
        let look = p.rows.filter { !$0.hints.isEmpty }
        let fine = p.rows.filter { !$0.flagged }
        let own = p.rows.contains { $0.own == true }
        let sum = p.rows.reduce(0) { $0 + $1.netMinutes }
        return VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 12) {
                Avatar(name: p.name, size: 46, email: p.id)
                VStack(alignment: .leading, spacing: 2) {
                    Text(Who.shown(p.name, p.id)).font(Typo.section).foregroundStyle(Palette.ink).lineLimit(1)
                    Text((p.rows.count == 1 ? T("1 Schicht offen") : T("%d Schichten offen", p.rows.count)) + ", " + Money.hours(sum)).font(Typo.small).foregroundStyle(Palette.soft)
                }
                Spacer(minLength: 0)
            }
            if own {
                Text(T("Deine eigenen Zeiten gibt die Inhaberin oder eine andere Leitung frei.")).font(Typo.body).foregroundStyle(Palette.soft)
            } else {
                ForEach(look) { r in card(r) }
                if !fine.isEmpty {
                    let title = look.isEmpty ? T("Alle %d freigeben", fine.count) : T("%d passende freigeben", fine.count)
                    if p.id == mainPerson {
                        BigButton(title: title, busy: busy) { asking = askAll(fine, name: p.name, email: p.id) }
                    } else {
                        QuietButton(title: title, isLoading: busy) { asking = askAll(fine, name: p.name, email: p.id) }
                    }
                    Button { withAnimation(.schifta) { open = open == p.id ? nil : p.id } } label: {
                        Text(open == p.id ? T("Weniger zeigen") : T("%d passende zeigen", fine.count)).font(Typo.strong).foregroundStyle(Palette.soft).frame(maxWidth: .infinity, minHeight: 44)
                    }.buttonStyle(PressStyle())
                    if open == p.id { ForEach(fine) { r in card(r) } }
                }
            }
        }
    }

    private func card(_ r: Row) -> some View {
        Card {
            VStack(alignment: .leading, spacing: 12) {
                VStack(alignment: .leading, spacing: 3) {
                    HStack(alignment: .firstTextBaseline, spacing: 12) {
                        Text(r.label ?? T("Ohne Objekt")).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1)
                        Spacer(minLength: 0)
                        Text(Money.hours(r.netMinutes)).font(Typo.strong).foregroundStyle(Palette.ink).fixedSize()
                    }
                    Text(when(r)).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.85)
                }
                ForEach(r.hints, id: \.self) { h in verdict(Say.point(h), fine: false) }
                ForEach(r.more, id: \.self) { m in verdict(m, fine: false) }
                if let n = r.note { Text(T("Antwort: %@", n)).font(Typo.body).foregroundStyle(Palette.soft) }
                // Nebeneinander nur, wenn beide Wörter ganz hineinpassen, sonst untereinander: nie „Trotzdem freig…“.
                ViewThatFits(in: .horizontal) {
                    HStack(spacing: 8) { choices(r, wide: false) }
                    VStack(spacing: 8) { choices(r, wide: true) }
                }
                .disabled(busy)
            }
        }
    }

    @ViewBuilder
    private func choices(_ r: Row, wide: Bool) -> some View {
        pill(r.hints.isEmpty ? T("Freigeben") : T("Trotzdem freigeben"), wide: wide, main: r.id == mainRow) { if r.hints.isEmpty { decide([r.id]) } else { asking = askAnyway(r) } }
        pill(T("Zurückschicken"), wide: wide) { back = r }
    }

    private func when(_ r: Row) -> String {
        let pause = r.breakMinutes ?? 0
        return Say.weekday(r.startAt) + ", " + Fmt.time(iso: r.startAt) + "–" + Fmt.time(iso: r.endAt) + (pause > 0 ? ", " + T("%d min Pause", pause) : "")
    }

    /// `main`: die eine gefärbte Taste der Karte (Freigeben), die andere bleibt grau.
    private func pill(_ t: String, wide: Bool, main: Bool = false, _ go: @escaping () -> Void) -> some View {
        Button(action: go) {
            Text(t).font(.pt(15, .heavy)).foregroundStyle(main ? Palette.startGlyph : Palette.ink).lineLimit(1).fixedSize()
                .padding(.horizontal, 16).frame(maxWidth: wide ? .infinity : nil, minHeight: 44).background(main ? Palette.calm : Palette.fill, in: Capsule())
        }.buttonStyle(PressStyle())
    }

    private func decide(_ ids: [String]) {
        guard !busy else { return }
        busy = true
        Task {
            defer { busy = false }
            do {
                // Die Route nimmt höchstens 200 auf einmal.
                for start in stride(from: 0, to: ids.count, by: 200) {
                    let _: Ok = try await state.api.request("PATCH", "api/admin/times", body: ["decision": "freigegeben", "ids": Array(ids[start..<min(start + 200, ids.count)])])
                }
                Haptics.notify(.success)
                await load()
            } catch { state.notice = state.handle(error) }
        }
    }

    private func load() async {
        do {
            let r: Listing = try await state.api.get("api/admin/times")
            withAnimation(.schifta) { rows = (r.times?.items ?? []).filter { t in t.approval == nil && !waiting.contains { $0.id == t.id } } }
            failed = false
        } catch { failed = true; if !rows.isEmpty { state.notice = state.handle(error) } }
        loaded = true
    }
}

/// Zurückschicken braucht einen Satz, sonst weiß niemand, was zu tun ist.
private struct SendBackSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let row: ApprovalsView.Row
    let done: () -> Void
    @State private var why = ""
    @State private var busy = false
    @State private var error: String?
    private struct Ok: Decodable {}

    var body: some View {
        FormSheet(title: T("Zurückschicken"), button: T("Senden"), ready: why.trimmingCharacters(in: .whitespaces).count >= 3, busy: busy, error: error, go: send) {
            Text(row.userName + ", " + Say.weekday(row.startAt)).font(Typo.body).foregroundStyle(Palette.soft)
            TextField(T("Was soll geändert werden?"), text: $why, axis: .vertical).lineLimit(2...8).fieldStyle()
        }
    }

    private func send() {
        guard !busy else { return }
        busy = true; error = nil
        let body: [String: Any] = ["decision": "zurueck", "ids": [row.id], "comment": why.trimmingCharacters(in: .whitespaces)]
        Task {
            defer { busy = false }
            do { let _: Ok = try await state.api.request("PATCH", "api/admin/times", body: body); Haptics.notify(.success); dismiss(); done() }
            catch { self.error = state.handle(error); Haptics.notify(.error) }
        }
    }
}
