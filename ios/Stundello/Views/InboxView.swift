import SwiftUI

/// Mehrere Nachrichten aus demselben Gespräch an einem Tag sind EINE Zeile: die neueste steht da, die Anzahl ersetzt den blauen Punkt
/// (Stefan, 26.12.2026, 21:43: „bei mehr Nachrichten Anzahl der Nachrichten im Chat statt blauen Punkt anzeigen").
struct InboxPack: Identifiable {
    var all: [AppNotification]
    var id: String { all[0].id }
    var first: AppNotification { all[0] }
    var fresh: Int { all.filter(\.isUnread).count }

    @MainActor static func from(_ items: [AppNotification], day: @MainActor (AppNotification) -> String) -> [InboxPack] {
        var out: [InboxPack] = [], at: [String: Int] = [:]
        for n in items {
            guard n.kind == "chat.message" else { out.append(InboxPack(all: [n])); continue }
            let key = [n.title ?? "", n.ref?.email ?? "", day(n)].joined(separator: "|")
            if let i = at[key] { out[i].all.append(n) } else { at[key] = out.count; out.append(InboxPack(all: [n])) }
        }
        return out
    }
}

/// Ungelesenes als Zahl; für genau eines genügt der Punkt.
struct FreshMark: View {
    let count: Int
    var body: some View {
        if count > 1 {
            Text(verbatim: count > 99 ? "99+" : "\(count)").font(.fixed(14, .bold)).foregroundStyle(Palette.startGlyph)
                .padding(.horizontal, 6).frame(minWidth: 22, minHeight: 22).background(Palette.calm, in: Capsule())
                .contentTransition(.numericText()).accessibilityLabel(T("%d ungelesen", count))
        } else if count == 1 { StatusDot(color: Palette.calm, size: 9).accessibilityLabel(T("Ungelesen")) }
    }
}

/// Eingang: Hinweise an mich. Lesen: `GET /api/notifications?box=inbox`,
/// ändern: `PATCH /api/notifications` (`read`, `archive`, `delete`, `readAll`, `deleteAll` …).
/// Wird in einen bestehenden Navigations-Stapel gesetzt.
///
/// Stand 02.01.2027 (Stefan): Ein Tipp öffnet die ganze Nachricht in einem eigenen Blatt (`NoteSheet`). Löschen geht mit einem Tipp
/// (im Blatt und im Menü), durch Wischen nach links und für alle auf einmal. Gelöschtes liegt unter „Gelöscht" und lässt sich
/// zurückholen. Nach dem Löschen bleibt man, wo man ist.
struct InboxView: View {
    @EnvironmentObject private var state: AppState
    @State private var items: [AppNotification] = []
    @State private var loaded = false
    /// Laden ging schief und es gibt nichts Gemerktes: dann nie „Alles gelesen" behaupten.
    @State private var failed = false
    /// Welche Ablage: Eingang, Archiv oder Gelöscht. Archiviertes und Gelöschtes ist dort wieder da und lässt sich zurückholen.
    private enum Box: String { case inbox, archive, trash }
    @State private var box: Box = .inbox
    private var shelf: Bool { box != .inbox }
    @State private var asking = false
    /// „Alle löschen" fragt vorher.
    @State private var askingDelete = false
    @State private var replying: AppNotification?
    /// Die angetippte Nachricht im eigenen Blatt. `fresh`: sie war beim Öffnen noch ungelesen, ihre Marke bleibt im Blatt stehen.
    private struct Reading: Identifiable { let pack: InboxPack; let fresh: Bool; var id: String { pack.id } }
    @State private var reading: Reading?
    /// In einem eigenen Fenster geöffnet: dann steht oben links der Weg zurück (Stefan, 26.12.2026, 17:13).
    var closes = false
    @Environment(\.dismiss) private var dismiss

    private var unreadCount: Int { items.filter { $0.isUnread }.count }

    var body: some View {
        List {
            if loaded && items.isEmpty {
                Group {
                    if failed { LoadFailed { loaded = false; Task { await load() } }.midScreen() }
                    else if box == .trash { EmptyState(title: T("Nichts gelöscht")) }
                    else if shelf { EmptyState(title: T("Archiv ist leer")) }
                    else { EmptyState(title: T("Alles gelesen"), text: T("Neue Hinweise zu Schichten, Aufgaben und Nachrichten stehen hier.")) }
                }
                    .listRowSeparator(.hidden)
                    .listRowBackground(Color.clear)
            }
            if !items.isEmpty, !shelf {
                // Zahl und Wort in einer Zeile, das Zeichen groß im Verlauf der Seite (Stefan, 26.12.2026, 12:50 und 13:14).
                GlowHead(icon: "chat", tone: unreadCount == 0 ? PageTone.slate : PageTone.messages, iconSize: 118) {
                    VStack(alignment: .leading, spacing: 2) {
                        if unreadCount == 0 { Text(T("Alles gelesen")).font(.pt(26, .heavy)).tracking(-0.7) }
                        else {
                            Text("\(Text(verbatim: "\(unreadCount)").font(.fixed(40, .heavy)).tracking(-1))\(Text(verbatim: " " + (unreadCount == 1 ? T("neue Nachricht") : T("neue Nachrichten"))).font(.fixed(20, .semibold)))")
                                .lineLimit(1).minimumScaleFactor(0.8).contentTransition(.numericText(value: Double(unreadCount)))
                        }
                        // Was drängt, steht farbig da (Stefan, 31.12.2026, 10:49): rot ganz wichtig, gelb dringend.
                        if weight.isEmpty { Text(unreadCount == 0 ? T("Du bist auf dem neuesten Stand.") : T("Ein Tipp führt direkt dorthin.")).font(.pt(15, .medium)).opacity(0.86) }
                        else { HStack(spacing: 6) { ForEach(weight, id: \.text) { StateTag(text: $0.text, tone: $0.tone) } }.padding(.top, 5) }
                    }
                    .padding(.trailing, 60)
                }
                    .listRowSeparator(.hidden).listRowBackground(Color.clear)
                    .listRowInsets(EdgeInsets(top: 4, leading: Metrics.pagePadding, bottom: 10, trailing: Metrics.pagePadding))
            }
            let packs = InboxPack.from(items, day: dayName)
            ForEach(Array(packs.enumerated()), id: \.element.id) { i, pack in
                let day = dayName(pack.first)
                VStack(alignment: .leading, spacing: 12) {
                    if i == 0 || dayName(packs[i - 1].first) != day { SectionTitle(text: day).padding(.top, i == 0 ? 0 : 16) }
                    row(pack)
                }
                    .listRowSeparator(.hidden)
                    .listRowBackground(Color.clear)
                    .listRowInsets(EdgeInsets(top: 6, leading: Metrics.pagePadding, bottom: 6, trailing: Metrics.pagePadding))
                    .swipeActions(edge: .leading, allowsFullSwipe: true) {
                        if box == .trash { Button { change("restore", pack.all) } label: { Label(T("Zurückholen"), systemImage: "arrow.uturn.backward") }.tint(Palette.calm) }
                        else if shelf { Button { change("unarchive", pack.all) } label: { Label(T("Zurück in den Eingang"), systemImage: "tray.and.arrow.down.fill") }.tint(Palette.calm) }
                        else if pack.first.replyTo != nil { Button { replying = pack.first } label: { Label(T("Antworten"), systemImage: "arrowshape.turn.up.left.fill") }.tint(Palette.calm) }
                        else {
                            Button {
                                if pack.fresh > 0 { change("read", pack.all) }
                                go(pack.first)
                            } label: { Label(T("Ansehen"), systemImage: "arrow.right") }
                            .tint(Palette.calm)
                        }
                    }
                    // Nach links wegwischen löscht (Stefan, 02.01.2027). Archivieren liegt als zweite Taste daneben.
                    .swipeActions(edge: .trailing, allowsFullSwipe: true) {
                        if box != .trash {
                            Button { change("delete", pack.all) } label: { Label(T("Löschen"), systemImage: "trash.fill") }
                                .tint(Palette.stop)
                        }
                        if box == .inbox {
                            Button { change("archive", pack.all) } label: { Label(T("Archivieren"), systemImage: "archivebox.fill") }
                                .tint(Palette.soft)
                        }
                    }
            }
        }
        .listStyle(.plain)
        .scrollContentBackground(.hidden)
        .pageBackground()
        .pageTitle(box == .trash ? T("Gelöscht") : shelf ? T("Archiv") : T("Nachrichten"))
        .toolbar {
            if closes {
                HeadItem(.topBarLeading, shift: -10) {
                    Button { Haptics.tap(); dismiss() } label: { HeadIcon("chevron.left") }.accessibilityLabel(T("Zurück"))
                }
            }
            HeadItem(.topBarTrailing) {
                boxMenu
            }
        }
        .alert(T("Alles als gelesen markieren?"), isPresented: $asking) {
            Button(T("Abbrechen"), role: .cancel) {}
            Button(T("Alles gelesen")) { withAnimation(.schifta) { readAll() } }
        } message: { Text(unreadCount == 1 ? T("1 Nachricht ist noch ungelesen.") : T("%d Nachrichten sind noch ungelesen.", unreadCount)) }
        .confirmationDialog(T("Alle Nachrichten löschen?"), isPresented: $askingDelete, titleVisibility: .visible) {
            Button(T("Alle löschen"), role: .destructive) { deleteAll() }
            Button(T("Abbrechen"), role: .cancel) {}
        } message: { Text(T("Sie liegen danach unter „Gelöscht“ und lassen sich zurückholen.")) }
        .refreshable { await load() }
        .task { await load() }
        // Die ganze Nachricht in einem eigenen Blatt (Stefan, 02.01.2027). Von dort geht es weiter, zurück oder in den Papierkorb.
        .sheet(item: $reading) { r in
            NoteSheet(pack: r.pack, fresh: r.fresh, trashed: box == .trash,
                      go: { after { go(r.pack.first) } },
                      reply: { after { replying = r.pack.first } },
                      delete: { reading = nil; change(box == .trash ? "restore" : "delete", r.pack.all) })
                .environmentObject(state).fittedSheet()
        }
        .sheet(item: $replying) { n in
            NoteReplySheet(note: n, to: n.replyTo ?? "") {
                for i in items.indices where items[i].id == n.id { items[i].repliedAt = "jetzt"; if items[i].readAt == nil { items[i].readAt = "gelesen"; state.inboxUnread = max(0, state.inboxUnread - 1) } }
            }
            .environmentObject(state).presentationDetents([.medium, .large]).schiftaSheet()
        }
    }

    /// Ein Menü statt einer einzelnen Taste: so steht auch der Weg zum Archivierten da.
    private var boxMenu: some View {
        Menu {
            if shelf {
                Button { flip(.inbox) } label: { Label(T("Zurück zu den Nachrichten"), systemImage: "tray") }
                if box == .trash, !items.isEmpty { Button { restoreAll() } label: { Label(T("Alles zurückholen"), systemImage: "arrow.uturn.backward") } }
                if box == .archive, !items.isEmpty { Button(role: .destructive) { askingDelete = true } label: { Label(T("Alle löschen"), systemImage: "trash") } }
            } else {
                if unreadCount > 0 { Button { asking = true } label: { Label(T("Alle gelesen"), systemImage: "envelope.open") } }
                if items.contains(where: { !$0.isUnread }) { Button { archiveRead() } label: { Label(T("Gelesene archivieren"), systemImage: "archivebox") } }
                if !items.isEmpty { Button(role: .destructive) { askingDelete = true } label: { Label(T("Alle löschen"), systemImage: "trash") } }
                Button { flip(.archive) } label: { Label(T("Archiv"), systemImage: "tray.full") }
                Button { flip(.trash) } label: { Label(T("Gelöscht"), systemImage: "trash") }
            }
        } label: { HeadIcon("ellipsis") }
        .menuOrder(.fixed).accessibilityLabel(T("Mehr"))
    }

    /// „1 ganz wichtig" in Rot, „2 dringend" in Gelb, solange davon etwas ungelesen ist.
    private var weight: [NoteMark] {
        let marks = items.filter(\.isUnread).compactMap { NoteMark.of($0) }
        let red = marks.filter { $0.tone == .red }.count, yellow = marks.filter { $0.tone == .yellow }.count
        return [red > 0 ? NoteMark(text: T("%d ganz wichtig", red), tone: .red) : nil, yellow > 0 ? NoteMark(text: T("%d dringend", yellow), tone: .yellow) : nil].compactMap { $0 }
    }

    /// „Heute", „Gestern", „Früher" über der ersten Nachricht des jeweiligen Tages.
    private func dayName(_ n: AppNotification) -> String {
        guard let d = ISODate.parse(n.createdAt ?? "") else { return T("Früher") }
        return Calendar.current.isDateInToday(d) ? T("Heute") : Calendar.current.isDateInYesterday(d) ? T("Gestern") : T("Früher")
    }

    /// Dieselben Zeichen wie im Web (InboxView.tsx).
    static func icon(_ kind: String?) -> String {
        let k = kind ?? ""
        if k.hasPrefix("chat") { return "chat" }
        if k == "invite" { return "team" }
        if ["assignment", "cover.assigned", "shift.request", "shift.decision"].contains(k) || k.hasPrefix("swap") || k.hasPrefix("plan") { return "kalender" }
        if k.hasPrefix("shift") || k.hasPrefix("time") || k.hasPrefix("correction") { return "uhr" }
        if k.hasPrefix("absence") { return "sanduhr" }
        if k.hasPrefix("material") || k == "handover.note" { return "objekte" }
        if k == "task.new" || k == "task.done" || k == "task.review" { return "aufgaben" }
        if k == "form.submitted" || k == "report" { return "dokumente" }
        if k == "inspection" { return "kontrolle" }
        if k.hasPrefix("geo") || k.hasPrefix("location") { return "rundgang" }
        if k == "wage.paid" { return "geld" }
        if k == "staff.data" || k == "insurance.due" { return "kontrolle" }
        if k == "contract.deadline" || k == "wage.change" || k == "agreement" { return "dokumente" }
        if k == "device.due" { return "geraet" }
        if k == "game.reward" { return "pokal" }
        return "glocke"
    }

    /// Farbe je Art, damit man auf einen Blick sieht, worum es geht.
    static func tone(_ icon: String) -> Color {
        switch icon {
        case "chat", "kalender": return PageTone.messages
        case "uhr", "sanduhr", "rundgang": return PageTone.keys
        case "aufgaben", "pokal": return PageTone.points
        case "geld": return PageTone.money
        case "vertrag", "dokumente", "kontrolle": return PageTone.contracts
        case "objekte", "team": return PageTone.live
        case "geraet": return PageTone.ideas
        default: return PageTone.slate
        }
    }

    @ViewBuilder
    private func row(_ pack: InboxPack) -> some View {
        let item = pack.first, fresh = pack.fresh
        let icon = Self.icon(item.kind), invite = item.isInvite
        let card = HStack(alignment: .top, spacing: 14) {
            GlowIcon(name: icon, tone: Self.tone(icon), size: 44).saturation(fresh > 0 ? 1 : 0.35).opacity(fresh > 0 ? 1 : 0.8)
            VStack(alignment: .leading, spacing: 3) {
                HStack(spacing: 6) {
                    // Eine Einladung sieht man sofort: grüne Marke und grüner Grund (Stefan, 01.01.2027, 14:00).
                    if invite { StateTag(text: joined(item) ? T("Angenommen") : T("Einladung"), tone: .green) }
                    if let mark = NoteMark.of(item) { StateTag(text: mark.text, tone: mark.tone) }
                    Text(short(item)).font(.pt(14, .medium)).foregroundStyle(Palette.faint)
                    Spacer(minLength: 0)
                    FreshMark(count: fresh)
                }
                .frame(minHeight: 22)
                // Der Titel bekommt die ganze Breite, Tag und Punkt stehen leise darüber: so bricht er nicht mehr mitten im Namen um.
                Text(item.kind == "chat.message" ? ChatTitle(item, state).line : item.shownTitle).font(Typo.strong).foregroundStyle(Palette.ink).multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                if let body = item.shownBody, !body.isEmpty {
                    Text(body).font(.pt(15, .medium)).foregroundStyle(Palette.soft).multilineTextAlignment(.leading).lineLimit(8).fixedSize(horizontal: false, vertical: true)
                }
                // Antworten geht direkt von hier, an die Person, um die es geht (Stefan, 26.12.2026, 22:52).
                if item.replyTo != nil, !invite || !joined(item) {
                    Button { Haptics.tap(); replying = item } label: {
                        Text(item.repliedAt == nil ? T("Antworten") : T("Beantwortet")).font(.pt(15, .semibold)).foregroundStyle(item.repliedAt == nil ? Palette.ink : Palette.soft)
                            .padding(.horizontal, 14).frame(height: 34).background(Palette.fill, in: Capsule()).contentShape(Capsule())
                    }
                    .buttonStyle(PressStyle()).padding(.top, 9)
                }
            }
        }
        .padding(16).frame(maxWidth: .infinity, alignment: .leading)
        .background { if invite { RoundedRectangle(cornerRadius: 26, style: .continuous).fill(TagTone.green.fill.opacity(0.75)) } }
        .cardGround(26)
        .contentShape(.contextMenuPreview, RoundedRectangle(cornerRadius: 26, style: .continuous))
        .contextMenu { menu(pack) }

        // Antippen heißt gelesen und öffnet die ganze Nachricht in ihrem Blatt; von dort geht es dorthin, wo es weitergeht (NoteRouting.swift).
        Button {
            Haptics.tap()
            reading = Reading(pack: pack, fresh: fresh > 0)
            if fresh > 0 { change("read", pack.all) }
        } label: {
            card
        }
        .buttonStyle(PressStyle())
    }

    /// Einladung in die Firma, in der ich schon bin: sie ist angenommen.
    private func joined(_ n: AppNotification) -> Bool { !state.firmName.isEmpty && (n.title ?? "").contains(state.firmName) }

    /// Langes Drücken: das Menü des Systems mit allem, was mit der Nachricht geht. Im Archiv nur Kopieren und Zurückholen.
    @ViewBuilder
    private func menu(_ pack: InboxPack) -> some View {
        let item = pack.first
        if item.replyTo != nil { Button { replying = item } label: { Label(T("Antworten"), systemImage: "arrowshape.turn.up.left") } }
        Button {
            UIPasteboard.general.string = [item.title ?? "", item.body ?? ""].filter { !$0.isEmpty }.joined(separator: "\n")
            Haptics.notify(.success)
        } label: { Label(T("Kopieren"), systemImage: "doc.on.doc") }
        if box == .trash {
            Button { change("restore", pack.all) } label: { Label(T("Zurückholen"), systemImage: "arrow.uturn.backward") }
        } else if shelf {
            Button { change("unarchive", pack.all) } label: { Label(T("Zurück in den Eingang"), systemImage: "tray.and.arrow.down") }
            Button(role: .destructive) { change("delete", pack.all) } label: { Label(T("Löschen"), systemImage: "trash") }
        } else {
            if pack.fresh > 0 { Button { change("read", pack.all) } label: { Label(T("Als gelesen markieren"), systemImage: "checkmark") } }
            else { Button { change("unread", [item]) } label: { Label(T("Als ungelesen markieren"), systemImage: "envelope.badge") } }
            Button { change(item.level == nil ? "important" : "normal", pack.all) } label: {
                Label(item.level == nil ? T("Als wichtig markieren") : T("Markierung entfernen"), systemImage: item.level == nil ? "exclamationmark" : "minus")
            }
            Button { change("archive", pack.all) } label: { Label(T("Archivieren"), systemImage: "archivebox") }
            Button(role: .destructive) { change("delete", pack.all) } label: { Label(T("Löschen"), systemImage: "trash") }
        }
    }

    /// Erst geht das Blatt der Nachricht zu, dann passiert das Nächste: zwei Fenster zugleich zeigt das System nicht.
    private func after(_ next: @escaping () -> Void) {
        reading = nil
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { next() }
    }

    /// Heute und gestern steht der Tag schon darüber: dann genügt die Uhrzeit.
    private func short(_ item: AppNotification) -> String {
        guard let d = ISODate.parse(item.createdAt ?? "") else { return "" }
        return Calendar.current.isDateInToday(d) || Calendar.current.isDateInYesterday(d) ? Fmt.time(d) : Fmt.dayShort(d)
    }

    /// Zum Ziel der Nachricht. Im eigenen Fenster geht erst dieses zu: solange es offen ist, kann das System kein zweites zeigen,
    /// der Tipp blieb dort bisher ohne Wirkung.
    private func go(_ item: AppNotification) {
        guard closes else { state.open(item); return }
        dismiss()
        let state = state
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { state.open(item) }
    }

    /// Zwischen Eingang, Archiv und Gelöscht wechseln.
    private func flip(_ to: Box) {
        Haptics.tap()
        withAnimation(.schifta) { box = to; items = []; loaded = false }
        Task { await load() }
    }

    private func load() async {
        let asked = box
        if asked == .inbox, !loaded, let cached = state.api.cached(NotificationsResponse.self, key: "inbox") {
            items = cached.notifications?.items ?? []
        }
        do {
            let res: NotificationsResponse = try await state.api.get("api/notifications", query: ["box": asked.rawValue, "limit": "200"], cacheKey: asked == .inbox ? "inbox" : nil)
            // Inzwischen auf die andere Ablage gewechselt: deren Antwort gilt.
            guard asked == box else { return }
            let fresh = res.notifications?.items ?? []
            if fresh != items { items = fresh }
            state.inboxUnread = res.unread ?? 0
            failed = false
        } catch {
            if error is CancellationError { return }
            state.handle(error)
            failed = items.isEmpty
        }
        loaded = true
    }

    private func archiveRead() {
        Haptics.tap()
        withAnimation(.schifta) { items.removeAll { !$0.isUnread } }
        Task {
            do {
                let res: NotificationsResponse = try await state.api.request("PATCH", "api/notifications", body: ["action": "archiveRead"])
                state.inboxUnread = res.unread ?? state.inboxUnread
            } catch { state.notice = state.handle(error); await load() }
        }
    }

    private func change(_ action: String, _ list: [AppNotification]) {
        let ids = Set(list.map(\.id))
        // Sofort zeigen, dann den Server fragen; bei Fehler frisch laden.
        if ["archive", "unarchive", "delete", "restore"].contains(action) {
            if action == "delete" { Haptics.tap() }
            withAnimation(.schifta) { items.removeAll { ids.contains($0.id) } }
        } else if action == "important" || action == "normal" {
            withAnimation(.schifta) { for i in items.indices where ids.contains(items[i].id) { items[i].level = action == "important" ? "wichtig" : nil } }
        } else if action == "unread" {
            withAnimation(.schifta) { for i in items.indices where ids.contains(items[i].id) { items[i].readAt = nil } }
        } else {
            for i in items.indices where ids.contains(items[i].id) && items[i].readAt == nil { items[i].readAt = "gelesen" }
        }
        Task {
            do {
                let res: NotificationsResponse = try await state.api.request("PATCH", "api/notifications", body: ["action": action, "ids": Array(ids)])
                state.inboxUnread = res.unread ?? state.inboxUnread
            } catch {
                state.notice = state.handle(error)
                await load()
            }
        }
    }

    private func readAll() {
        for index in items.indices where items[index].readAt == nil {
            items[index].readAt = "gelesen"
        }
        Task {
            do {
                let res: NotificationsResponse = try await state.api.request("PATCH", "api/notifications", body: ["action": "readAll"])
                state.inboxUnread = res.unread ?? 0
            } catch {
                state.notice = state.handle(error)
                await load()
            }
        }
    }

    /// Alles aus dieser Ablage in den Papierkorb. Man bleibt auf der Seite, sie ist danach leer.
    private func deleteAll() {
        Haptics.notify(.success)
        let from = box
        withAnimation(.schifta) { items = [] }
        Task {
            do {
                let res: NotificationsResponse = try await state.api.request("PATCH", "api/notifications", body: ["action": "deleteAll", "box": from.rawValue])
                state.inboxUnread = res.unread ?? 0
            } catch {
                state.notice = state.handle(error)
                await load()
            }
        }
    }

    /// Alles Gelöschte zurück an seinen Ort.
    private func restoreAll() {
        Haptics.tap()
        withAnimation(.schifta) { items = [] }
        Task {
            do {
                let res: NotificationsResponse = try await state.api.request("PATCH", "api/notifications", body: ["action": "restoreAll"])
                state.inboxUnread = res.unread ?? state.inboxUnread
            } catch {
                state.notice = state.handle(error)
                await load()
            }
        }
    }
}
