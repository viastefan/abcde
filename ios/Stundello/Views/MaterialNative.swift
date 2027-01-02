import SwiftUI

// MARK: - Material (`GET/POST/PATCH /api/materials`)
//
// Stand 02.01.2027 (Stefan: „Logik bei Material", „moderner, übersichtlicher", „neu blau, erledigt grün, dringend gelb"):
// · Jeder Posten trägt seine eigene Notiz („die blauen, 60 l"). Sie wird nie ein eigener Posten.
// · Die Karte zeigt ihren Stand in Farbe: neu gemeldet in der Farbe der App, dringend gelb-orange, ist da grün.
// · Der Verlauf zeigt die neuesten drei, der Rest liegt nach Monat eingeklappt darunter.
// Regeln auf dem Server: `src/lib/materials.ts`, geprüft von `scripts/material-chat-check.ts`.

struct MaterialOrderRow: Decodable, Identifiable, Equatable {
    struct Line: Decodable, Equatable {
        var label: String?
        var qty: String?
        /// Welche genau: gehört zu diesem Posten.
        var note: String?
    }
    var id: String
    var userEmail: String?
    var userName: String?
    var category: String?
    var items: [Line]?
    var note: String?
    var siteName: String?
    var urgent: Bool?
    var status: String?
    var createdAt: String?
    var statusAt: String?
    var orderedAt: String?
    var doneAt: String?
}
struct MaterialResponse: Decodable { var orders: LossyList<MaterialOrderRow>? }

/// Wie eine Meldung gerade aussieht. Eine Stelle für Farbe, Wort und Zeichen, damit Karte, Verlauf und Balken dasselbe sagen.
enum MaterialLook: Equatable {
    case fresh, urgent, ordered, done

    static func of(_ o: MaterialOrderRow) -> MaterialLook {
        if o.status == "erledigt" { return .done }
        if o.status == "bestellt" { return .ordered }
        return o.urgent == true ? .urgent : .fresh
    }

    /// Gelb-Orange für Dringendes (Stefan, 02.01.2027). Nur hier und am Schild „Dringend".
    static let amber = Color(light: 0xE08A1E, dark: 0xF2B155)

    /// Farbe von Linie, Verlauf und Balken.
    @MainActor var tone: Color {
        switch self {
        case .fresh, .ordered: return Palette.live
        case .urgent: return MaterialLook.amber
        case .done: return Palette.go
        }
    }
    /// Schrift in der Kopfzeile der Karte.
    @MainActor var ink: Color {
        switch self {
        case .fresh: return TagTone.blue.ink
        case .urgent: return TagTone.yellow.ink
        case .done: return TagTone.green.ink
        case .ordered: return Palette.soft
        }
    }
    @MainActor var label: String {
        switch self {
        case .fresh: return T("Neu gemeldet")
        case .urgent: return T("Dringend")
        case .ordered: return T("Bestellt")
        case .done: return T("Ist da")
        }
    }
    var symbol: String {
        switch self {
        case .fresh: return "circle.fill"
        case .urgent: return "exclamationmark.triangle.fill"
        case .ordered: return "shippingbox"
        case .done: return "checkmark"
        }
    }
    var step: Int { self == .done ? 2 : self == .ordered ? 1 : 0 }
}

/// Grund der Karte je Stand: oben läuft die Farbe weich aus, darum eine feine Linie in derselben Farbe. Bestellt bleibt ruhig weiß.
/// Sonst gilt „keine Linien um Karten"; für diese drei Zustände hat Stefan die feine farbige Linie ausdrücklich gewünscht.
private struct MaterialGround: ViewModifier {
    let look: MaterialLook
    var radius: CGFloat = 26

    func body(content: Content) -> some View {
        let shape = RoundedRectangle(cornerRadius: radius, style: .continuous)
        let calm = look == .ordered
        return content.background {
            ZStack(alignment: .top) {
                shape.fill(Palette.surface)
                if look == .urgent { shape.fill(TagTone.yellow.wash) }
                if !calm {
                    LinearGradient(colors: [look.tone.opacity(look == .urgent ? 0.30 : 0.20), look.tone.opacity(0)], startPoint: .top, endPoint: .bottom)
                        .frame(height: 104)
                }
            }
            .clipShape(shape)
            .overlay {
                if calm { shape.strokeBorder(Palette.edge, lineWidth: 0.8) }
                else { shape.strokeBorder(LinearGradient(colors: [look.tone.opacity(0.78), look.tone.opacity(0.24)], startPoint: .top, endPoint: .bottom), lineWidth: 1.2) }
            }
        }
    }
}

struct MaterialNativeView: View {
    @EnvironmentObject private var state: AppState
    /// Verlauf gleich aufgeklappt, mit den Monaten (Ansicht der Zustände, Szene 182).
    var historyOpen = false
    @State private var items: [MaterialOrderRow] = []
    @State private var loaded = false
    @State private var failed = false
    @State private var start: Start?
    @State private var showHistory = false
    /// Mehr als die neuesten drei: die Monate darunter.
    @State private var showOlder = false
    @State private var openMonths: Set<String> = []
    /// Im Verlauf aufgeklappt: die ganze Karte statt der kurzen Zeile.
    @State private var openOld: String?
    /// Zurückziehen löscht die Meldung: vorher fragen.
    @State private var taking: MaterialOrderRow?
    private struct Ok: Decodable {}
    private struct Start: Identifiable { let id = UUID(); let label: String? }
    private struct Month: Identifiable { let id: String; let title: String; var orders: [MaterialOrderRow] }

    private var isLead: Bool { state.lens == .admin }
    private var myMail: String { state.me?.email.lowercased() ?? "" }
    /// In der Mitarbeitersicht steht nur, was man selbst gemeldet hat, auch wenn das Konto mehr dürfte.
    private var shown: [MaterialOrderRow] { isLead ? items : items.filter { $0.userEmail?.lowercased() == myMail } }

    /// Beispielsätze unter dem Inhalt: sie wechseln ruhig, ein Tipp nimmt den gezeigten mit zu Nello.
    private var says: [String] {
        let site = state.sites.first?.name
        return [site.map { T("Bestell 3 Flaschen Glasreiniger für %@", $0) } ?? T("Bestell 3 Flaschen Glasreiniger"),
                T("Müllbeutel fehlen, die blauen mit 60 Litern"),
                site.map { T("Handschuhe in M für %@, dringend", $0) } ?? T("Handschuhe in M, dringend"),
                T("Toilettenpapier und Seife sind fast leer")]
    }

    var body: some View {
        AreaShell(title: T("Material"), loaded: loaded, isEmpty: shown.isEmpty, failed: failed, emptyTitle: T("Alles da?"), emptyText: T("Tippe an, was fehlt."), emptyMore: AnyView(quick), onRefresh: load) {
            ForEach(shown.filter { !isOld($0) }) { o in order(o) }
            history
            VStack(alignment: .leading, spacing: 14) {
                Text(T("Fehlt noch etwas?")).sectionHead()
                quick
            }
            .padding(.top, 26)
            // Nello steht unter dem Inhalt (Stefan, 31.12.2026, 00:59), mit wechselnden Sätzen (02.01.2027).
            NelloHint(say: says).padding(.top, 14)
        }
        .toolbar { HeadItem(.topBarTrailing) { Button { start = Start(label: nil) } label: { HeadIcon("plus") }.accessibilityLabel(T("Neu")) } }
        .confirmationDialog(T("Meldung zurückziehen?"), isPresented: Binding(get: { taking != nil }, set: { if !$0 { taking = nil } }), titleVisibility: .visible) {
            if let o = taking { Button(T("Zurückziehen"), role: .destructive) { cancel(o) } }
            Button(T("Abbrechen"), role: .cancel) {}
        }
        .sheet(item: $start) { st in MaterialNewSheet(first: st.label, onDone: { Task { await load() } }).fittedSheet() }
        .task {
            if historyOpen { showHistory = true; showOlder = true }
            await load()
        }
    }

    /// Länger als einen Tag „Ist da": gehört in den Verlauf.
    private func isOld(_ o: MaterialOrderRow) -> Bool {
        guard o.status == "erledigt", let since = ISODate.parse(o.statusAt ?? o.createdAt) else { return false }
        return Date().timeIntervalSince(since) > 86_400
    }
    private func stamp(_ o: MaterialOrderRow) -> Date { ISODate.parse(o.doneAt ?? o.statusAt ?? o.createdAt) ?? .distantPast }
    private func day(_ s: String?) -> String? { ISODate.parse(s).map { Calendar.current.isDateInToday($0) ? T("Heute") : Calendar.current.isDateInYesterday($0) ? T("Gestern") : Fmt.dayShort($0) } }

    // MARK: Verlauf

    /// Der Rest nach Monat, neuester zuerst.
    private func months(_ list: [MaterialOrderRow]) -> [Month] {
        var out: [Month] = []
        for o in list {
            let d = stamp(o)
            let c = Calendar.current.dateComponents([.year, .month], from: d)
            let key = d == .distantPast ? "frueher" : "\(c.year ?? 0)-\(c.month ?? 0)"
            if let i = out.firstIndex(where: { $0.id == key }) { out[i].orders.append(o) }
            else { out.append(Month(id: key, title: d == .distantPast ? T("Früher") : Fmt.month(d), orders: [o])) }
        }
        return out
    }

    /// Eingeklappt. Offen stehen die neuesten drei da, alles Ältere liegt nach Monat darunter: so wird der Verlauf nie endlos.
    @ViewBuilder
    private var history: some View {
        let old = shown.filter { isOld($0) }.sorted { stamp($0) > stamp($1) }
        if !old.isEmpty {
            foldHead(T("Verlauf"), count: old.count, open: showHistory, big: true) { showHistory.toggle() }.padding(.top, 14)
            if showHistory {
                let rest = Array(old.dropFirst(3))
                ForEach(Array(old.prefix(3))) { o in past(o).transition(.opacity) }
                if !rest.isEmpty, !showOlder {
                    Button { Haptics.tap(); withAnimation(.schifta) { showOlder = true } } label: {
                        Text(T("Ältere anzeigen")).font(.pt(15, .semibold)).foregroundStyle(Palette.ink)
                            .frame(maxWidth: .infinity, minHeight: 44).background(Palette.fill, in: Capsule()).contentShape(Capsule())
                    }
                    .buttonStyle(PressStyle()).transition(.opacity)
                }
                if showOlder {
                    ForEach(months(rest)) { m in
                        foldHead(m.title, count: m.orders.count, open: openMonths.contains(m.id), big: false) {
                            if openMonths.contains(m.id) { _ = openMonths.remove(m.id) } else { _ = openMonths.insert(m.id) }
                        }
                        if openMonths.contains(m.id) { ForEach(m.orders) { o in past(o).transition(.opacity) } }
                    }
                }
            }
        }
    }

    /// Zeile zum Auf- und Zuklappen: Wort, Zahl, Spitze.
    private func foldHead(_ title: String, count: Int, open: Bool, big: Bool, flip: @escaping () -> Void) -> some View {
        Button { Haptics.tap(); withAnimation(.schifta) { flip() } } label: {
            HStack(spacing: 8) {
                if big { Text(title).sectionHead() } else { Text(title).font(.pt(15, .semibold)).foregroundStyle(Palette.soft) }
                if big { CountPill(count) } else { Text(verbatim: "\(count)").font(.pt(14, .medium)).monospacedDigit().foregroundStyle(Palette.faint) }
                Spacer(minLength: 0)
                Image(systemName: "chevron.down").font(.mark(13, .bold)).foregroundStyle(Palette.faint).rotationEffect(.degrees(open ? 180 : 0))
            }
            .padding(.horizontal, big ? 0 : 6).frame(minHeight: 44).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
        .accessibilityLabel(title + ", \(count)").accessibilityAddTraits(.isHeader)
    }

    /// Kurz in einem Satz, was es war, mit der Notiz in Klammern.
    private func summary(_ o: MaterialOrderRow) -> String {
        (o.items ?? []).map { l in
            let n = (l.qty ?? "").isEmpty ? "1" : l.qty ?? "1"
            let note = (l.note ?? "").isEmpty ? "" : " (\(l.note ?? ""))"
            return (n == "1" ? "" : "\(n) × ") + (l.label ?? "") + note
        }.joined(separator: ", ")
    }

    /// Im Verlauf: eine ruhige Zeile je Meldung, grün abgehakt. Ein Tipp zeigt die ganze Karte.
    @ViewBuilder
    private func past(_ o: MaterialOrderRow) -> some View {
        if openOld == o.id {
            order(o).onTapGesture { Haptics.tap(); withAnimation(.schifta) { openOld = nil } }
        } else {
            Button { Haptics.tap(); withAnimation(.schifta) { openOld = o.id } } label: {
                HStack(alignment: .top, spacing: 12) {
                    Image(systemName: "checkmark").font(.mark(14, .bold)).foregroundStyle(Palette.go).frame(width: 22, height: 22)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(summary(o)).font(.pt(15, .semibold)).foregroundStyle(Palette.ink).lineLimit(2).multilineTextAlignment(.leading)
                        Text([(o.siteName ?? "").isEmpty ? T("Alle Objekte") : o.siteName ?? "", day(o.doneAt ?? o.statusAt ?? o.createdAt) ?? ""].filter { !$0.isEmpty }.joined(separator: ", "))
                            .font(.pt(14, .medium)).foregroundStyle(Palette.soft).lineLimit(1)
                    }
                    Spacer(minLength: 0)
                }
                .padding(.horizontal, 16).padding(.vertical, 13).frame(maxWidth: .infinity, alignment: .leading)
                .cardGround(22).contentShape(Rectangle())
            }
            .buttonStyle(PressStyle())
            .accessibilityLabel(T("Ist da") + ": " + summary(o))
        }
    }

    // MARK: Schnell melden

    /// Die erste offene Bestellung der Leitung trägt die eine Haupttaste.
    private var mainOrder: String? { isLead ? shown.first { $0.status != "erledigt" }?.id : nil }

    /// Das Häufigste als vier weiße Felder zum Antippen, dann ist das Blatt schon gefüllt; darunter die eine Taste über die ganze Breite.
    /// Grau wie jede Haupttaste (`Palette.action`), nie blau (Stefan, 02.01.2027).
    private var quick: some View {
        VStack(spacing: 10) {
            HStack(spacing: 10) { pick(T("Müllbeutel")); pick(T("Handschuhe")) }
            HStack(spacing: 10) { pick(T("Toilettenpapier")); pick(T("Seife")) }
            Button { Haptics.tap(); start = Start(label: nil) } label: {
                Text(T("Etwas anderes")).font(.pt(17, .semibold)).foregroundStyle(mainOrder == nil ? Palette.keyGlyph : Palette.ink)
                    .frame(maxWidth: .infinity, minHeight: 48).background(mainOrder == nil ? Palette.key : AnyShapeStyle(Palette.fill), in: Capsule())
            }
            .buttonStyle(PressStyle()).padding(.top, 6)
        }
    }
    private func pick(_ label: String) -> some View {
        Button { Haptics.tap(); start = Start(label: label) } label: {
            HStack(spacing: 6) {
                Text(label).font(.pt(16, .semibold)).tracking(-0.2).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.8)
                Spacer(minLength: 0)
                Image(systemName: "plus").font(.mark(13, .bold)).foregroundStyle(Palette.faint)
            }
            .padding(.horizontal, 16).frame(maxWidth: .infinity, minHeight: 56).cardGround(20).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
    }

    // MARK: Karte

    private func order(_ o: MaterialOrderRow) -> some View {
        let lines = o.items ?? []
        let look = MaterialLook.of(o)
        let done = look == .done
        return VStack(alignment: .leading, spacing: 16) {
            // Der Stand steht zuerst da, in seiner Farbe: neu, dringend, bestellt, ist da.
            HStack(spacing: 7) {
                // Neu ist ein ruhiger Punkt, kein Funkeln: das gehört allein Nello.
                Image(systemName: look.symbol).font(.mark(look == .fresh ? 9 : 13, .bold))
                Text(look.label).font(.pt(15, .semibold)).lineLimit(1)
                Spacer(minLength: 8)
                // Wann es ankam. Wann gemeldet wurde, steht unten bei der Person.
                if done, let at = day(o.doneAt ?? o.statusAt) { Text(at).font(.pt(14, .medium)).foregroundStyle(Palette.soft).lineLimit(1) }
            }
            .foregroundStyle(look.ink)
            .accessibilityElement(children: .combine)
            HStack(alignment: .top, spacing: 14) {
                Image("i3d-putzmittel").resizable().scaledToFit().frame(width: 38, height: 38)
                    .frame(width: 56, height: 56)
                    .background(look == .ordered ? AnyShapeStyle(Palette.fill) : AnyShapeStyle(look.tone.opacity(0.14)), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                VStack(alignment: .leading, spacing: 9) {
                    ForEach(Array(lines.enumerated()), id: \.offset) { _, l in
                        VStack(alignment: .leading, spacing: 1) {
                            HStack(alignment: .firstTextBaseline, spacing: 10) {
                                Text(l.label ?? "").font(.pt(20, .heavy)).tracking(-0.4).foregroundStyle(Palette.ink).fixedSize(horizontal: false, vertical: true)
                                Spacer(minLength: 0)
                                Text("\((l.qty ?? "").isEmpty ? "1" : l.qty ?? "1") ×").font(.pt(17, .semibold)).foregroundStyle(Palette.soft).fixedSize()
                            }
                            // Die Notiz gehört zu diesem Posten und steht direkt darunter.
                            if let n = l.note, !n.isEmpty {
                                Text(n).font(.pt(15, .medium)).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
                            }
                        }
                        .accessibilityElement(children: .combine)
                    }
                }
                .frame(minHeight: 56, alignment: .center)
            }
            if let n = o.note, !n.isEmpty { Text(n).font(Typo.body).foregroundStyle(Palette.ink).fixedSize(horizontal: false, vertical: true) }
            MaterialTrack(step: look.step, look: look)
            HStack(spacing: 10) {
                if let site = o.siteName, !site.isEmpty { SitePhotoBadge(name: site, size: 34) }
                VStack(alignment: .leading, spacing: 1) {
                    // Objektnamen stehen in einer Zeile.
                    Text((o.siteName ?? "").isEmpty ? T("Alle Objekte") : o.siteName ?? "").font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1)
                    Text([o.userName.map { Who.shown($0, o.userEmail) }, day(o.createdAt)].compactMap { $0 }.joined(separator: ", ")).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(2).multilineTextAlignment(.leading)
                }
                Spacer(minLength: 8)
                if mine(o) {
                    Button { Haptics.tap(); taking = o } label: {
                        Text(T("Zurückziehen")).font(.pt(15, .semibold)).foregroundStyle(Palette.ink)
                            .padding(.horizontal, 16).frame(minHeight: 40).background(Palette.ink.opacity(0.07), in: Capsule()).fixedSize()
                    }
                    .buttonStyle(PressStyle())
                }
            }
            // Nur der nächste Schritt, nicht drei Knöpfe nebeneinander.
            if isLead, !done {
                let next = o.status == "bestellt" ? "erledigt" : "bestellt"
                Button { Haptics.tap(); setStatus(o, next) } label: {
                    Text(next == "erledigt" ? T("Ist da") : T("Als bestellt markieren")).font(Typo.strong).foregroundStyle(o.id == mainOrder ? Palette.keyGlyph : Palette.ink)
                        .frame(maxWidth: .infinity, minHeight: 48).background(o.id == mainOrder ? Palette.key : AnyShapeStyle(Palette.ink.opacity(0.07)), in: Capsule())
                }
                .buttonStyle(PressStyle())
            }
        }
        .padding(20).frame(maxWidth: .infinity, alignment: .leading)
        .modifier(MaterialGround(look: look))
        .contentShape(.contextMenuPreview, RoundedRectangle(cornerRadius: 26, style: .continuous))
        .contextMenu {
            Button { UIPasteboard.general.string = summary(o); Haptics.notify(.success) } label: { Label(T("Kopieren"), systemImage: "doc.on.doc") }
            if isLead {
                ForEach([("offen", T("Gemeldet")), ("bestellt", T("Bestellt")), ("erledigt", T("Ist da"))], id: \.0) { st in
                    if o.status != st.0 { Button(st.1) { setStatus(o, st.0) } }
                }
            }
            if mine(o) { Button(role: .destructive) { taking = o } label: { Label(T("Zurückziehen"), systemImage: "arrow.uturn.backward") } }
        }
    }

    /// Eigene Meldung, die noch niemand bestellt hat. Gilt auch für die Leitung: der Server erlaubt es genau so.
    private func mine(_ o: MaterialOrderRow) -> Bool {
        o.status == "offen" && !myMail.isEmpty && o.userEmail?.lowercased() == myMail
    }

    private func setStatus(_ o: MaterialOrderRow, _ s: String) {
        // Der Verlauf läuft sofort weiter; neu geladen wird erst, wenn die Bewegung fertig ist.
        if let i = items.firstIndex(where: { $0.id == o.id }) {
            let now = ISO8601DateFormatter().string(from: Date())
            withAnimation(.schifta) { items[i].status = s; items[i].statusAt = now; if s == "erledigt" { items[i].doneAt = now } }
        }
        Task {
            do {
                let _: Ok = try await state.api.request("PATCH", "api/materials", body: ["id": o.id, "action": "status", "status": s])
                if s == "erledigt" { Haptics.notify(.success); try? await Task.sleep(for: .milliseconds(1600)) }
                await load()
            } catch { state.notice = state.handle(error); await load() }
        }
    }
    private func cancel(_ o: MaterialOrderRow) {
        Task {
            do {
                let _: Ok = try await state.api.request("PATCH", "api/materials", body: ["id": o.id, "action": "cancel"])
                state.notice = T("Meldung zurückgezogen.")
                await load()
            } catch { state.notice = state.handle(error) }
        }
    }
    private func load() async {
        do {
            let r: MaterialResponse = try await state.api.get("api/materials")
            // Dringendes zuerst, dann Gemeldetes, Bestelltes, zuletzt was da ist; darin das Neueste oben.
            func rank(_ o: MaterialOrderRow) -> Int { o.status == "offen" ? (o.urgent == true ? 0 : 1) : o.status == "bestellt" ? 2 : 3 }
            items = (r.orders?.items ?? []).sorted { a, b in
                let ra = rank(a), rb = rank(b)
                return ra != rb ? ra < rb : (a.createdAt ?? "") > (b.createdAt ?? "")
            }
            failed = false
            // Von einer Nachricht hierher und die Meldung liegt schon im Verlauf: dort aufgeklappt zeigen (NoteTrail).
            if let id = NoteTrail.shared.takeRef(), let hit = items.first(where: { $0.id == id }), isOld(hit) {
                withAnimation(.schifta) { showHistory = true; openOld = id }
            }
        } catch { failed = !(error is CancellationError); state.handle(error) }
        loaded = true
    }
}

/// Wo die Bestellung steht: gemeldet, bestellt, da. Die Balken füllen sich nacheinander weich, der aktive Schritt steht
/// höher und kräftiger, und bei „Ist da" zeichnet sich ein Haken ohne Kreis davor (Stefan, 30.12.2026, 04:16).
/// Die Farbe kommt vom Stand: App-Farbe, gelb-orange bei Dringendem, grün wenn es da ist (02.01.2027).
private struct MaterialTrack: View {
    let step: Int
    var look: MaterialLook = .fresh
    @Environment(\.accessibilityReduceMotion) private var still
    /// Bis zu welchem Schritt gefüllt ist, und von wo die Bewegung losging.
    @State private var shown = -1
    @State private var from = -1
    @State private var tick: CGFloat = 0

    var body: some View {
        let tone = look.tone
        HStack(alignment: .top, spacing: 8) {
            ForEach(Array([T("Gemeldet"), T("Bestellt"), T("Ist da")].enumerated()), id: \.offset) { i, name in
                let now = i == step
                VStack(alignment: .leading, spacing: 8) {
                    ZStack {
                        Capsule().fill(Palette.ink.opacity(0.08))
                        Capsule().fill(tone).scaleEffect(x: i <= shown ? 1 : 0, y: 1, anchor: .leading)
                            .animation(still ? nil : .easeInOut(duration: 0.5).delay(Double(max(0, i - from - 1)) * 0.3), value: shown)
                    }
                    .frame(height: now ? 10 : 6)
                    .frame(height: 10)
                    HStack(spacing: 6) {
                        if i == 2 && step == 2 {
                            MaterialTick().trim(from: 0, to: tick)
                                .stroke(look.ink, style: StrokeStyle(lineWidth: 2.6, lineCap: .round, lineJoin: .round))
                                .frame(width: 15, height: 11)
                        }
                        Text(name).font(.pt(15, now ? .heavy : .medium))
                            .foregroundStyle(now ? (look == .ordered ? Palette.ink : look.ink) : Palette.soft).lineLimit(1).minimumScaleFactor(0.92)
                    }
                    .scaleEffect(now && shown == step ? 1.06 : 1, anchor: .leading)
                    .animation(still ? nil : .spring(response: 0.45, dampingFraction: 0.55).delay(0.4), value: shown)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
        }
        .onAppear { go() }
        .onChange(of: step) { _, _ in go() }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel([T("Gemeldet"), T("Bestellt"), T("Ist da")][min(2, max(0, step))])
    }

    private func go() {
        from = shown
        if step < 2 { tick = 0 }
        shown = step
        guard step == 2, tick < 1 else { return }
        if still { tick = 1 } else { withAnimation(.easeOut(duration: 0.4).delay(0.55)) { tick = 1 } }
    }
}

private struct MaterialTick: Shape {
    func path(in r: CGRect) -> Path {
        var p = Path()
        p.move(to: CGPoint(x: r.minX, y: r.minY + r.height * 0.55))
        p.addLine(to: CGPoint(x: r.minX + r.width * 0.36, y: r.maxY))
        p.addLine(to: CGPoint(x: r.maxX, y: r.minY))
        return p
    }
}

// MARK: - Material melden

struct MaterialNewSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    var first: String? = nil
    /// Notiz zum ersten Posten, schon ausgefüllt (Ansicht der Zustände, Szene 180).
    var firstNote = ""
    var onDone: () -> Void
    /// `note`: welche genau („die blauen, 60 l"). Gehört zu diesem Posten und wird nie ein eigener.
    private struct Line: Identifiable { let id = UUID(); var label: String; var n = 1; var note = "" }
    /// Liste je Objekt. "" = eine Liste für alles, was gewählt ist.
    @State private var lists: [String: [Line]] = [:]
    @State private var chosen: [String] = []
    /// Mehrere Objekte: überall dasselbe oder jedes mit eigener Liste.
    @State private var same = true
    @State private var tab = ""
    @State private var other = ""
    @State private var note = ""
    @State private var urgent = false
    @State private var hearing = false
    @State private var busy = false
    @State private var error: String?
    /// Gerade hat sich ein getippter Satz als Notiz an einen Posten gehängt: der Posten leuchtet kurz auf.
    @State private var hung: UUID?
    private struct Ok: Decodable {}

    private var isLead: Bool { state.lens == .admin }
    private var split: Bool { chosen.count > 1 && !same }
    private var key: String { split ? (chosen.contains(tab) ? tab : chosen[0]) : "" }
    private var lines: [Line] { lists[key] ?? [] }

    /// Was fast immer fehlt: antippen statt tippen.
    private var usual: [String] {
        [T("Allzweckreiniger"), T("Sanitärreiniger"), T("Müllbeutel"), T("Handschuhe"), T("Toilettenpapier"), T("Papierhandtücher"), T("Seife"), T("Mikrofasertücher")]
    }
    private var typed: String { other.trimmingCharacters(in: .whitespaces) }

    private func add(_ label: String) {
        var l = lines
        if let i = l.firstIndex(where: { $0.label.lowercased() == label.lowercased() }) { l[i].n += 1 } else { l.append(Line(label: label)) }
        lists[key] = l
    }

    /// „die blauen", „in Größe M", „mit Zugband": das ist kein neuer Artikel, sondern sagt, welcher gemeint ist (Stefan, 02.01.2027:
    /// „Müllbeutel auf 2 Stück, aber die blauen kam noch mal als ein Stück zurück"). Solche Sätze hängen sich an den letzten Posten.
    private static let noteStarts: Set<String> = ["die", "der", "das", "den", "dem", "diese", "dieser", "dieses", "in", "mit", "ohne", "nur", "bitte", "aber", "für", "fuer", "aus", "von", "größe", "groesse", "grösse",
                                                  "the", "with", "without", "only", "size"]
    private static let noteWords: Set<String> = ["blau", "blaue", "blauen", "rot", "rote", "roten", "gelb", "gelbe", "gelben", "grün", "grüne", "grünen", "schwarz", "schwarze", "schwarzen", "weiß", "weiße", "weißen", "grau", "graue", "grauen",
                                                 "groß", "große", "großen", "klein", "kleine", "kleinen", "dick", "dicke", "dicken", "dünn", "dünne", "dünnen", "stark", "starke", "starken"]
    private func looksLikeNote(_ part: String) -> Bool {
        let words = part.lowercased().split(separator: " ").map(String.init)
        guard let head = words.first, !lines.isEmpty, Int(head.replacingOccurrences(of: "x", with: "")) == nil else { return false }
        if MaterialNewSheet.noteStarts.contains(head) { return true }
        // Nur Farbe, Größe oder Stärke, ohne ein weiteres Wort: „blaue", „große".
        return words.count == 1 && MaterialNewSheet.noteWords.contains(head)
    }

    private func addTyped() {
        guard !typed.isEmpty else { return }
        Haptics.select()
        // Ein Satz reicht (Stefan, 26.12.2026): „3 Müllbeutel, Handschuhe und 2 Glasreiniger" wird zu drei Zeilen mit Menge.
        let parts = typed.replacingOccurrences(of: " und ", with: ",").replacingOccurrences(of: "\n", with: ",")
            .split(separator: ",").map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }
        withAnimation(.schifta) {
            for part in parts {
                let words = part.split(separator: " ", maxSplits: 1).map(String.init)
                if looksLikeNote(part) {
                    // Welche genau: an den Posten davor, nicht als neuer Posten.
                    var l = lines
                    let i = l.count - 1
                    l[i].note = String((l[i].note.isEmpty ? part : l[i].note + ", " + part).prefix(120))
                    lists[key] = l
                    hung = l[i].id
                } else if words.count == 2, let n = Int(words[0].replacingOccurrences(of: "x", with: "")), n > 0, n < 1000 {
                    add(words[1])
                    var l = lines
                    if let i = l.firstIndex(where: { $0.label.lowercased() == words[1].lowercased() }) { l[i].n += n - 1; lists[key] = l }
                } else {
                    add(part)
                }
            }
            other = ""
        }
        if let id = hung {
            Task { try? await Task.sleep(for: .milliseconds(1400)); if hung == id { withAnimation(.soft) { hung = nil } } }
        }
    }
    private func toggle(_ n: String) {
        if let i = chosen.firstIndex(of: n) { chosen.remove(at: i); lists[n] = nil } else { chosen.append(n); tab = n }
    }
    private func separate() {
        // Die gemeinsame Liste ist der Anfang für jedes Objekt.
        for n in chosen where (lists[n] ?? []).isEmpty { lists[n] = (lists[""] ?? []).map { Line(label: $0.label, n: $0.n, note: $0.note) } }
        same = false
        tab = chosen.first ?? ""
    }
    /// Mitarbeitende bestellen immer für ein Objekt, die Leitung auch für alle.
    private var placed: Bool { isLead || !chosen.isEmpty }
    private var filled: Bool {
        split ? chosen.contains { !(lists[$0] ?? []).isEmpty } || !typed.isEmpty : !lines.isEmpty || !typed.isEmpty
    }

    private var siteNames: [String] { state.sites.map(\.name).filter { !$0.isEmpty } }
    private func label(_ text: String) -> some View {
        Text(text).font(.pt(15, .semibold)).foregroundStyle(Palette.soft).frame(maxWidth: .infinity, alignment: .leading)
    }
    /// Wer die Meldung bekommt: die Leitung, sonst gehört sie dir selbst.
    private var receiver: String {
        state.lens == .admin ? T("Du siehst sie unter Material und kannst sie bestellen.") : T("Geht direkt an deine Leitung, du bekommst Bescheid, sobald bestellt ist.")
    }

    var body: some View {
        FormSheet(title: "", button: T("Absenden"), ready: filled && placed, busy: busy, error: error, quiet: hearing, go: send) {
            NelloFill(topic: "material", ask: T("Was fehlt?"), hint: T("Zwei Flaschen Glasreiniger und Müllbeutel für die Praxis, dringend"), live: $hearing,
                      // Die Leitung darf für alle Objekte bestellen: dann fragt Nello nicht nach.
                      known: { chosen.isEmpty ? (isLead ? ["siteName": T("Alle Objekte")] : [:]) : ["siteName": chosen[0]] }) { f in
                if let n = f.words("siteName"), siteNames.contains(n) { if !chosen.contains(n) { chosen = [n] } }
                if f.yes("urgent") == true { urgent = true }
                if let items = f["items"] as? [[String: Any]] {
                    lists[key] = items.compactMap { i in
                        guard let l = i["label"] as? String, !l.isEmpty else { return nil }
                        let parts = (i["qty"] as? String ?? "").split(separator: " ", maxSplits: 1).map(String.init)
                        let unit = parts.count > 1 ? parts[1] : ""
                        // Die Einheit („Flaschen") ist die Notiz zum Posten, nicht Teil des Namens.
                        let said = [i["note"] as? String ?? "", unit].filter { !$0.isEmpty }.joined(separator: ", ")
                        return Line(label: l, n: max(1, parts.first.flatMap { Int($0) } ?? 1), note: String(said.prefix(120)))
                    }
                }
            }
            VStack(alignment: .leading, spacing: 10) {
                label(T("Für welches Objekt?"))
                if siteNames.isEmpty, !isLead {
                    Text(T("Es gibt noch kein Objekt. Deine Leitung legt zuerst eins an.")).font(Typo.body).foregroundStyle(Palette.ink).frame(maxWidth: .infinity, alignment: .leading)
                } else {
                    WrapRow(spacing: 9) {
                        if isLead { PickChip(T("Alle Objekte"), on: chosen.isEmpty) { chosen = [] } }
                        ForEach(siteNames, id: \.self) { n in
                            PickChip(title: n, on: chosen.contains(n), go: { toggle(n) }) { SitePhotoBadge(name: n, size: 26).padding(.leading, -6) }
                        }
                    }
                }
                if chosen.count > 1 {
                    HStack(spacing: 9) {
                        PickChip(T("Überall dasselbe"), on: same) { same = true }
                        PickChip(T("Jedes anders"), on: !same) { if same { separate() } }
                    }
                    .padding(.top, 4)
                }
            }
            VStack(alignment: .leading, spacing: 10) {
                if split {
                    label(T("Liste für"))
                    WrapRow(spacing: 9) {
                        ForEach(chosen, id: \.self) { n in
                            let count = (lists[n] ?? []).count
                            PickChip(count > 0 ? "\(n) (\(count))" : n, on: key == n) { tab = n }
                        }
                    }
                    .padding(.bottom, 6)
                }
                label(T("Was fehlt?"))
                if !lines.isEmpty {
                    // Jeder gewählte Begriff ist eine eigene Karte: oben Name und Menge, darunter sein Notizfeld.
                    VStack(spacing: 8) { ForEach(lines) { l in row(l) } }
                        .transition(.opacity.combined(with: .scale(scale: 0.97)))
                }
                WrapRow(spacing: 9) {
                    ForEach(usual.filter { u in !lines.contains { $0.label == u } }, id: \.self) { u in
                        PickChip(title: u, on: false, go: { add(u) }) {
                            Image(systemName: "plus").font(.mark(12, .bold)).foregroundStyle(Palette.faint)
                        }
                    }
                }
            }
            VStack(alignment: .leading, spacing: 10) {
                label(T("Wie eilig?"))
                HStack(spacing: 9) {
                    PickChip(T("Normal"), on: !urgent) { urgent = false }
                    PickChip(title: T("Dringend"), on: urgent, go: { urgent = true }) {
                        Image(systemName: "exclamationmark.triangle.fill").font(.mark(13, .bold)).foregroundStyle(MaterialLook.amber)
                    }
                }
            }
            VStack(alignment: .leading, spacing: 10) {
                // Für wirklich andere Dinge, die oben nicht stehen. Zwei Zeilen hoch und wächst beim Schreiben mit (Stefan, 30.12.2026, 03:37).
                label(T("Etwas anderes?"))
                HStack(alignment: .bottom, spacing: 8) {
                    TextField(T("Schreib, was sonst fehlt: 3 Schwämme, Glasreiniger"), text: $other, axis: .vertical).lineLimit(2...8).fieldStyle()
                    if !typed.isEmpty {
                        Button(action: addTyped) {
                            Image(systemName: "plus").font(.mark(18, .bold)).foregroundStyle(Palette.ink).frame(width: 52, height: 52).background(Palette.fill, in: Circle())
                        }
                        .buttonStyle(PressStyle()).accessibilityLabel(T("Hinzufügen"))
                    }
                }
                TextField(isLead ? T("Notiz") : T("Notiz für die Leitung"), text: $note, axis: .vertical).lineLimit(2...8).fieldStyle()
            }
            Text(receiver).font(.pt(14, .medium)).foregroundStyle(Palette.soft).frame(maxWidth: .infinity, alignment: .leading)
        }
        .onAppear {
            if let first, lines.isEmpty {
                add(first)
                if !firstNote.isEmpty, var l = lists[key], !l.isEmpty { l[0].note = firstNote; lists[key] = l }
            }
            // Vorbelegt: wo du gerade arbeitest, sonst das einzige.
            if chosen.isEmpty {
                if let l = state.activeShift?.label?.lowercased(), let here = siteNames.first(where: { $0.lowercased() == l }) { chosen = [here] }
                else if siteNames.count == 1, !isLead { chosen = siteNames }
            }
        }
    }

    private func change(_ id: UUID, _ by: Int) {
        var l = lines
        guard let i = l.firstIndex(where: { $0.id == id }) else { return }
        if l[i].n + by < 1 { l.remove(at: i) } else { l[i].n += by }
        lists[key] = l
    }
    /// Die Notiz eines Postens, höchstens 120 Zeichen (so viel nimmt der Server).
    private func noteOf(_ id: UUID) -> Binding<String> {
        Binding(get: { lines.first { $0.id == id }?.note ?? "" },
                set: { new in
                    var l = lines
                    guard let i = l.firstIndex(where: { $0.id == id }) else { return }
                    l[i].note = String(new.prefix(120))
                    lists[key] = l
                })
    }
    private func row(_ l: Line) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 6) {
                Text(l.label).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(2)
                Spacer(minLength: 10)
                step(l.n > 1 ? "minus" : "trash", T("Weniger")) { change(l.id, -1) }
                Text("\(l.n)").font(.pt(19, .heavy)).foregroundStyle(Palette.ink).frame(minWidth: 30).contentTransition(.numericText())
                step("plus", T("Mehr")) { change(l.id, 1) }
            }
            .padding(.leading, 6)
            // Unter dem gewählten Begriff: welche genau. Gehört zu diesem Posten (Stefan, 02.01.2027).
            TextField(T("Welche genau? Zum Beispiel die blauen, 60 l"), text: noteOf(l.id), axis: .vertical)
                .lineLimit(1...3)
                .font(.pt(15, .medium)).foregroundStyle(Palette.ink).tint(Palette.calm)
                .padding(.horizontal, 14).padding(.vertical, 11)
                .background(Palette.lift, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                .accessibilityLabel(T("Notiz zu %@", l.label))
        }
        .padding(12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background {
            RoundedRectangle(cornerRadius: 22, style: .continuous).fill(Palette.surface)
                .overlay { RoundedRectangle(cornerRadius: 22, style: .continuous).fill(Palette.picked).opacity(hung == l.id ? 1 : 0) }
                .overlay { RoundedRectangle(cornerRadius: 22, style: .continuous).strokeBorder(Palette.edge, lineWidth: 0.8) }
        }
    }
    private func step(_ symbol: String, _ label: String, _ go: @escaping () -> Void) -> some View {
        Button { Haptics.select(); withAnimation(.schifta) { go() } } label: {
            Image(systemName: symbol).font(.mark(15, .bold)).foregroundStyle(Palette.ink).frame(width: 44, height: 44).background(Palette.fill, in: Circle())
        }
        .buttonStyle(PressStyle()).accessibilityLabel(label)
    }

    private func send() {
        guard !busy else { return }
        // Was noch im Feld steht, wird genauso gelesen wie über das Plus: „3 Müllbeutel, Handschuhe" sind zwei Zeilen mit Menge.
        addTyped()
        busy = true; error = nil
        func items(_ l: [Line]) -> [[String: String]] {
            l.map { line in
                let note = line.note.trimmingCharacters(in: .whitespacesAndNewlines)
                return note.isEmpty ? ["label": line.label, "qty": "\(line.n)"] : ["label": line.label, "qty": "\(line.n)", "note": note]
            }
        }
        let targets: [String] = chosen.isEmpty ? [""] : chosen
        let orders: [[String: Any]] = targets.map { n in ["siteName": n, "items": items(split ? lists[n] ?? [] : lines)] }
        let body: [String: Any] = ["orders": orders, "note": note, "category": "material", "urgent": urgent]
        Task {
            defer { busy = false }
            do {
                let _: Ok = try await state.api.request("POST", "api/materials", body: body)
                Haptics.notify(.success)
                onDone(); dismiss()
            } catch { self.error = state.handle(error) }
        }
    }
}
