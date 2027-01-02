import SwiftUI

// MARK: - Zeiten freigeben (Leitung): `GET/PATCH /api/admin/times`

/// Gegenstück zu TimeApprovals.tsx (Stefan, 16.12.2026). Was passt, geht mit einer Taste.
/// Was die Prüfung bemerkt hat, steht mit Grund da und wird einzeln entschieden. Ein Tipp auf die Karte zeigt alles zur Schicht
/// (`ShiftProofSheet`: Ort, Zeit, Pause, Aufgaben, Meldungen, Nachfragen). Darunter die Nachträge (`GET/PATCH /api/admin/corrections`).
struct ApprovalsView: View {
    struct Row: Decodable, Identifiable, Hashable {
        struct Approval: Decodable, Hashable { var status: String?; var at: String?; var byName: String?; var comment: String? }
        var id: String; var userEmail: String; var userName: String
        var startAt: String; var endAt: String?; var label: String?
        var netMinutes: Int; var breakMinutes: Int?
        var approval: Approval?; var check: ProtectionData.Check?; var note: String?; var own: Bool?
        /// Zurückgeschickt und von der Person korrigiert: der Stand davor.
        var before: Before?
        struct Before: Decodable, Hashable { var netMinutes: Int }
        /// Auffällig nach der Prüfung des Servers: gehört nicht zu „alle passenden".
        var flagged: Bool { check?.flagged == true || !says.isEmpty }
        /// Was auffällt, in fertigen Sätzen. Ältere Server kennen nur die Hinweise ohne Satz.
        var says: [String] {
            let list = check?.findings ?? []
            return list.isEmpty ? (check?.points ?? []).filter { $0.level == "hinweis" }.map { Say.point($0) } : list
        }
        /// Kurzes Urteil, wenn nichts auffällt: „Alles passt" oder „Nichts Auffälliges" (etwa ohne Standort).
        var fine: String { check?.title ?? T("Passt zum Plan") }
    }
    /// Nachtrag einer vergessenen Zeit: die Schicht entsteht erst mit der Freigabe.
    struct Late: Decodable, Identifiable, Hashable {
        struct Look: Decodable, Hashable { var reasons: [String]? }
        var id: String; var userEmail: String; var userName: String
        var date: String; var startTime: String; var endTime: String
        var breakMinutes: Double?; var label: String?; var reason: String?; var status: String?
        var check: Look?
        var minutes: Int {
            let a = startTime.split(separator: ":").compactMap { Int($0) }, b = endTime.split(separator: ":").compactMap { Int($0) }
            guard a.count > 1, b.count > 1 else { return 0 }
            let d = (b[0] * 60 + b[1]) - (a[0] * 60 + a[1])
            return max(0, (d < 0 ? d + 1440 : d) - Int(breakMinutes ?? 0))
        }
    }
    private struct LateList: Decodable { var corrections: LossyList<Late>? }
    private struct Listing: Decodable { var times: LossyList<Row>? }
    private struct Ok: Decodable { var decided: Int? }
    private struct Person: Identifiable { var id: String; var name: String; var rows: [Row] }

    @EnvironmentObject private var state: AppState
    @State private var rows: [Row] = []
    /// Schon entschieden: bleibt sichtbar, freigegeben in Grün, zurückgegeben in Rot (Stefan, 02.01.2027: „auch wenn erledigt").
    @State private var decided: [Row] = []
    @State private var allDone = false
    @State private var late: [Late] = []
    @State private var refuse: Late?
    /// Alles zu einer Schicht (Stefan, 30.12.2026, 03:29: „dort auch sehen und nachfragen können").
    @State private var look: Row?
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
    private var stack: [Row] { rows.filter { $0.own != true && $0.flagged } + rows.filter { $0.own != true && !$0.flagged } }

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
    private var mainPerson: String? { people.first { p in !p.rows.contains { $0.own == true } && p.rows.contains { !$0.flagged } }?.id }

    /// Steht oben keine blaue Taste („Alle … freigeben"), ist nur die der ersten Karte blau (nie zwei blaue Tasten).
    private var mainCard: String? {
        guard mainPerson == nil else { return nil }
        return people.first { p in !p.rows.contains { $0.own == true } }?.rows.first { $0.flagged }?.id
    }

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
                   warning: r.says.isEmpty ? nil : r.says.joined(separator: "\n"), button: T("Freigeben")) { decide([r.id]) }
    }

    /// Vor dem Freigeben eines Nachtrags: erst damit entsteht die Schicht.
    private func askLate(_ c: Late) -> ApproveAsk {
        ApproveAsk(title: T("Nachtrag freigeben?"), name: c.userName, email: c.userEmail, line: lateWhen(c),
                   rows: [(T("Arbeitszeit"), Money.hours(c.minutes))],
                   effects: [T("Die Zeit steht dann im Stundenzettel."), T("Sie zählt für den Lohn."), T("%@ bekommt eine Nachricht.", c.userName.components(separatedBy: " ").first ?? "")],
                   button: T("Freigeben")) { decide(c) }
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 30) {
                if !loaded { SkeletonCards(count: 3, height: 110) }
                else if failed && rows.isEmpty {
                    EmptyState(title: T("Gerade nicht erreichbar"), text: T("Zieh nach unten, um es noch einmal zu versuchen."))
                } else if rows.isEmpty && late.isEmpty {
                    // Gibt es schon Entschiedenes, steht es gleich darunter: dann reicht oben eine ruhige grüne Zeile statt der leeren Seite.
                    if decided.isEmpty { EmptyState(title: T("Alles freigegeben"), text: T("Neue Zeiten stehen hier, sobald jemand eine Schicht beendet.")) }
                    else { clear }
                } else { purpose }
                if asList || stack.isEmpty { ForEach(people) { p in personSection(p) } } else { deck }
                if !late.isEmpty { lateSection }
                if loaded, !decided.isEmpty { doneSection }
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
        .sheet(item: $back) { r in
            SendBackSheet(title: T("Zurückschicken"), line: r.userName + ", " + Say.weekday(r.startAt), hint: T("Was soll geändert werden?"),
                          path: "api/admin/times", body: ["decision": "zurueck", "ids": [r.id]], field: "comment") { Task { await load() } }
                .presentationDetents([.height(340), .large]).presentationDragIndicator(.visible)
        }
        .sheet(item: $refuse) { c in
            SendBackSheet(title: T("Nachtrag ablehnen"), line: c.userName + ", " + lateWhen(c), hint: T("Warum passt er nicht?"),
                          path: "api/admin/corrections", body: ["decision": "abgelehnt", "id": c.id], field: "note") { Task { await load() } }
                .presentationDetents([.height(340), .large]).presentationDragIndicator(.visible)
        }
        .sheet(item: $look, onDismiss: { Task { await load() } }) { r in ShiftProofSheet(id: r.id, email: r.userEmail).schiftaSheet() }
        .approveSheet($asking)
    }

    /// Wozu die Freigabe da ist, in einer Zeile mit der Zahl dessen, was wartet (Stefan, 02.01.2027: „Sinn ausbauen").
    private var purpose: some View {
        let n = rows.filter { $0.own != true }.count + late.count
        return HStack(alignment: .top, spacing: 12) {
            Image(systemName: "clock").font(.mark(15, .bold)).foregroundStyle(TagTone.yellow.ink).frame(width: 22).padding(.top, 2)
            VStack(alignment: .leading, spacing: 2) {
                Text(n == 1 ? T("1 Zeit wartet auf dich") : T("%d Zeiten warten auf dich", n)).font(.pt(15, .semibold)).foregroundStyle(TagTone.yellow.ink).contentTransition(.numericText())
                Text(T("Für den Lohn zählen nur freigegebene Zeiten.")).font(.pt(14, .medium)).foregroundStyle(TagTone.yellow.ink).opacity(0.82).fixedSize(horizontal: false, vertical: true)
            }
            Spacer(minLength: 0)
        }
        .padding(.horizontal, 14).padding(.vertical, 12).background(TagTone.yellow.wash, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
        .accessibilityElement(children: .combine)
    }

    /// Nichts wartet mehr: grün, mit demselben Satz.
    private var clear: some View {
        HStack(alignment: .top, spacing: 12) {
            Image(systemName: "checkmark").font(.mark(15, .bold)).foregroundStyle(TagTone.green.ink).frame(width: 22).padding(.top, 2)
            VStack(alignment: .leading, spacing: 2) {
                Text(T("Alles freigegeben")).font(.pt(15, .semibold)).foregroundStyle(TagTone.green.ink)
                Text(T("Neue Zeiten stehen hier, sobald jemand eine Schicht beendet.")).font(.pt(14, .medium)).foregroundStyle(TagTone.green.ink).opacity(0.82).fixedSize(horizontal: false, vertical: true)
            }
            Spacer(minLength: 0)
        }
        .padding(.horizontal, 14).padding(.vertical, 12).background(TagTone.green.wash, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
        .accessibilityElement(children: .combine)
    }

    /// Was schon entschieden ist, bleibt sichtbar: die letzten Zeiten mit Stand, wer entschieden hat und wann. Ein Tipp zeigt die Schicht.
    private var doneSection: some View {
        let list = allDone ? decided : Array(decided.prefix(5))
        return VStack(alignment: .leading, spacing: Metrics.headingGap) {
            Text(T("Erledigt")).sectionHead()
            VStack(spacing: 0) {
                ForEach(list) { r in
                    Button { Haptics.tap(); look = r } label: { doneRow(r) }.buttonStyle(PressStyle()).accessibilityHint(T("Zeigt alles zu dieser Schicht"))
                }
            }
            .padding(.vertical, 6).cardGround(26).environment(\.onCard, true)
            if decided.count > 5 {
                Button { withAnimation(.schifta) { allDone.toggle() } } label: {
                    Text(allDone ? T("Weniger zeigen") : T("Alle %d zeigen", decided.count)).font(Typo.strong).foregroundStyle(Palette.soft).frame(maxWidth: .infinity, minHeight: 44).contentShape(Rectangle())
                }
                .buttonStyle(PressStyle())
            }
        }
    }
    private func doneRow(_ r: Row) -> some View {
        let ok = r.approval?.status == "freigegeben", tone: TagTone = ok ? .green : .red
        let when = ISODate.parse(r.approval?.at).map { Fmt.dayMonth($0) } ?? ""
        let sub = [(r.label ?? "").isEmpty ? T("Ohne Objekt") : r.label ?? "", Say.weekday(r.startAt), Money.hours(r.netMinutes)].joined(separator: ", ")
        return HStack(spacing: 12) {
            Avatar(name: r.userName, size: 40, email: r.userEmail, opens: false, live: false)
            VStack(alignment: .leading, spacing: 1) {
                Text(state.shownName(r.userName, r.userEmail)).font(.pt(15, .semibold)).foregroundStyle(Palette.ink).lineLimit(1)
                Text(sub).font(.pt(14, .medium)).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.8)
                if !ok, let c = r.approval?.comment, !c.isEmpty { Text("„" + c + "“").font(.pt(14, .medium)).foregroundStyle(tone.ink).lineLimit(2).multilineTextAlignment(.leading) }
            }
            Spacer(minLength: 6)
            VStack(alignment: .trailing, spacing: 3) {
                Text(ok ? T("Freigegeben") : T("Zurückgegeben")).font(.pt(14, .semibold)).foregroundStyle(tone.ink).lineLimit(1).fixedSize()
                    .padding(.horizontal, 10).frame(height: 26).background(tone.fill, in: Capsule())
                if !when.isEmpty { Text(when).font(.pt(14, .medium)).foregroundStyle(Palette.soft).lineLimit(1).fixedSize() }
            }
        }
        .padding(.horizontal, 14).padding(.vertical, 9).contentShape(Rectangle())
        .accessibilityElement(children: .combine)
    }

    /// Karten zum Wischen (Anregung: beui.dev, MIT): nach rechts freigeben, nach links zurückschicken. Dieselben zwei Wege stehen als Tasten darunter.
    private var deck: some View {
        let fine = stack.filter { !$0.flagged }
        return VStack(spacing: 18) {
            // Die Wisch-Hinweise stehen nur, bis einmal gewischt wurde (Stefan, 30.12.2026, 20:04).
            if !swiped { explain.transition(.opacity) }
            // Jeder Wisch nach rechts fragt mit dem Fenster des Systems nach (Stefan, 30.12.2026, 20:05: „als Safety").
            SwipeDeck(items: stack, right: T("Freigeben"), left: T("Zurück"), asksRight: true) { r in Haptics.tap(); sure = r } onLeft: { r in withAnimation(.schifta) { swiped = true }; back = r } card: { r in
                face(r).contentShape(RoundedRectangle(cornerRadius: 32, style: .continuous)).onTapGesture { Haptics.tap(); look = r }
                    .accessibilityElement(children: .combine).accessibilityAddTraits(.isButton).accessibilityAction { look = r }
            }
                .alert(T("Schicht freigeben?"), isPresented: Binding(get: { sure != nil }, set: { if !$0 { sure = nil } }), presenting: sure) { r in
                    Button(T("Freigeben")) { withAnimation(.schifta) { swiped = true }; approve(r) }
                    Button(T("Abbrechen"), role: .cancel) {}
                } message: { r in
                    Text(sureText(r))
                }
            HStack(spacing: 10) {
                Button { if let r = stack.first { back = r } } label: {
                    Text(T("Zurückschicken")).font(Typo.strong).foregroundStyle(Palette.ink).frame(maxWidth: .infinity, minHeight: 48).background(Palette.fill, in: Capsule())
                }
                // Was auffällt, geht nie mit einem Tipp durch: erst das Blatt mit dem, was die Prüfung bemerkt hat.
                Button { if let r = stack.first { if r.flagged { asking = askAnyway(r) } else { approve(r) } } } label: {
                    Text(T("Freigeben")).font(Typo.strong).foregroundStyle(Palette.keyGlyph).frame(maxWidth: .infinity, minHeight: 48).background(Palette.action, in: Capsule())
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

    /// Fällt etwas auf, steht es auch in der Nachfrage des Systems.
    private func sureText(_ r: Row) -> String {
        var lines: [String] = [r.userName + ", " + Money.hours(r.netMinutes)]
        lines.append(contentsOf: r.says.prefix(2))
        return lines.joined(separator: "\n")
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

    /// Die Karte einer Schicht (neu 31.12.2026, Aufträge B4, L3 und I5): oben wer und wo, groß die Zeit, darunter der Tag als Linie. Vier
    /// kleine Felder sagen auf einen Blick, ob Ort, Zeit, Pause und Aufgaben passen; was auffällt, steht als Satz dabei.
    private func face(_ r: Row) -> some View {
        let name = (r.label ?? "").trimmingCharacters(in: .whitespaces), tone = name.isEmpty ? Palette.noSite : SiteIconStore.shared.color(for: name)
        let says = r.says, extra = says.count - 2
        return VStack(alignment: .leading, spacing: 14) {
            HStack(spacing: 12) {
                Avatar(name: r.userName, size: 46, email: r.userEmail, live: false)
                VStack(alignment: .leading, spacing: 1) {
                    Text(Who.shown(r.userName, r.userEmail)).font(.pt(17, .semibold)).foregroundStyle(Palette.ink).lineLimit(1)
                    Text(name.isEmpty ? T("Ohne Objekt") : name).font(.pt(15, .medium)).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.85)
                }
                Spacer(minLength: 0)
                if !name.isEmpty { SitePhotoBadge(name: name, size: 46) }
            }
            HStack(alignment: .firstTextBaseline, spacing: 10) {
                Text(Money.hours(r.netMinutes)).font(.pt(44, .heavy)).tracking(-1.6).foregroundStyle(Palette.ink)
                if let b = r.before, b.netMinutes != r.netMinutes {
                    Text(Money.hours(b.netMinutes)).font(.pt(20, .semibold)).strikethrough().foregroundStyle(Palette.faint).accessibilityLabel(T("Vorher %@", Money.hours(b.netMinutes)))
                }
                Spacer(minLength: 0)
            }
            .lineLimit(1).minimumScaleFactor(0.8)
            VStack(alignment: .leading, spacing: 7) {
                HStack(spacing: 9) {
                    Text(Fmt.time(iso: r.startAt)).fixedSize()
                    DayTrack(from: r.startAt, to: r.endAt, tint: tone)
                    Text(Fmt.time(iso: r.endAt)).fixedSize()
                }
                .font(.pt(15, .semibold)).foregroundStyle(Palette.ink)
                Text(dayLine(r)).font(.pt(15, .medium)).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.85)
            }
            CheckMarks(check: r.check)
            if says.isEmpty { verdict(r.fine, fine: !r.flagged) }
            ForEach(Array(says.prefix(2).enumerated()), id: \.offset) { i, m in verdict(i == 1 && extra > 0 ? m + " (+\(extra))" : m, fine: false) }
            if let n = r.note { Text("„" + n + "“").font(.pt(15, .medium)).foregroundStyle(Palette.soft).lineLimit(2) }
            Spacer(minLength: 0)
        }
        .padding(20).frame(maxWidth: .infinity, alignment: .topLeading)
        .frame(height: deckHeight, alignment: .top).background(Palette.surface).clipShape(RoundedRectangle(cornerRadius: 32, style: .continuous))
        .overlay { RoundedRectangle(cornerRadius: 32, style: .continuous).strokeBorder(Palette.edge, lineWidth: 0.8) }
    }

    /// Alle drei sichtbaren Karten sind gleich hoch, nach der, die am meisten zu sagen hat.
    private var deckHeight: CGFloat {
        let most = stack.prefix(3).map { r -> CGFloat in
            let sentences: CGFloat = r.says.prefix(2).reduce(0) { $0 + ($1.count > 34 ? 74 : 54) }
            return max(54, sentences) + (r.note == nil ? 0 : 50)
        }.max() ?? 54
        return 310 + most
    }

    private func dayLine(_ r: Row) -> String {
        let pause = r.breakMinutes ?? 0
        return Say.weekday(r.startAt) + (pause > 0 ? ", " + T("%d min Pause", pause) : "")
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
        let look = p.rows.filter { $0.flagged }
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
                Button { Haptics.tap(); look = r } label: {
                    VStack(alignment: .leading, spacing: 3) {
                        HStack(alignment: .firstTextBaseline, spacing: 12) {
                            Text((r.label ?? "").isEmpty ? T("Ohne Objekt") : r.label ?? "").font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1)
                            Spacer(minLength: 0)
                            Text(Money.hours(r.netMinutes)).font(Typo.strong).foregroundStyle(Palette.ink).fixedSize()
                        }
                        Text(when(r)).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.85)
                    }
                    .contentShape(Rectangle())
                }
                .buttonStyle(PressStyle()).accessibilityHint(T("Zeigt alles zu dieser Schicht"))
                ForEach(r.says, id: \.self) { m in verdict(m, fine: false) }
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
        pill(r.flagged ? T("Trotzdem freigeben") : T("Freigeben"), wide: wide, main: r.id == mainCard) { if r.flagged { asking = askAnyway(r) } else { decide([r.id]) } }
        pill(T("Zurückschicken"), wide: wide) { back = r }
    }

    // MARK: Nachträge

    private func lateWhen(_ c: Late) -> String {
        (Fmt.date(fromDayKey: c.date).map { Fmt.dayShort($0) } ?? c.date) + ", " + c.startTime + "–" + c.endTime
    }

    /// Vergessene Zeiten, die jemand nachträgt. Vorher ließ sich das auf dem iPhone nirgends entscheiden.
    private var lateSection: some View {
        VStack(alignment: .leading, spacing: Metrics.headingGap) {
            Text(late.count == 1 ? T("1 Nachtrag") : T("%d Nachträge", late.count)).sectionHead()
            ForEach(late) { c in
                Card {
                    VStack(alignment: .leading, spacing: 12) {
                        HStack(spacing: 12) {
                            Avatar(name: c.userName, size: 44, email: c.userEmail)
                            VStack(alignment: .leading, spacing: 1) {
                                HStack(alignment: .firstTextBaseline, spacing: 8) {
                                    Text(Who.shown(c.userName, c.userEmail)).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1)
                                    Spacer(minLength: 0)
                                    Text(Money.hours(c.minutes)).font(Typo.strong).foregroundStyle(Palette.ink).fixedSize()
                                }
                                Text([lateWhen(c), c.label ?? ""].filter { !$0.isEmpty }.joined(separator: ", ")).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.8)
                            }
                        }
                        if let why = c.reason, !why.isEmpty { Text("„" + why + "“").font(.pt(15, .medium)).foregroundStyle(Palette.ink).fixedSize(horizontal: false, vertical: true) }
                        ForEach((c.check?.reasons ?? []).prefix(3), id: \.self) { m in verdict(m, fine: false) }
                        HStack(spacing: 8) {
                            pill(T("Freigeben"), wide: true, main: stack.isEmpty && c.id == late.first?.id) { asking = askLate(c) }
                            pill(T("Ablehnen"), wide: true) { refuse = c }
                        }
                        .disabled(busy)
                    }
                }
            }
        }
    }

    private func decide(_ c: Late) {
        guard !busy else { return }
        busy = true
        Task {
            defer { busy = false }
            do {
                _ = try await state.api.raw("PATCH", "api/admin/corrections", body: ["id": c.id, "decision": "freigegeben"])
                Haptics.notify(.success)
                await load()
            } catch { state.notice = state.handle(error); await load() }
        }
    }

    private func when(_ r: Row) -> String {
        let pause = r.breakMinutes ?? 0
        return Say.weekday(r.startAt) + ", " + Fmt.time(iso: r.startAt) + "–" + Fmt.time(iso: r.endAt) + (pause > 0 ? ", " + T("%d min Pause", pause) : "")
    }

    /// `main`: die eine gefärbte Taste der Karte (Freigeben), die andere bleibt grau.
    private func pill(_ t: String, wide: Bool, main: Bool = false, _ go: @escaping () -> Void) -> some View {
        Button(action: go) {
            Text(t).font(.pt(15, .heavy)).foregroundStyle(main ? Palette.keyGlyph : Palette.ink).lineLimit(1).fixedSize()
                .padding(.horizontal, 16).frame(maxWidth: wide ? .infinity : nil, minHeight: 44).background(main ? Palette.action : Palette.fill, in: Capsule())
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
            let all = r.times?.items ?? []
            withAnimation(.schifta) {
                rows = all.filter { t in t.approval == nil && !waiting.contains { $0.id == t.id } }
                // Die zuletzt entschiedenen zuerst, höchstens 30.
                decided = Array(all.filter { $0.approval?.status != nil }.sorted { ($0.approval?.at ?? $0.startAt) > ($1.approval?.at ?? $1.startAt) }.prefix(30))
            }
            failed = false
        } catch is CancellationError { return }
        catch { failed = true; if !rows.isEmpty { state.notice = state.handle(error) } }
        // Die Nachträge hängen nicht an den Zeiten: fehlen sie, bleibt der letzte Stand.
        if let l: LateList = try? await state.api.get("api/admin/corrections") {
            withAnimation(.schifta) { late = (l.corrections?.items ?? []).filter { $0.status == "ausstehend" } }
        }
        loaded = true
    }
}

/// Zurückschicken und Ablehnen brauchen einen Satz, sonst weiß niemand, was zu tun ist.
private struct SendBackSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let title: String
    let line: String
    let hint: String
    let path: String
    let body0: [String: Any]
    let field: String
    let done: () -> Void
    @State private var why = ""
    @State private var busy = false
    @State private var error: String?
    private struct Ok: Decodable {}

    init(title: String, line: String, hint: String, path: String, body: [String: Any], field: String, done: @escaping () -> Void) {
        self.title = title; self.line = line; self.hint = hint; self.path = path; self.body0 = body; self.field = field; self.done = done
    }

    var body: some View {
        FormSheet(title: title, button: T("Senden"), ready: why.trimmingCharacters(in: .whitespaces).count >= 3, busy: busy, error: error, go: send) {
            Text(line).font(Typo.body).foregroundStyle(Palette.soft)
            TextField(hint, text: $why, axis: .vertical).lineLimit(2...8).fieldStyle()
        }
    }

    private func send() {
        guard !busy else { return }
        busy = true; error = nil
        var out = body0
        out[field] = why.trimmingCharacters(in: .whitespaces)
        let payload = out
        Task {
            defer { busy = false }
            do { let _: Ok = try await state.api.request("PATCH", path, body: payload); Haptics.notify(.success); dismiss(); done() }
            catch { self.error = state.handle(error); Haptics.notify(.error) }
        }
    }
}

/// Ort, Zeit, Pause und Aufgaben einer Schicht auf einen Blick: Haken, Auge oder Strich (nicht geprüft).
/// Liest die Regeln der Prüfung (`check.items`), bei älteren Servern die einfachen Hinweise.
struct CheckMarks: View {
    let check: ProtectionData.Check?

    private enum Mark { case ok, look, open }
    private static let place: Set<String> = ["start.ok", "start.far", "start.released", "start.unknown", "end.ok", "end.far", "end.unknown", "loc.fake", "away", "jump",
                                             "ort.start.ok", "ort.ende.ok", "ort.start.weit", "ort.ende.weit", "ort.ohne", "ort.kuenstlich", "zeit.sprung"]
    private static let pause: Set<String> = ["pause", "pause.none", "pause.missing", "zeit.pause"]
    private static let tasks: Set<String> = ["tasks.all", "tasks.open"]
    /// Meldungen stehen als Satz auf der Karte, sie sagen nichts über Ort oder Zeit.
    private static let reports: Set<String> = ["complaint", "damage", "special", "note", "material", "story", "offline", "lateEntry", "zeit.offline", "zeit.nachtrag"]
    private static let unknown: Set<String> = ["start.unknown", "end.unknown", "plan.none", "ort.ohne", "plan.ohne"]

    private var all: [(code: String, bad: Bool)] {
        if let items = check?.items, !items.isEmpty { return items.map { ($0.code, $0.level == "finding") } }
        return (check?.points ?? []).map { ($0.code, $0.level == "hinweis") }
    }
    private func mark(_ codes: [(code: String, bad: Bool)]) -> Mark {
        if codes.contains(where: { $0.bad }) { return .look }
        return codes.isEmpty || codes.contains(where: { Self.unknown.contains($0.code) }) ? .open : .ok
    }
    private var marks: [(String, Mark)] {
        let list = all
        let time = list.filter { !Self.place.contains($0.code) && !Self.pause.contains($0.code) && !Self.tasks.contains($0.code) && !Self.reports.contains($0.code) }
        let rest = list.filter { Self.pause.contains($0.code) }, todo = list.filter { Self.tasks.contains($0.code) }
        var out: [(String, Mark)] = [(T("Ort"), mark(list.filter { Self.place.contains($0.code) })), (T("Zeit"), mark(time)),
                                     (T("Pause"), rest.contains { $0.bad } ? .look : .ok)]
        if !todo.isEmpty { out.append((T("Aufgaben"), mark(todo))) }
        return out
    }

    var body: some View {
        if check != nil {
            HStack(spacing: 8) { ForEach(marks, id: \.0) { m in tile(m.0, m.1) } }
        }
    }

    private func tile(_ word: String, _ mark: Mark) -> some View {
        let tone: Color = mark == .ok ? Spark.blue : mark == .look ? Palette.danger : Palette.soft
        let symbol = mark == .ok ? "checkmark" : mark == .look ? "eye" : "minus"
        let ground: Color = mark == .open ? Palette.ink.opacity(0.05) : tone.opacity(0.10)
        return VStack(spacing: 4) {
            Image(systemName: symbol).font(.mark(14, .bold)).foregroundStyle(tone).frame(height: 16)
            Text(word).font(.pt(14, .medium)).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.75)
        }
        .padding(.horizontal, 4).frame(maxWidth: .infinity, minHeight: 54)
        .background(ground, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(word + ", " + (mark == .ok ? T("Passt") : mark == .look ? T("Bitte ansehen") : T("Nicht geprüft")))
    }
}
