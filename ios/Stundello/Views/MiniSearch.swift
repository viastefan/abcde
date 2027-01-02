import SwiftUI

/// Nello unten (Stefan, 02.01.2027, Punkte 17, 43, 53, 71: „statt Such-Zeichen der Nello-Orb, Suche und Nello kombiniert, als Haupteingabe"):
/// die kleine Kapsel über der Leiste trägt Nellos Seide statt der Lupe. Antippen öffnet das Feld direkt über der Tastatur. Darüber
/// stehen konkrete Vorschläge passend zur Rolle und die Treffer der Suche (Aufgaben, Objekte, Personen, Bereiche), die sich mit jeder
/// Eingabe ändern. Ein ganzer Satz geht direkt in den Chat mit Nello.
/// Auf Eingabe-Seiten (`nelloInput`, siehe `NelloDesk.swift`) ist die Kapsel Nellos Eingabefeld: etwas höher, mit dem Platzhalter der Seite.
struct MiniSearch: View {
    /// So hoch ist die Kapsel zu: als Suche und als Eingabefeld. `MainTabView` rechnet daraus den Platz am Ende jeder Seite.
    static let low: CGFloat = 32, high: CGFloat = 42
    /// Abstand der Kapsel zum unteren Rand: 14 Punkt Luft bis zur Glas-Kapsel der Leiste (vorher 8, Stefan: „manchmal zu wenig Abstand").
    static let lift: CGFloat = 62
    @EnvironmentObject private var state: AppState
    @Environment(\.scenePhase) private var scene
    @ObservedObject private var desk = NelloDesk.shared
    @ObservedObject private var power = NelloPower.shared
    @State private var open: Bool
    init(open: Bool = false) { _open = State(initialValue: open) }
    @State private var query = ""
    /// Ein Vorschlag ist angetippt, die Suche blendet gerade aus.
    @State private var leaving = false
    @State private var openTask: String?
    @FocusState private var focused: Bool
    @StateObject private var talk = AvenDictation()
    @State private var voice = false
    /// Auftraggeber: ihre Kontrollen und Dokumente, erst beim Öffnen der Suche geholt.
    @State private var checks: [InspectionRow] = []
    @State private var docs: [DocRow] = []
    private var isClient: Bool { state.lens == .client }

    private enum Lead { case symbol(String), site(String), person(String, String?) }

    private struct Hit: Identifiable {
        let id: String
        let lead: Lead
        let title: String
        let sub: String?
        var progress: Double? = nil
        let run: () -> Void
    }

    private var q: String { query.trimmingCharacters(in: .whitespaces).lowercased() }
    private var typed: String { query.trimmingCharacters(in: .whitespacesAndNewlines) }

    /// Diese Seite nimmt eine Eingabe entgegen, und Nello ist an. Seiten, die auf dem Gerät bleiben (Unfall, Krank), brauchen Nello nicht:
    /// dort hilft nur das Diktat des iPhones. Sonst bleibt die Kapsel die Suche.
    private var slot: NelloSlot? { desk.slot.flatMap { $0.local || (power.known && power.on) ? $0 : nil } }

    // MARK: Vorschläge nach Rolle

    /// Ein konkreter Weg, keine Floskel (Stefan, 02.01.2027: „Vorschläge sinnvoll, konkret, nach Profil"). Die Wörter sind die Suchwörter.
    private struct Way: Identifiable { let id: String; let title: String; let words: String; let run: () -> Void }

    private var ways: [Way] {
        guard !isClient else { return [] }
        if state.lens == .admin {
            return [
                Way(id: "woche", title: T("Woche planen"), words: "woche wochenplan planen plan schichten einteilen", run: { ask(T("Plane die Schichten für diese Woche.")) }),
                Way(id: "einsatz", title: T("Einsatz anlegen"), words: "einsatz schicht anlegen neu planen einteilen", run: { draft(entryDraft) }),
                Way(id: "fehlt", title: T("Wer fehlt heute?"), words: "fehlt krank ausfall abwesend heute wer", run: { ask(T("Wer fehlt heute?")) }),
                Way(id: "ansage", title: T("Ansage an alle"), words: "ansage alle team mitteilung aushang schreiben", run: { draft(T("Schreib allen im Team:") + " ") }),
                Way(id: "offen", title: T("Was ist heute offen?"), words: "offen heute aufgaben freigaben unbesetzt", run: { ask(T("Was ist heute noch offen?")) }),
            ]
        }
        return [
            Way(id: "material", title: T("Material melden"), words: "material fehlt bestellen müllbeutel reiniger leer", run: { jump(.material) }),
            Way(id: "naechste", title: T("Wann ist meine nächste Schicht?"), words: "schicht nächste wann arbeiten plan einsatz", run: { ask(T("Wann ist meine nächste Schicht?")) }),
            Way(id: "nachtrag", title: T("Zeit nachtragen"), words: "zeit nachtragen vergessen korrektur stunden", run: { leave { desk.correcting = true } }),
            Way(id: "urlaub", title: T("Urlaub beantragen"), words: "urlaub frei abwesenheit antrag", run: { go(.absences) }),
            Way(id: "stunden", title: T("Meine Stunden im Monat"), words: "stunden monat arbeitszeit wie viele", run: { ask(T("Wie viele Stunden habe ich diesen Monat?")) }),
        ]
    }
    /// Leer: die vier wichtigsten. Getippt: nur, was zum Wort passt.
    private var shownWays: [Way] {
        guard slot == nil else { return [] }
        if q.isEmpty { return Array(ways.prefix(4)) }
        guard q.count >= 2, !looksLikeAsk else { return [] }
        return Array(ways.filter { w in w.title.lowercased().contains(q) || w.words.components(separatedBy: " ").contains { $0.hasPrefix(q) || q.hasPrefix($0) } }.prefix(3))
    }
    /// „Plane Anna morgen 8–12 Uhr, Praxis": mit einem echten Namen und einem echten Objekt, bereit zum Ändern.
    private var entryDraft: String {
        let me = state.me?.email.lowercased()
        if let person = state.company?.members?.items.first(where: { $0.memberRole != "client" && $0.email.lowercased() != me }),
           let first = person.displayName.split(separator: " ").first, let site = state.sites.first?.name {
            return T("Plane %@ morgen 8–12 Uhr, %@", String(first), site)
        }
        return T("Plane morgen 8–12 Uhr einen Einsatz für") + " "
    }
    private func draft(_ text: String) { leave { AvenGate.shared.suggest(text) } }

    private func jump(_ target: NoteTarget) { leave { state.noteTarget = target } }

    /// Auftraggeber sehen nur ihre drei Reiter, Kontrollen und Dokumente.
    private var clientSections: [Hit] {
        let list: [(String, String, String, () -> Void)] = [
            (T("Objekte"), "building.2.fill", "objekt ort adresse standort", { leave { state.selectedTab = 0 } }),
            (T("Eingang"), "tray.fill", "nachrichten hinweise postfach mitteilung", { leave { state.selectedTab = 1 } }),
            (T("Kontrollen"), "checkmark.shield", "kontrolle prüfung sauberkeit mangel", { jump(.inspections) }),
            (T("Bewerten"), "star", "bewertung sterne zufrieden lob", { jump(.ratings) }),
            (T("Dokumente"), "doc", "dokument bericht rechnung vertrag", { jump(.documents) }),
            (T("Einstellungen"), "gearshape", "einstellungen hilfe profil datenschutz abmelden darstellung sprache", { leave { state.selectedTab = 2 } }),
        ]
        return list.filter { q.isEmpty || $0.0.lowercased().contains(q) || $0.2.contains(q) }
            .map { s in Hit(id: "c-" + s.0, lead: .symbol(s.1), title: s.0, sub: nil, run: s.3) }
    }

    private var checkHits: [Hit] {
        guard isClient, !q.isEmpty else { return [] }
        return checks.filter { ($0.site ?? "").lowercased().contains(q) || ($0.note ?? "").lowercased().contains(q) || ($0.areas ?? []).contains { ($0.label ?? "").lowercased().contains(q) } }.prefix(4)
            .map { c in Hit(id: "k-" + c.id, lead: .site(c.site ?? ""), title: c.site ?? T("Kontrolle"), sub: ISODate.parse(c.at ?? "").map { Fmt.dayShort($0) }, run: { jump(.inspections) }) }
    }

    private var docHits: [Hit] {
        guard isClient, !q.isEmpty else { return [] }
        return docs.filter { ($0.title ?? "").lowercased().contains(q) || ($0.fileName ?? "").lowercased().contains(q) }.prefix(4)
            .map { d in Hit(id: "d-" + d.id, lead: .symbol("doc"), title: d.title ?? d.fileName ?? T("Dokument"), sub: d.siteName, run: { jump(.documents) }) }
    }

    private func loadClient() async {
        guard isClient else { return }
        if let r: InspectionsResponse = try? await state.api.get("api/inspections") { checks = r.inspections?.items ?? [] }
        if let r: DocsResponse = try? await state.api.get("api/documents") { docs = r.documents?.items ?? [] }
    }

    private func go(_ r: HomeRoute) { leave { if r == .plan { state.openPlan() } else { state.selectedTab = 0; state.homeRoute = r } } }

    /// Alles muss findbar sein (Stefan, 26.12.2026: „wenn ich Hilfe eingebe, finde ich nichts"): jeder Bereich hat
    /// Suchwörter, und die Punkte aus „Mehr" (Hilfe, Profil, Einstellungen, Datenschutz …) stehen mit in der Suche.
    private var sections: [Hit] {
        let list: [(String, String, HomeRoute, String)] = [
            (T("Aufgaben"), "checklist", .tasks, "todo erledigen liste checkliste task"),
            (T("Plan"), "calendar", .plan, "schicht schichten kalender dienstplan einsatz planen termin"),
            (T("Stundenzettel"), "clock.fill", .hours, "zeiten stunden arbeitszeit nachtragen korrektur zeit"),
            (T("Eingang"), "tray.fill", .inbox, "nachrichten hinweise postfach mitteilung benachrichtigung"),
            (T("Objekte"), "building.2.fill", .sites, "objekt kunde kunden ort adresse standort räume raum"),
            (T("Team"), "person.2.fill", .team, "mitarbeiter personen einladen kollegen team leute"),
            (T("Abwesenheiten"), "airplane", .absences, "urlaub krank frei abwesenheit antrag krankmeldung"),
            (T("Verdienst"), "eurosign.circle.fill", .earnings, "lohn geld gehalt verdienst euro abrechnung"),
            (T("Schlüssel"), "key.fill", .keys, "schlüssel key transponder"),
        ]
        let more: [(String, String, String)] = [
            (T("Hilfe und Kontakt"), "questionmark.circle", "hilfe help support kontakt frage problem fehler"),
            (T("Dein Profil"), "person.crop.circle", "profil name foto bild telefon karte"),
            (T("Einstellungen"), "gearshape", "einstellungen einstellung darstellung dunkel hell farbe sprache mitteilungen standort"),
            (T("Nello und Sprachmodell"), "checkmark.shield", "nello ki sprachmodell assistent erlaubnis"),
            (T("Datenschutz"), "lock.shield", "datenschutz daten export exportieren pdf impressum konto löschen"),
            (T("Abmelden"), "rectangle.portrait.and.arrow.right", "abmelden logout ausloggen"),
        ]
        func hit(_ title: String, _ words: String) -> Bool { q.isEmpty || title.lowercased().contains(q) || words.contains(q) }
        let a = list.filter { hit($0.0, $0.3) }
            .map { s in Hit(id: "s-" + s.0, lead: .symbol(s.1), title: s.0, sub: nil, run: { go(s.2) }) }
        let b = q.isEmpty ? [] : more.filter { hit($0.0, $0.2) }
            .map { m in Hit(id: "x-" + m.0, lead: .symbol(m.1), title: m.0, sub: T("In Mehr"), run: { leave { state.selectedTab = 4 } }) }
        return a + b
    }

    private var taskHits: [Hit] {
        let open = state.tasks.filter { $0.completedAt == nil }
        let src = q.isEmpty ? Array(open.prefix(3)) : state.tasks.filter {
            ($0.title ?? "").lowercased().contains(q) || ($0.siteName ?? "").lowercased().contains(q)
                || $0.areaList.contains { ($0.label ?? "").lowercased().contains(q) }
        }
        return src.prefix(5).map { t in
            Hit(id: "t-" + t.id, lead: t.siteName.map { .site($0) } ?? .symbol("checklist"), title: t.title ?? T("Aufgabe"),
                sub: [t.siteName, t.isHigh ? T("Wichtig") : nil].compactMap { $0 }.joined(separator: " · "),
                progress: t.totalCount > 0 ? Double(t.doneCount) / Double(t.totalCount) : nil,
                run: { leave { openTask = t.id } })
        }
    }

    private var siteHits: [Hit] {
        guard !q.isEmpty else { return [] }
        return state.sites.filter { $0.name.lowercased().contains(q) || ($0.addressLine ?? "").lowercased().contains(q) }.prefix(4)
            .map { s in Hit(id: "o-" + s.name, lead: .site(s.name), title: s.name, sub: s.addressLine, run: { if isClient { leave { state.selectedTab = 0 } } else { go(.sites) } }) }
    }

    private var peopleHits: [Hit] {
        guard !q.isEmpty else { return [] }
        // Auftraggeber finden aus dem Team nur die Leitung.
        return (state.company?.members?.items ?? []).filter { !isClient || $0.email.lowercased() == state.leadPerson?.email }.filter { $0.displayName.lowercased().contains(q) || $0.email.lowercased().contains(q) }.prefix(4)
            .map { m in Hit(id: "m-" + m.email, lead: .person(m.displayName, m.email), title: Who.shown(m.displayName, m.email), sub: m.email, run: { leave { write(to: m) } }) }
    }

    /// Ein Mensch aus der Suche: gleich das Gespräch mit ihm, nicht erst die Liste. Man selbst: das eigene Profil.
    private func write(to m: Member) {
        if m.email.lowercased() == state.me?.email.lowercased() { withAnimation(.schifta) { state.profileOpen = true } }
        else if isClient { state.openChat() }
        else { state.noteTarget = .chat(ChatPerson(name: m.displayName, email: m.email, role: m.role)) }
    }

    private var groups: [(String, [Hit])] {
        if isClient {
            return [(T("Objekte"), siteHits), (T("Kontrollen"), checkHits), (T("Dokumente"), docHits), (T("Personen"), peopleHits), (T("Bereiche"), clientSections)].filter { !$0.1.isEmpty }
        }
        return [(T("Aufgaben"), taskHits), (T("Objekte"), siteHits), (T("Personen"), peopleHits), (T("Bereiche"), Array(sections.prefix(q.isEmpty ? 4 : 8)))]
            .filter { !$0.1.isEmpty }
    }

    var body: some View {
        ZStack(alignment: .bottom) {
            if open {
                Color.black.opacity(0.12).ignoresSafeArea().onTapGesture { close() }.transition(.opacity)
                VStack(spacing: 8) {
                    if hasRows { results }
                    field
                }
                // Ohne Tastatur steht das Feld über der Leiste, nie hinter ihr.
                .padding(.horizontal, 14).padding(.bottom, focused ? 8 : Self.lift + 6)
                // Hinein gleitet es, hinaus blendet es nur kurz aus: so ruckelt nichts, während die nächste Seite kommt.
                .transition(.asymmetric(insertion: .move(edge: .bottom).combined(with: .opacity), removal: .opacity))
                .allowsHitTesting(!leaving)
            } else {
                VStack(spacing: 0) {
                Spacer(minLength: 0)
                Group { if let slot { inputPill(slot).transition(.scale(scale: 0.92).combined(with: .opacity)) } else { searchPill.transition(.scale(scale: 0.92).combined(with: .opacity)) } }
                .avenSwipeUp()
                .padding(.bottom, Self.lift)
                .animation(.spring(response: 0.36, dampingFraction: 0.84), value: slot)
                }
                // Füllt die ganze Höhe: Nur so wirkt das Ignorieren der Tastatur, sonst bleibt die
                // Kapsel nach einem Blatt mit Eingabefeld mitten im Bild hängen (15.12.2026).
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottom)
                .ignoresSafeArea(.keyboard, edges: .bottom)
                .transition(.opacity)
            }
        }
        .animation(.snappy(duration: 0.22), value: query)
        .task(id: open) { if open { await loadClient() } }
        // Ist Nello an? Gelesen beim Start, beim Zurückkommen und wenn eine Eingabe-Seite aufgeht, nie im Takt.
        .task { await power.load(state) }
        .onChange(of: scene) { _, s in if s == .active { Task { await power.load(state) } } }
        .onChange(of: desk.slot) { _, s in if s != nil { Task { await power.load(state) } } }
        .sheet(isPresented: $desk.correcting) { CorrectionSheet().fittedSheet() }
        #if DEBUG
        .task { if let n = Szenen.aktiv, n == 171 || n == 172, !open { try? await Task.sleep(nanoseconds: 900_000_000); unfold() } }
        #endif
        .sheet(item: Binding(get: { openTask.map { IdBox(id: $0) } }, set: { openTask = $0?.id })) { box in
            NavigationStack { TaskDetailView(taskId: box.id) }
                .schiftaSheet()
        }
    }

    private struct IdBox: Identifiable { let id: String }

    // MARK: Die Kapsel, zu

    /// Nellos Seide statt der Lupe, daneben das Wort: ein Feld für Suche und Nello.
    private var searchPill: some View {
        Button { unfold() } label: {
            HStack(spacing: 6) {
                AvenIris(size: 20, mood: .idle, morphs: false).frame(width: 20, height: 20).allowsHitTesting(false)
                Text(T("Suchen")).font(.pt(14, .bold))
            }
            // Leiser: gedämpfte Schrift, getönter halb durchscheinender Grund, kaum Schatten (Stefan, 26.12.2026, 07:54).
            .foregroundStyle(Palette.soft).padding(.leading, 9).padding(.trailing, 13).frame(height: Self.low)
            .modifier(GlassSurface(shape: Capsule()))
        }
        .buttonStyle(PressStyle()).accessibilityLabel(T("Suchen oder Nello fragen"))
    }

    /// Auf Eingabe-Seiten: etwas höher, der Platzhalter der Seite, rechts das Mikrofon. Ein Tipp schreibt, das Mikrofon spricht.
    private func inputPill(_ slot: NelloSlot) -> some View {
        HStack(spacing: 0) {
            Button { unfold() } label: {
                HStack(spacing: 9) {
                    AvenIris(size: 24, mood: .idle, morphs: false).frame(width: 24, height: 24).allowsHitTesting(false)
                    Text(slot.hint).font(.pt(15, .semibold)).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.85)
                }
                .padding(.leading, 11).padding(.trailing, 6).frame(height: Self.high).contentShape(Rectangle())
            }
            .buttonStyle(PressStyle())
            Button { unfold(speaking: true) } label: {
                Image(systemName: "mic.fill").font(.mark(14, .bold)).foregroundStyle(Palette.ink)
                    .frame(width: 44, height: Self.high).contentShape(Rectangle())
            }
            .buttonStyle(PressStyle()).accessibilityLabel(T("Sprechen"))
        }
        .frame(maxWidth: 330)
        .fixedSize(horizontal: true, vertical: false)
        .modifier(GlassSurface(shape: Capsule()))
        .padding(.horizontal, 20)
    }

    private func unfold(speaking: Bool = false) {
        Haptics.tap()
        withAnimation(.schifta) { open = true }; leaving = false
        if speaking { DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) { if open, !leaving, !talk.on { dictate() } }; return }
        // Kommt der erste Griff nach der Tastatur zu früh, holt der zweite sie.
        for d in [0.05, 0.4] { DispatchQueue.main.asyncAfter(deadline: .now() + d) { if open, !focused, !leaving { focused = true } } }
    }

    // MARK: Die Kapsel, offen

    /// Steht über dem Feld etwas? Auf Eingabe-Seiten ohne Text nur der Hinweis, dass nichts das Gerät verlässt.
    private var hasRows: Bool {
        if let slot { return !typed.isEmpty || slot.local }
        return !shownWays.isEmpty || !nelloIdeas.isEmpty || !groups.isEmpty
    }

    /// Eingabe-Seite: der Satz füllt das Formular vor (geprüft und gesendet wird dort von Hand), oder Nello berät im Chat.
    @ViewBuilder private func slotRows(_ slot: NelloSlot) -> some View {
        if typed.isEmpty {
            if slot.local {
                HStack(spacing: 10) {
                    Image(systemName: "lock.fill").font(.mark(14, .semibold)).foregroundStyle(Palette.soft).frame(width: 40)
                    Text(T("Bleibt auf diesem iPhone")).font(.pt(15, .semibold)).foregroundStyle(Palette.soft)
                    Spacer(minLength: 0)
                }
                .padding(.horizontal, 16).padding(.vertical, 8)
            }
        } else {
            nelloRow(slot.local ? T("Ins Formular übernehmen") : T("Mit Nello ausfüllen"), typed) { fill() }
            if !slot.local { nelloRow(T("Nello fragen"), typed, quiet: true) { ask(typed) } }
        }
    }

    private func nelloRow(_ head: String, _ text: String, quiet: Bool = false, _ go: @escaping () -> Void) -> some View {
        Button { Haptics.tap(); go() } label: {
            HStack(spacing: 12) {
                Group {
                    if quiet { Image(systemName: "bubble.left").font(.mark(15, .bold)).foregroundStyle(Palette.ink) }
                    else { AvenIris(size: 30, mood: .idle, morphs: false).allowsHitTesting(false) }
                }
                .frame(width: 40, height: 40)
                VStack(alignment: .leading, spacing: 1) {
                    Text(head).font(.pt(14, .semibold)).foregroundStyle(Palette.soft)
                    Text(text).font(.pt(16, .semibold)).foregroundStyle(Palette.ink).lineLimit(2).multilineTextAlignment(.leading)
                }
                Spacer(minLength: 0)
            }
            .padding(.horizontal, 16).padding(.vertical, 8).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
    }

    /// Die Vorschläge als Kapseln: ein Tipp, und es geht los.
    private var wayChips: some View {
        WrapRow(spacing: 8) {
            ForEach(shownWays) { w in
                Button { Haptics.tap(); w.run() } label: {
                    Text(w.title).font(.pt(15, .semibold)).foregroundStyle(Palette.ink).lineLimit(1)
                        .padding(.horizontal, 15).frame(minHeight: 40).background(Palette.ink.opacity(0.06), in: Capsule()).contentShape(Capsule())
                }
                .buttonStyle(PressStyle())
            }
        }
        .padding(.horizontal, 14).padding(.top, 4).padding(.bottom, 2)
    }

    private var results: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 4) {
                if let slot { slotRows(slot) }
                if !shownWays.isEmpty {
                    HStack(spacing: 7) {
                        AvenIris(size: 18, mood: .idle, morphs: false).frame(width: 18, height: 18).allowsHitTesting(false)
                        Text(verbatim: "Nello").font(.pt(14, .heavy)).foregroundStyle(Palette.faint)
                    }
                    .padding(.horizontal, 16).padding(.top, 8).accessibilityHidden(true)
                    wayChips
                }
                // Oben stehen sinnvolle Fragen an Nello, passend zu dem, was getippt ist. Nur Buchstaben wie „St" stehen dort nicht
                // mehr als Frage (Stefan, 31.12.2026, 01:06). Ein ganzer Satz bleibt, wie er ist.
                ForEach(slot == nil ? nelloIdeas : [], id: \.self) { idea in
                    Button { Haptics.tap(); ask(idea) } label: {
                        HStack(spacing: 12) {
                            AvenIris(size: 30, mood: .idle, morphs: false).frame(width: 40, height: 40)
                            VStack(alignment: .leading, spacing: 1) {
                                Text(T("Nello fragen")).font(.pt(14, .semibold)).foregroundStyle(Palette.soft)
                                Text(idea).font(.pt(16, .semibold)).foregroundStyle(Palette.ink).lineLimit(2).multilineTextAlignment(.leading)
                            }
                            Spacer(minLength: 0)
                        }
                        .padding(.horizontal, 16).padding(.vertical, 8).contentShape(Rectangle())
                    }
                    .buttonStyle(PressStyle())
                }
                // Auf Eingabe-Seiten sucht das Feld erst, wenn etwas getippt ist.
                ForEach(slot == nil || !q.isEmpty ? groups : [], id: \.0) { g in
                    Text(g.0).font(.pt(14, .heavy)).foregroundStyle(Palette.faint)
                        .padding(.horizontal, 16).padding(.top, 10)
                    ForEach(g.1) { h in row(h) }
                }
            }
            .padding(.vertical, 6)
        }
        .scrollBounceBehavior(.basedOnSize)
        .frame(maxHeight: 380)
        .fixedSize(horizontal: false, vertical: true)
        .clipShape(RoundedRectangle(cornerRadius: 30, style: .continuous))
        // Dasselbe Glas wie das Feld, mit einem Schleier, damit die Zeilen ruhig zu lesen sind.
        .modifier(GlassSurface(shape: RoundedRectangle(cornerRadius: 30, style: .continuous), tint: Palette.lift.opacity(0.6)))
    }

    private func row(_ h: Hit) -> some View {
        Button { h.run() } label: {
            HStack(spacing: 12) {
                Group {
                    switch h.lead {
                    case .symbol(let s): Image(systemName: s).font(.mark(15, .bold)).foregroundStyle(Palette.ink).frame(width: 32, height: 32)
                    case .site(let n): SitePhotoBadge(name: n, size: 32)
                    case .person(let n, let e): Avatar(name: n, size: 32, email: e)
                    }
                }
                VStack(alignment: .leading, spacing: 2) {
                    Text(h.title).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1)
                    if let s = h.sub, !s.isEmpty { Text(s).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(1) }
                }
                Spacer(minLength: 0)
                if let p = h.progress {
                    ZStack {
                        Circle().stroke(Palette.fill, lineWidth: 3.5)
                        Circle().trim(from: 0, to: p).stroke(Palette.live, style: StrokeStyle(lineWidth: 3.5, lineCap: .round)).rotationEffect(.degrees(-90))
                    }.frame(width: 22, height: 22)
                }
            }
            .padding(.horizontal, 16).padding(.vertical, 8).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
    }

    /// Das Feld und daneben eine runde Taste zum Schließen, beides Liquid Glass. Das Wort „Fertig" ist weg (Stefan, 26.12.2026, 22:40).
    private var field: some View {
        HStack(spacing: 8) {
            input
            Button { Haptics.tap(); close() } label: {
                Image(systemName: "xmark").font(.mark(16, .semibold)).foregroundStyle(Palette.ink)
                    .frame(width: 50, height: 50).contentShape(Circle()).modifier(GlassSurface(shape: Circle()))
            }
            .buttonStyle(PressStyle()).accessibilityLabel(T("Schließen"))
        }
    }

    private var input: some View {
        HStack(alignment: .bottom, spacing: 10) {
            // Suche und Nello in einem Feld: vorne die Kugel statt der Lupe. Steht nichts da, öffnet sie das Gespräch mit Nello
            // (Stefan, 30.12.2026, 20:09); mit Text geht die Eingabe als Frage an Nello.
            Button { Haptics.tap(); orbTapped() } label: { AvenIris(size: 26, mood: talk.on ? .listening : q.isEmpty ? .idle : .thinking, morphs: false).frame(width: 30, height: 30).contentShape(Circle()) }
                .buttonStyle(PressStyle()).accessibilityLabel(q.isEmpty ? T("Mit Nello sprechen") : T("Nello fragen")).padding(.bottom, 10)
            // Das Feld wächst mit dem Text, höchstens vier Zeilen.
            TextField(slot?.hint ?? T("Suchen oder Nello fragen"), text: $query, axis: .vertical).lineLimit(1...4).focused($focused).submitLabel(slot == nil ? .search : .done)
                .font(.pt(17, .semibold)).padding(.vertical, 13)
                .onChange(of: query) { _, now in
                    // Mehrzeilig gibt es kein „Senden": der Zeilenumbruch ist das Senden.
                    guard now.contains("\n") else { return }
                    query = now.replacingOccurrences(of: "\n", with: " ").trimmingCharacters(in: .whitespaces)
                    submit()
                }
            if !query.isEmpty && !talk.on { Button { query = "" } label: { Image(systemName: "xmark.circle.fill").foregroundStyle(Palette.faint).frame(width: 30, height: 30) }.accessibilityLabel(T("Löschen")).padding(.bottom, 10) }
            // Live hineinsprechen: der Text läuft im Feld mit.
            Button { Haptics.tap(); dictate() } label: {
                Image(systemName: talk.on ? "stop.fill" : "mic.fill").font(.mark(15, .bold))
                    .foregroundStyle(talk.on ? Palette.startGlyph : Palette.ink)
                    .frame(width: 34, height: 34).background(talk.on ? AnyShapeStyle(Palette.calm) : AnyShapeStyle(Palette.fill), in: Circle())
                    .scaleEffect(talk.on ? 1 + min(0.14, talk.level * 0.2) : 1).animation(.easeOut(duration: 0.15), value: talk.level)
            }
            .buttonStyle(PressStyle()).accessibilityLabel(talk.on ? T("Lieber tippen") : T("Sprechen")).padding(.bottom, 8)
        }
        .padding(.leading, 17).padding(.trailing, 9).frame(minHeight: 50)
        .modifier(GlassSurface(shape: RoundedRectangle(cornerRadius: 25, style: .continuous)))
        .animation(.schifta, value: query.count > 30)
        .fullScreenCover(isPresented: $voice) {
            // „Im Chat weiter": erst ist das Gespräch zu, dann geht der Chat mit dem Satz auf.
            AvenVoiceView(toChat: { text in DispatchQueue.main.asyncAfter(deadline: .now() + 0.55) { AvenGate.shared.ask(text) } })
                .environmentObject(state).preferredColorScheme(state.theme.scheme)
        }
        .onDisappear { talk.stop() }
    }

    private func submit() {
        talk.stop()
        if slot != nil { fill(); return }
        // Genau ein Vorschlag getippt („Woche planen"): der geht los, nicht der erste Treffer der Suche.
        if let way = shownWays.first(where: { $0.title.lowercased().trimmingCharacters(in: CharacterSet(charactersIn: "?")) == q.trimmingCharacters(in: CharacterSet(charactersIn: "?")) }) { way.run(); return }
        if let hit = groups.first?.1.first, !looksLikeAsk { hit.run() } else { askNello() }
    }
    /// Eingabe-Seite: der Satz geht an die Seite, die ihr Blatt öffnet und füllt.
    private func fill() {
        let text = typed
        guard !text.isEmpty else { return }
        leave { NelloDesk.shared.submit(text) }
    }
    /// Die Kugel im Feld: mit Text abschicken, ohne Text sprechen. Auf Seiten, die auf dem Gerät bleiben, gibt es kein Gespräch, nur das Diktat.
    private func orbTapped() {
        if let slot { if !typed.isEmpty { fill() } else if slot.local { dictate() } else { speak() }; return }
        if q.isEmpty { speak() } else { askNello() }
    }
    private func dictate() {
        if talk.on { talk.stop(); return }
        focused = false
        talk.start(from: query, hints: state.sites.map(\.name), localOnly: slot?.local == true) { query = $0 } send: { submit() }
    }
    /// Das Gespräch mit Nello: die Suche schließt, die Kugel steht groß in der Mitte.
    private func speak() {
        talk.stop()
        focused = false
        voice = true
    }

    /// Fragen an Nello aus dem Getippten: ein ganzer Satz so, wie er dasteht; bei wenigen Buchstaben Vorschläge aus den Treffern
    /// (Person, Objekt) und aus den häufigsten Fragen. Höchstens drei.
    private var nelloIdeas: [String] {
        let typed = query.trimmingCharacters(in: .whitespaces)
        guard !typed.isEmpty, !isClient else { return typed.isEmpty ? [] : [typed] }
        if looksLikeAsk { return [typed] }
        var out: [String] = []
        let lead = state.lens == .admin
        // Fragen über andere stellt nur die Leitung: in der Mitarbeitersicht steht nie etwas über Kolleginnen und Kollegen.
        if lead, let p = peopleHits.first, p.id != "m-" + (state.me?.email ?? ""), let first = p.title.components(separatedBy: " ").first, !first.isEmpty { out.append(T("Wann arbeitet %@ als Nächstes?", first)) }
        if let o = siteHits.first?.title { out.append(T("Was ist offen in %@?", o)) }
        var common: [(String, String)] = [
            ("stunden", T("Wie viele Stunden habe ich diesen Monat?")), ("urlaub", T("Wie viele Urlaubstage habe ich noch?")),
            ("aufgaben", T("Welche Aufgaben sind offen?")), ("plan", T("Was steht diese Woche im Plan?")),
        ]
        if lead { common += [("wer", T("Wer arbeitet heute wo?")), ("heute", T("Wer arbeitet heute wo?")), ("material", T("Was fehlt an Material?"))] }
        if q.count >= 2 { for (key, ask) in common where key.hasPrefix(q) || q.hasPrefix(key) { if !out.contains(ask) { out.append(ask) } } }
        return Array(out.prefix(3))
    }
    private func ask(_ text: String) { NelloPower.shared.spent(); leave { AvenGate.shared.ask(text) } }

    /// Ein ganzer Satz oder eine Frage ist für Nello, ein Wort für die Suche.
    private var looksLikeAsk: Bool { q.contains("?") || q.split(separator: " ").count >= 3 }
    private func askNello() {
        let text = query.trimmingCharacters(in: .whitespaces)
        NelloPower.shared.spent()
        leave { if text.isEmpty { AvenGate.shared.open = true } else { AvenGate.shared.ask(text) } }
    }

    private func close() { leave {} }

    /// Erst ist die Suche ganz weg, dann öffnet sich das Ziel. Beides zugleich ruckelte (Stefan, 31.12.2026, 11:16).
    private func leave(_ then: @escaping () -> Void) {
        guard open, !leaving else { return }
        leaving = true
        talk.stop()
        focused = false
        withAnimation(.easeOut(duration: 0.14)) { open = false }
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.17) {
            query = ""; leaving = false
            then()
        }
    }
}
