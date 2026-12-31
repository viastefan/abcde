import SwiftUI

/// Ansagen der Leitung mit Lesebestätigung (Stefan, 22.12.2026; ausgebaut 26.12.2026, 11:00).
/// Leitung: schreibt an alle, an bestimmte Objekte oder Personen, sofort oder geplant, auf Wunsch als Frage mit Antworten, sieht je
/// Ansage, wer gelesen hat, und erinnert mit einem Tipp. Team: liest, antwortet und bestätigt.
/// Daten: `GET api/chat/ansagen`, alles Weitere `POST api/chat/ansagen` (siehe Route).
struct AnnouncementsView: View {
    @EnvironmentObject private var state: AppState

    @State private var data: AnnData?
    @State private var failed = false
    /// Ansage, die gerade bestätigt wird.
    @State private var busy: String?
    @State private var writing = false
    /// Einzelheiten für die Leitung.
    @State private var detail: AnnItem?

    private var lead: Bool { data?.lead == true }
    private var planned: [AnnItem] { (data?.list ?? []).filter { $0.publishAt != nil }.sorted { ($0.publishAt ?? "") < ($1.publishAt ?? "") } }
    private var live: [AnnItem] { (data?.list ?? []).filter { $0.publishAt == nil && $0.over != true } }
    /// Wichtiges und noch nicht Bestätigtes steht oben.
    private var top: [AnnItem] { live.filter { $0.isNew } + live.filter { !$0.isNew } }
    private var over: [AnnItem] { (data?.list ?? []).filter { $0.over == true } }

    /// Nur eine blaue Taste: die erste Ansage, die noch „Gelesen" braucht, sonst „Ansage schreiben".
    private var mainRead: String? { (top + over).first { $0.needsMe == true && $0.options == nil && $0.readAt == nil }?.id }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                if let data {
                    if lead { hero }
                    else if data.list.isEmpty { EmptyState(symbol: "megaphone", title: T("Noch keine Ansage von der Leitung"), text: nil) }
                    if !planned.isEmpty {
                        head(T("Geplant"))
                        ForEach(planned) { plannedCard($0) }
                    }
                    if !top.isEmpty, !planned.isEmpty || !over.isEmpty { head(T("Aktuell")) }
                    ForEach(top) { a in card(a).transition(.opacity.combined(with: .scale(scale: 0.97))) }
                    if !over.isEmpty {
                        head(T("Vorbei"))
                        ForEach(over) { card($0).opacity(0.7) }
                    }
                } else if failed {
                    LoadFailed { Task { await load() } }.padding(.top, 80)
                } else {
                    // Beim Laden nie eine leere Seite: dieselben ruhigen Platzhalter wie in der Chat-Liste.
                    SkeletonCards(count: 3, height: 120)
                }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 8).padding(.bottom, 40)
        }
        .pageBackground()
        .pageTitle(T("Ansagen"))
        .modifier(HidesBar())
        .refreshable { await load() }
        .onChange(of: state.livePulse) { _, _ in Task { await load() } }
        .task {
            if data == nil { data = state.api.cached(AnnData.self, key: "chat-ansagen") }
            await load()
        }
        .sheet(isPresented: $writing) {
            AnnounceSheet(sites: data?.sites ?? [], people: data?.people ?? []) { await load() }
                .environmentObject(state).presentationDetents(Metrics.tall).schiftaSheet()
        }
        .sheet(item: $detail) { a in
            AnnounceDetail(item: a) { await load() }.environmentObject(state).presentationDetents([.medium, .large]).schiftaSheet()
        }
    }

    private func head(_ t: String) -> some View { Text(t).sectionHead().padding(.top, 12) }

    /// Oben für die Leitung: der eine Weg zu einer neuen Ansage, im Blau der App.
    private var hero: some View {
        Button { Haptics.tap(); writing = true } label: {
            HStack(spacing: 10) {
                VStack(alignment: .leading, spacing: 4) {
                    Text(T("Alle auf einmal erreichen")).font(.pt(22, .heavy)).tracking(-0.4).fixedSize(horizontal: false, vertical: true)
                    Text(T("Du siehst, wer gelesen hat und was geantwortet wurde.")).font(.pt(15, .medium)).opacity(0.86).fixedSize(horizontal: false, vertical: true)
                    Text(T("Ansage schreiben")).font(.pt(15, .semibold)).padding(.horizontal, 16).foregroundStyle(mainRead == nil ? Palette.pickedInk : Palette.ink).frame(height: 40).background(mainRead == nil ? Palette.picked : Palette.fill, in: Capsule()).padding(.top, 10)
                }
                .foregroundStyle(Palette.ink).multilineTextAlignment(.leading).layoutPriority(1)
                Spacer(minLength: 0)
                Image("figur-chat").resizable().scaledToFit().frame(width: 112)
            }
            .padding(20).frame(maxWidth: .infinity, alignment: .leading)
            .background { SunkGround(tone: PageTone.ideas, radius: Metrics.cardRadius) }
            .contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
    }

    private func plannedCard(_ a: AnnItem) -> some View {
        Button { Haptics.tap(); detail = a } label: {
            HStack(spacing: 14) {
                Image(systemName: "clock").font(.mark(18, .semibold)).foregroundStyle(Palette.link).frame(width: 44, height: 44).background(Palette.calm.opacity(0.14), in: Circle())
                VStack(alignment: .leading, spacing: 2) {
                    Text(a.heading).font(.pt(17, .semibold)).foregroundStyle(Palette.ink).lineLimit(2).multilineTextAlignment(.leading)
                    Text(Fmt.stamp(iso: a.publishAt)).font(.pt(14, .medium)).foregroundStyle(Palette.soft)
                }
                Spacer(minLength: 8)
                RowArrow()
            }
            .padding(14).cardGround(24).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
    }

    private func card(_ a: AnnItem) -> some View {
        VStack(alignment: .leading, spacing: 14) {
            VStack(alignment: .leading, spacing: 6) {
                HStack(spacing: 8) {
                    // Dasselbe gelbe Schild wie in den Nachrichten; Blau bleibt der einen Taste.
                    if a.important == true { StateTag(text: T("Wichtig"), tone: .yellow) }
                    Text([a.mine == true ? T("Ich") : (a.fromName ?? ""), Fmt.stamp(iso: a.createdAt)].filter { !$0.isEmpty }.joined(separator: " · ")).font(.pt(14, .medium)).foregroundStyle(Palette.soft).lineLimit(1)
                    Spacer(minLength: 0)
                    if a.isNew { StatusDot(color: Palette.calm, size: 10).accessibilityLabel(T("Noch offen")) }
                }
                if let t = a.title, !t.isEmpty { Text(t).font(Typo.section).tracking(-0.3).foregroundStyle(Palette.ink).fixedSize(horizontal: false, vertical: true) }
                Text(a.body ?? "").font(.pt(17, .medium)).foregroundStyle(Palette.ink).lineSpacing(2).fixedSize(horizontal: false, vertical: true).textMenu(a.fullText)
                if let u = a.until, a.over != true, let d = Fmt.date(fromDayKey: u) { Text(T("Gültig bis %@", Fmt.dayShort(d))).font(.pt(14, .medium)).foregroundStyle(Palette.soft) }
            }
            if let o = a.options, !o.isEmpty { AnnounceVotes(item: a, options: o, busy: busy == a.id, canVote: a.needsMe == true, lead: lead) { confirm(a, $0) } }
            if a.needsMe == true, a.options == nil || a.readAt != nil {
                if let at = a.readAt {
                    // Der Haken steht frei, nie in einem Kreis.
                    HStack(spacing: 7) {
                        Image(systemName: "checkmark").font(.mark(13, .heavy)).foregroundStyle(Palette.link)
                        Text(T("Bestätigt: %@", Fmt.stamp(iso: at))).font(.pt(14, .medium)).foregroundStyle(Palette.soft)
                    }
                    .accessibilityElement(children: .combine)
                } else {
                    Button { confirm(a, nil) } label: {
                        HStack(spacing: 8) {
                            if busy == a.id { ProgressView().tint(a.id == mainRead ? Palette.keyGlyph : Palette.ink) } else { Image(systemName: "checkmark").font(.mark(14, .heavy)) }
                            Text(T("Gelesen")).font(.pt(17, .semibold))
                        }
                        .foregroundStyle(a.id == mainRead ? Palette.keyGlyph : Palette.ink).frame(maxWidth: .infinity, minHeight: 48).background(a.id == mainRead ? Palette.key : AnyShapeStyle(Palette.fill), in: Capsule())
                    }
                    .buttonStyle(PressStyle()).disabled(busy != nil)
                }
            }
            if lead, let total = a.total { readers(a, total: total) }
        }
        .padding(18).frame(maxWidth: .infinity, alignment: .leading)
        .cardGround(28)
    }

    /// Nur Leitung: Ring mit Anteil, wer gelesen hat, und die Gesichter derer, die noch fehlen. Ein Tipp zeigt alles.
    private func readers(_ a: AnnItem, total: Int) -> some View {
        let n = a.read?.count ?? 0
        return Button { Haptics.tap(); detail = a } label: {
            HStack(spacing: 12) {
                AnnounceRing(part: total > 0 ? Double(n) / Double(total) : 0).frame(width: 34, height: 34)
                VStack(alignment: .leading, spacing: 0) {
                    Text(total == 0 ? T("Noch niemand im Team") : n >= total ? T("Alle haben gelesen") : T("%d von %d haben gelesen", n, total)).font(.pt(15, .semibold)).foregroundStyle(Palette.ink)
                    if let to = a.audience, !to.isEmpty { Text(T("An %@", to.joined(separator: ", "))).font(.pt(14, .medium)).foregroundStyle(Palette.soft).lineLimit(2).multilineTextAlignment(.leading) }
                }
                Spacer(minLength: 6)
                HStack(spacing: -8) {
                    ForEach((a.open ?? []).prefix(3), id: \.self) { p in Avatar(name: p.name ?? "", size: 26, email: p.email) }
                }
                .accessibilityHidden(true)
                RowArrow()
            }
            .padding(.leading, 10).padding(.trailing, 14).frame(minHeight: 54)
            .background(Palette.fill, in: RoundedRectangle(cornerRadius: 20, style: .continuous)).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
    }

    private func load() async {
        do {
            let fresh: AnnData = try await state.api.get("api/chat/ansagen", cacheKey: "chat-ansagen")
            withAnimation(.schifta) { data = fresh }
            failed = false
        } catch {
            // Kein Zutritt (Auftraggeber sehen keine Team-Ansagen): das ist kein Fehler, hier gibt es nur nichts.
            if (error as? APIError)?.httpStatus == 403 {
                data = AnnData(lead: false, items: nil)
                failed = false
                return
            }
            // Mit einem gemerkten Stand bleibt die Liste stehen und sagt nur, dass es gerade nicht ging.
            if data == nil { failed = true; state.handle(error) } else { state.notice = state.handle(error) }
        }
    }

    private func confirm(_ a: AnnItem, _ choice: Int?) {
        guard busy == nil else { return }
        busy = a.id; Haptics.firm()
        Task {
            do {
                var body: [String: Any] = ["id": a.id]
                if let choice { body["choice"] = choice }
                _ = try await state.api.raw("POST", "api/chat/ansagen", body: body)
                Haptics.notify(.success)
                await load()
            } catch { state.notice = state.handle(error) }
            busy = nil
        }
    }
}

struct AnnounceRing: View {
    let part: Double
    var body: some View {
        ZStack {
            // Alle haben gelesen: der Haken steht frei, nie in einem Kreis.
            if part >= 1 { Image(systemName: "checkmark").font(.mark(18, .heavy)).foregroundStyle(Palette.calm).transition(.opacity) }
            else {
                Circle().stroke(Palette.ink.opacity(0.1), lineWidth: 4)
                Circle().trim(from: 0, to: min(1, max(0, part))).stroke(Palette.calm, style: StrokeStyle(lineWidth: 4, lineCap: .round)).rotationEffect(.degrees(-90))
            }
        }
        .padding(2).animation(.spring(response: 0.7, dampingFraction: 0.85), value: part).accessibilityHidden(true)
    }
}

/// Antworten auf eine Frage: antippen, danach füllt sich der Balken. Die Leitung sieht die Zahlen immer.
struct AnnounceVotes: View {
    let item: AnnItem
    let options: [String]
    let busy: Bool
    let canVote: Bool
    let lead: Bool
    let pick: (Int) -> Void

    var body: some View {
        let votes = (item.read ?? []).compactMap(\.choice)
        VStack(spacing: 6) {
            ForEach(Array(options.enumerated()), id: \.offset) { i, o in
                let mine = item.myChoice == i, n = votes.filter { $0 == i }.count
                Button { pick(i) } label: {
                    HStack(spacing: 10) {
                        if canVote { Image(systemName: mine ? "largecircle.fill.circle" : "circle").font(.mark(20, .semibold)).foregroundStyle(mine ? Palette.calm : Palette.faint) }
                        Text(o).font(.pt(17, .semibold)).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.85)
                        Spacer(minLength: 8)
                        if lead { Text("\(n)").font(.pt(15, .semibold)).foregroundStyle(Palette.soft).contentTransition(.numericText()) }
                    }
                    .padding(.horizontal, 16).frame(minHeight: 48)
                    .background(alignment: .leading) {
                        GeometryReader { g in
                            ZStack(alignment: .leading) {
                                Palette.fill
                                Palette.calm.opacity(0.2).frame(width: lead && !votes.isEmpty ? g.size.width * CGFloat(n) / CGFloat(votes.count) : mine ? g.size.width : 0)
                            }
                        }
                        .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
                    }
                    .contentShape(Rectangle())
                }
                .buttonStyle(PressStyle()).disabled(!canVote || busy)
                .accessibilityAddTraits(mine ? .isSelected : [])
            }
        }
        .animation(.spring(response: 0.6, dampingFraction: 0.86), value: votes)
    }
}

// MARK: - Einzelheiten (Leitung)

struct AnnounceDetail: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let item: AnnItem
    let changed: () async -> Void
    @State private var busy = false
    @State private var asking = false
    @State private var note: String?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 20) {
                VStack(alignment: .leading, spacing: 4) {
                    if let t = item.title, !t.isEmpty { Text(t).font(.pt(26, .heavy)).tracking(-0.6).foregroundStyle(Palette.ink).fixedSize(horizontal: false, vertical: true) }
                    else { Text(T("Ansage")).font(.pt(26, .heavy)).tracking(-0.6).foregroundStyle(Palette.ink) }
                    Text(item.publishAt.map { T("Geht raus: %@", Fmt.stamp(iso: $0)) } ?? Fmt.stamp(iso: item.createdAt)).font(.pt(15, .medium)).foregroundStyle(Palette.soft)
                }
                // Der ganze Text, auch bei gesendeten: vorher stand hier nur der abgeschnittene Anfang.
                Text(item.body ?? "").font(.pt(17, .medium)).foregroundStyle(Palette.ink).lineSpacing(2).fixedSize(horizontal: false, vertical: true).textMenu(item.fullText)
                if item.publishAt != nil {
                    key(T("Jetzt senden"), main: true) { act("jetzt") }
                } else {
                    if item.remind == true { key(T("Offene erinnern"), main: true) { act("erinnern") } }
                    else if let r = item.remindedAt { Text(T("Erinnert: %@", Fmt.stamp(iso: r))).font(.pt(14, .medium)).foregroundStyle(Palette.soft) }
                    if let note { Text(note).font(.pt(15, .semibold)).foregroundStyle(Palette.link).fixedSize(horizontal: false, vertical: true) }
                    people(T("Noch offen"), item.open ?? [])
                    people(T("Gelesen"), item.read ?? [])
                }
                Button(role: .destructive) { asking = true } label: { Text(T("Ansage zurückziehen")).font(.pt(17, .semibold)).foregroundStyle(Palette.danger).frame(maxWidth: .infinity, minHeight: 46).contentShape(Rectangle()) }
                    .buttonStyle(PressStyle()).disabled(busy)
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 20).padding(.bottom, 32)
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .pageBackground()
        .confirmationDialog(T("Ansage zurückziehen?"), isPresented: $asking, titleVisibility: .visible) {
            Button(T("Zurückziehen"), role: .destructive) { act("zurueckziehen") }
            Button(T("Abbrechen"), role: .cancel) {}
        } message: { Text(T("Sie verschwindet bei allen, auch die Bestätigungen.")) }
    }

    @ViewBuilder private func people(_ title: String, _ list: [AnnReader]) -> some View {
        if !list.isEmpty {
            VStack(alignment: .leading, spacing: 10) {
                HStack(spacing: 6) { Text(title).foregroundStyle(Palette.ink); CountPill(list.count) }.font(.pt(20, .heavy))
                VStack(spacing: 0) {
                    ForEach(list, id: \.self) { p in
                        HStack(spacing: 12) {
                            Avatar(name: p.name ?? "", size: 38, email: p.email)
                            VStack(alignment: .leading, spacing: 0) {
                                Text(p.name ?? "").font(.pt(17, .semibold)).foregroundStyle(Palette.ink).lineLimit(1)
                                if let at = p.at { Text(Fmt.stamp(iso: at)).font(.pt(14, .medium)).foregroundStyle(Palette.soft) }
                            }
                            Spacer(minLength: 8)
                            if let c = p.choice, let o = item.options, o.indices.contains(c) { Text(o[c]).font(.pt(14, .semibold)).foregroundStyle(Palette.link).lineLimit(1).padding(.horizontal, 11).frame(height: 28).background(Palette.calm.opacity(0.15), in: Capsule()) }
                        }
                        .padding(.horizontal, 14).padding(.vertical, 8)
                    }
                }
                .padding(.vertical, 6).cardGround(24)
            }
        }
    }

    private func key(_ t: String, main: Bool, _ go: @escaping () -> Void) -> some View {
        Button(action: go) {
            Group { if busy { ProgressView().tint(Palette.keyGlyph) } else { Text(t).font(.pt(17, .semibold)) } }
                .foregroundStyle(Palette.keyGlyph).frame(maxWidth: .infinity, minHeight: 48).background(Palette.key, in: Capsule())
        }
        .buttonStyle(PressStyle()).disabled(busy)
    }

    private func act(_ a: String) {
        guard !busy else { return }
        busy = true; Haptics.firm()
        Task {
            defer { busy = false }
            struct R: Decodable { var reminded: Int? }
            do {
                let r: R = try await state.api.request("POST", "api/chat/ansagen", body: ["action": a, "id": item.id])
                Haptics.notify(.success)
                await changed()
                if a == "erinnern" { withAnimation(.schifta) { note = r.reminded == 1 ? T("1 Person erinnert.") : T("%d Personen erinnert.", r.reminded ?? 0) } } else { dismiss() }
            } catch { withAnimation(.schifta) { note = state.handle(error) }; Haptics.notify(.error) }
        }
    }
}

// MARK: - Schreiben

struct AnnounceSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let sites: [AnnData.Site]
    let people: [AnnData.Mate]
    let sent: () async -> Void

    private enum To: Int { case all, sites, people }
    @State private var title = ""
    @State private var text = ""
    @State private var to: To = .all
    @State private var pickedSites: Set<String> = []
    @State private var pickedPeople: Set<String> = []
    @State private var important = false
    @State private var options: [String] = []
    @State private var later = false
    @State private var when = Calendar.current.date(bySettingHour: 7, minute: 0, second: 0, of: Calendar.current.date(byAdding: .day, value: 1, to: Date()) ?? Date()) ?? Date()
    @State private var limited = false
    @State private var until = Calendar.current.date(byAdding: .day, value: 7, to: Date()) ?? Date()
    @State private var open = ""
    @State private var busy = false
    @State private var error: String?

    private func trim(_ s: String) -> String { s.trimmingCharacters(in: .whitespacesAndNewlines) }
    private var answers: [String] { options.map(trim).filter { !$0.isEmpty } }
    private var ready: Bool { !trim(text).isEmpty && (to != .sites || !pickedSites.isEmpty) && (to != .people || !pickedPeople.isEmpty) && (options.isEmpty || answers.count >= 2) }
    @State private var telling = false
    @FocusState private var writing: Bool
    var body: some View {
        // Neu (Stefan, 26.12.2026, 13:31: „ausbauen, schöner machen und mit Nello möglich machen"): oben sagt man es Nello, darunter schreibt
        // man die Karte so, wie das Team sie sieht, samt Antworten. Empfänger stehen offen da statt hinter einer Zeile.
        FormSheet(title: T("Neue Ansage"), button: later ? T("Planen") : T("Senden"), ready: ready, busy: busy, error: error, quiet: telling, go: send) {
            NelloTell(title: T("Sag es Nello"), sub: T("Sie schreibt die Ansage für dich."), hint: T("Sag allen in der Praxis, dass morgen später geöffnet wird"), live: $telling, run: draft)
            note
            VStack(alignment: .leading, spacing: 10) {
                Text(T("An")).sectionHead()
                audience
            }
            FormCard {
                FormRow(id: "ask", symbol: "checklist", title: T("Antworten"), value: answers.isEmpty ? T("Nur gelesen") : answers.joined(separator: " / "), open: $open) { asks }
                FormRow(id: "when", symbol: "clock.fill", title: T("Wann"), value: later ? Fmt.dayShort(when) + ", " + Fmt.time(when) : T("Sofort"), open: $open) { timing }
            }
        }
        // Der Server nimmt 80 und 2000 Zeichen und schnitt den Rest bisher still ab: hier endet das Feld, bevor etwas fehlt.
        .onChange(of: title) { _, t in if t.utf16.count > 80 { title = String(t.prefix(80)) } }
        .onChange(of: text) { _, t in if t.utf16.count > 2000 { text = String(t.prefix(2000)) } }
        .onAppear(perform: recall)
        .onDisappear { Unsent.keep("ansage", out || (trim(title).isEmpty && trim(text).isEmpty) ? nil : Kept(title: title, text: text, to: to, sites: pickedSites, people: pickedPeople, important: important, options: options)) }
    }

    /// Angefangenes überlebt ein weggewischtes Blatt.
    private struct Kept { var title: String; var text: String; var to: To; var sites: Set<String>; var people: Set<String>; var important: Bool; var options: [String] }
    @State private var out = false
    private func recall() {
        guard let k = Unsent.take("ansage", as: Kept.self) else { return }
        title = k.title; text = k.text; to = k.to; important = k.important; options = k.options
        pickedSites = k.sites.intersection(sites.map(\.name)); pickedPeople = k.people.intersection(people.map(\.email))
    }

    /// Die Ansage, wie sie beim Team ankommt: Absender, „Wichtig", Überschrift, Text und die Antworten zum Antippen.
    private var note: some View {
        VStack(alignment: .leading, spacing: 16) {
            HStack(spacing: 10) {
                Avatar(name: state.me?.name ?? "", size: 38, email: state.me?.email)
                Text(T("Ich")).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1)
                Spacer(minLength: 6)
                Button { Haptics.select(); withAnimation(.schifta) { important.toggle() } } label: {
                    Text(T("Wichtig")).font(.pt(15, .semibold)).foregroundStyle(important ? TagTone.yellow.ink : Palette.soft)
                        .padding(.horizontal, 14).frame(height: 36).background(important ? TagTone.yellow.fill : Palette.fill, in: Capsule())
                        .frame(height: 44).contentShape(Rectangle())
                }
                .buttonStyle(PressStyle()).accessibilityAddTraits(important ? .isSelected : []).accessibilityHint(T("Steht oben und erinnert nach einem Tag einmal von selbst."))
            }
            VStack(alignment: .leading, spacing: 6) {
                TextField("", text: $title, prompt: Text(T("Überschrift")).foregroundStyle(Palette.faint)).font(.pt(23, .heavy)).tracking(-0.4).foregroundStyle(Palette.ink)
                TextField("", text: $text, prompt: Text(T("Was müssen alle wissen?")).foregroundStyle(Palette.faint), axis: .vertical).lineLimit(3...12).font(.pt(17, .medium)).lineSpacing(2).foregroundStyle(Palette.ink).focused($writing)
            }
            if important { Text(T("Steht oben und erinnert nach einem Tag einmal von selbst.")).font(.pt(14, .medium)).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true).transition(.opacity) }
            if answers.isEmpty { answer(T("Gelesen"), check: true) }
            else { WrapRow(spacing: 8) { ForEach(Array(answers.enumerated()), id: \.offset) { _, a in answer(a, check: false) } } }
        }
        .padding(18).cardGround(28).contentShape(Rectangle()).onTapGesture { writing = true }
    }
    private func answer(_ t: String, check: Bool) -> some View {
        HStack(spacing: 7) {
            if check { Image(systemName: "checkmark").font(.mark(13, .heavy)) }
            Text(t).font(.pt(15, .semibold)).lineLimit(1)
        }
        .foregroundStyle(Palette.soft).padding(.horizontal, 16).frame(minHeight: 40).background(Palette.fill, in: Capsule()).accessibilityHidden(true)
    }

    private var audience: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 8) {
                tile(.all, T("Alle"), people.count == 1 ? T("1 Person") : T("%d Personen", people.count))
                if !sites.isEmpty { tile(.sites, T("Objekte"), pickedSites.isEmpty ? T("Auswählen") : T("%d gewählt", pickedSites.count)) }
                if !people.isEmpty { tile(.people, T("Personen"), pickedPeople.isEmpty ? T("Auswählen") : T("%d gewählt", pickedPeople.count)) }
            }
            if to == .sites {
                WrapRow(spacing: 8) { ForEach(sites) { s in PickChip(title: s.name, on: pickedSites.contains(s.name), go: { if pickedSites.remove(s.name) == nil { pickedSites.insert(s.name) } }) { SitePhotoBadge(name: s.name, size: 32).padding(.leading, -11) } } }
                    .transition(.opacity)
            }
            if to == .people {
                WrapRow(spacing: 8) { ForEach(people) { p in FaceChip(name: p.name, email: p.email, on: pickedPeople.contains(p.email)) { if pickedPeople.remove(p.email) == nil { pickedPeople.insert(p.email) } } } }
                    .transition(.opacity)
            }
        }
    }
    private func tile(_ me: To, _ title: String, _ sub: String) -> some View {
        let on = to == me
        return Button { Haptics.select(); withAnimation(.schifta) { to = me } } label: {
            VStack(alignment: .leading, spacing: 1) {
                Text(title).font(.pt(17, .semibold)).foregroundStyle(on ? Palette.pickedInk : Palette.ink)
                Text(sub).font(.pt(14, .medium)).foregroundStyle(Palette.soft).contentTransition(.numericText())
            }
            .lineLimit(1).minimumScaleFactor(0.85)
            .padding(.horizontal, 14).frame(maxWidth: .infinity, minHeight: 62, alignment: .leading)
            .background(on ? Palette.picked : Palette.fill, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
        }
        .buttonStyle(PressStyle()).accessibilityAddTraits(on ? .isSelected : [])
    }

    private struct Draft: Decodable {
        struct D: Decodable { var title: String?; var body: String?; var sites: [String]?; var people: [String]?; var important: Bool?; var options: [String]?; var publishAt: String?; var until: String? }
        var draft: D?
    }
    /// Nello füllt die Karte und die Angaben. Gesendet wird erst mit der Taste unten.
    private func draft(_ said: String) async throws {
        let r: Draft = try await state.api.request("POST", "api/ai/announce", body: ["text": said])
        guard let d = r.draft else { return }
        withAnimation(.schifta) {
            title = d.title ?? ""; text = d.body ?? ""; important = d.important == true
            options = d.options ?? []
            let s = Set(d.sites ?? []).intersection(sites.map(\.name)), p = Set(d.people ?? []).intersection(people.map(\.email))
            pickedSites = s; pickedPeople = p
            to = !s.isEmpty ? .sites : !p.isEmpty ? .people : .all
            if let at = d.publishAt.flatMap({ ISODate.parse($0) }) { when = at; later = true } else { later = false }
            if let u = d.until.flatMap({ Fmt.date(fromDayKey: $0) }) { until = u; limited = true } else { limited = false }
        }
    }

    private var asks: some View {
        VStack(alignment: .leading, spacing: 12) {
            WrapRow(spacing: 8) {
                PickChip(T("Nur gelesen"), on: options.isEmpty) { options = [] }
                preset([T("Ja"), T("Nein")])
                preset([T("Ich kann"), T("Ich kann nicht")])
                PickChip(T("Eigene"), on: !options.isEmpty && options != [T("Ja"), T("Nein")] && options != [T("Ich kann"), T("Ich kann nicht")]) { options = ["", ""] }
            }
            ForEach(options.indices, id: \.self) { i in
                TextField(T("Antwort %d", i + 1), text: Binding(get: { options.indices.contains(i) ? options[i] : "" }, set: { if options.indices.contains(i) { options[i] = String($0.prefix(40)) } })).fieldStyle()
            }
            if !options.isEmpty, options.count < 4 {
                Button { Haptics.tap(); withAnimation(.schifta) { options.append("") } } label: { Label(T("Weitere Antwort"), systemImage: "plus").font(.pt(15, .semibold)).foregroundStyle(Palette.link).frame(minHeight: 40) }.buttonStyle(PressStyle())
            }
        }
    }
    private func preset(_ o: [String]) -> some View { PickChip(o.joined(separator: " / "), on: options == o) { options = o } }

    private var timing: some View {
        VStack(alignment: .leading, spacing: 12) {
            WrapRow(spacing: 8) {
                PickChip(T("Sofort"), on: !later) { later = false }
                PickChip(T("Später"), on: later) { later = true }
            }
            if later { DatePicker(T("Senden am"), selection: $when, in: Date()...(Calendar.current.date(byAdding: .day, value: 60, to: Date()) ?? Date())).font(.pt(17, .medium)) }
            Toggle(isOn: $limited) { Text(T("Gilt nur bis")).font(.pt(17, .medium)).foregroundStyle(Palette.ink) }.tint(Palette.switchOn)
            if limited { DatePicker(T("Letzter Tag"), selection: $until, in: Date()..., displayedComponents: .date).font(.pt(17, .medium)) }
        }
        .environment(\.locale, Locale(identifier: L10n.shared.localeIdentifier))
    }

    private func send() {
        guard ready, !busy else { return }
        busy = true; error = nil
        var body: [String: Any] = ["action": "neu", "body": trim(text), "title": trim(title), "important": important]
        if to == .sites { body["sites"] = Array(pickedSites) }
        if to == .people { body["people"] = Array(pickedPeople) }
        if !answers.isEmpty { body["options"] = answers }
        if later { body["publishAt"] = ISO8601DateFormatter().string(from: when) }
        if limited { body["until"] = Fmt.dayKey(until) }
        let payload = body
        Task {
            defer { busy = false }
            do {
                _ = try await state.api.raw("POST", "api/chat/ansagen", body: payload)
                Haptics.notify(.success)
                self.out = true
                await sent()
                dismiss()
            } catch { self.error = state.handle(error); Haptics.notify(.error) }
        }
    }
}
