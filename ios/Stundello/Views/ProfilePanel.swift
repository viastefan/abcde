import SwiftUI

/// Dein Profil (Stefan, 15.12.2026): Ein Tipp auf dein Bild oder deinen Namen öffnet ein
/// Blatt mit allen eigenen Daten. Weiter hochgezogen wird es zur ganzen Seite, dann steht
/// links oben „Zurück". Alles ist direkt bearbeitbar und speichert beim Verlassen eines
/// Felds. Server: `GET/PATCH api/profile`; Vertragliches ändert nur, wer die Firma führt.
struct ProfilePanel: View {
    @EnvironmentObject private var state: AppState

    private enum Stop { case closed, half, full }

    @State private var stop: Stop = .closed
    @State private var drag: CGFloat = 0
    @State private var overPull: CGFloat = 0

    var body: some View {
        GeometryReader { outer in
            let top = outer.safeAreaInsets.top
            let height = outer.size.height + top + outer.safeAreaInsets.bottom
            let y = position(height)
            // 0 = halb offen, 1 = ganze Seite.
            let full = max(0, min(1, 1 - y / max(1, rest(.half, height))))
            let shown = max(0, min(1, (height - y) / max(1, height - rest(.half, height))))

            ZStack(alignment: .top) {
                if state.profileOpen {
                    Color.black.opacity(0.32 * shown)
                        .onTapGesture { close() }
                        .accessibilityHidden(true)
                    VStack(spacing: 0) {
                        head(full: full, top: top)
                            .contentShape(Rectangle())
                            .gesture(pull(height))
                        ProfileContent(locked: stop != .full, bottom: outer.safeAreaInsets.bottom, expand: { go(.full) }, overPull: $overPull) {
                            go(.half)
                        }
                        .simultaneousGesture(pull(height), isEnabled: stop != .full)
                    }
                    .frame(width: outer.size.width, height: height, alignment: .top)
                    .background(Palette.paper)
                    .clipShape(UnevenRoundedRectangle(topLeadingRadius: 40 * (1 - full), topTrailingRadius: 40 * (1 - full), style: .continuous))
                    .shadow(color: .black.opacity(0.14 * (1 - full)), radius: 30, y: -6)
                    .offset(y: y)
                }
            }
            .frame(width: outer.size.width, height: height, alignment: .top)
            .offset(y: -top)
        }
        .allowsHitTesting(state.profileOpen)
        .onChange(of: state.profileOpen) { _, open in
            guard open, stop == .closed else { return }
            // Erst unten anlegen, dann hochfahren.
            DispatchQueue.main.async { go(.half) }
        }
        // War der Wunsch schon da, bevor diese Seite stand: sonst läge unsichtbar eine Fläche über der App, die jeden Tipp schluckt.
        .onAppear { if state.profileOpen, stop == .closed { DispatchQueue.main.async { go(.half) } } }
    }

    // MARK: Bewegung

    private func rest(_ s: Stop, _ height: CGFloat) -> CGFloat {
        switch s {
        case .full: return 0
        case .half: return height * 0.36
        case .closed: return height
        }
    }

    private func position(_ height: CGFloat) -> CGFloat {
        let raw = rest(stop, height) + drag
        return raw < 0 ? raw * 0.15 : raw
    }

    private func go(_ next: Stop) {
        if next != stop { Haptics.tap() }
        withAnimation(.spring(response: 0.42, dampingFraction: 0.86)) { stop = next; drag = 0 }
    }

    private func close() {
        UIApplication.shared.sendAction(#selector(UIResponder.resignFirstResponder), to: nil, from: nil, for: nil)
        go(.closed)
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.34) { if stop == .closed { state.profileOpen = false } }
    }

    private func pull(_ height: CGFloat) -> some Gesture {
        DragGesture(minimumDistance: 8, coordinateSpace: .global)
            .onChanged { v in drag = v.translation.height }
            .onEnded { v in
                let end = rest(stop, height) + v.predictedEndTranslation.height
                let options: [(Stop, CGFloat)] = [(.full, 0), (.half, rest(.half, height)), (.closed, height)]
                let best = options.min { abs($0.1 - end) < abs($1.1 - end) }?.0 ?? .half
                if best == .closed { close() } else { go(best) }
            }
    }

    // MARK: Kopf

    private func head(full: CGFloat, top: CGFloat) -> some View {
        VStack(spacing: 0) {
            Capsule(style: .circular).fill(Palette.ink.opacity(0.18)).frame(width: 36, height: 4)
                .opacity(1 - full)
                .padding(.top, 10)
            ZStack {
                HStack {
                    Button { close() } label: {
                        HeadDisc("chevron.left")
                    }
                    .buttonStyle(PressStyle()).accessibilityLabel(T("Zurück"))
                    .opacity(Double(max(0, full * 3 - 2))).allowsHitTesting(full > 0.9)
                    Spacer()
                    Button { close() } label: {
                        HeadDisc("xmark")
                    }
                    .buttonStyle(PressStyle()).accessibilityLabel(T("Schließen"))
                    .opacity(Double(max(0, 1 - full * 3))).allowsHitTesting(full < 0.3)
                }
                Text(T("Dein Profil")).font(.pt(18, .heavy)).tracking(-0.3).foregroundStyle(Palette.ink)
                    .opacity(Double(max(0, full * 2 - 1)))
            }
            .padding(.horizontal, Metrics.pagePadding)
            .padding(.top, 5 + (top - 10) * full)
            .padding(.bottom, 8)
        }
        .accessibilityAction(.escape) { close() }
    }
}

/// Ins eigene Profil, egal von wo (I17): auf den Seiten der App das Blatt wie immer, aus einem offenen Fenster heraus als Fenster darüber.
@MainActor enum OwnProfile {
    static func open(_ state: AppState) {
        guard let top = LeaveApp.top(), top.presentingViewController != nil else { state.profileOpen = true; return }
        let page = OwnProfileSheet().environmentObject(state).environmentObject(L10n.shared).tint(Palette.primary)
        let host = UIHostingController(rootView: page)
        host.modalPresentationStyle = .pageSheet
        if let sheet = host.sheetPresentationController { sheet.prefersGrabberVisible = true; sheet.preferredCornerRadius = 34 }
        top.present(host, animated: true)
    }
}

/// Dasselbe Profil als Fenster über einem anderen Fenster.
private struct OwnProfileSheet: View {
    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 12) {
                Text(T("Dein Profil")).sheetTitle()
                Spacer(minLength: 8)
                Button { Haptics.tap(); LeaveApp.top()?.dismiss(animated: true) } label: { HeadDisc("xmark") }
                    .buttonStyle(PressStyle()).accessibilityLabel(T("Schließen"))
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 26).padding(.bottom, 6)
            ProfileContent(locked: false, bottom: 0, expand: {}, overPull: .constant(0)) {}
        }
        .background(Palette.paper.ignoresSafeArea())
    }
}

// MARK: - Inhalt

struct ProfileData: Decodable, Equatable {
    var name: String?
    /// Solange der Name fest ist: ab wann er wieder änderbar ist (alle zwei Wochen, Stefan, 31.12.2026, 11:14).
    var nameOpensAt: String?
    var email: String?
    var avatarUrl: String?
    var phone: String?
    var street: String?
    var zip: String?
    var city: String?
    var emergencyName: String?
    var emergencyPhone: String?
    var about: String?
    var startDate: String?
    var weeklyHours: Double?
    var vacationDays: Int?
    var qualifications: [String]?
    var hourlyRate: Double?
    /// Farbwelt der Karte; "" = nicht gewählt, nil = der Server kennt das Feld noch nicht.
    var cardLook: String?
}

private struct ProfileContent: View {
    private enum Field: Hashable { case name, about, phone, street, zip, city, emergencyName, emergencyPhone, hours }
    private enum Place: String, Identifiable { case hours, absences, earnings, documents, devices, learn, card; var id: String { rawValue } }
    private struct Envelope: Decodable { var me: ProfileData? }

    @EnvironmentObject private var state: AppState
    let locked: Bool
    let bottom: CGFloat
    let expand: () -> Void
    @Binding var overPull: CGFloat
    let collapse: () -> Void

    @State private var saved = ProfileData()
    @State private var text: [Field: String] = [:]
    @State private var start: Date?
    @State private var loaded = false
    /// Nichts da, auch nicht vom letzten Mal: dann nie leere Felder zeigen, als wäre nichts eingetragen.
    @State private var failed = false
    @State private var error: (Field?, String)?
    @State private var tick: Field?
    @State private var facing = false
    /// Zählt hoch, wenn Foto oder Name gespeichert sind: dann lädt die Profilkarte neu.
    @State private var cardTick = 0
    @State private var place: Place?
    @State private var open: Part?
    @State private var preview = false
    @State private var cardHeight: CGFloat = 430
    @AppStorage("karte-farbe") private var lookName = ""
    @FocusState private var focus: Field?

    private var leads: Bool { state.me?.role == "lead" }

    var body: some View {
        ScrollViewReader { proxy in
            page.onChange(of: focus) { _, f in
                // Feld über die Tastatur holen.
                guard let f else { return }
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.38) { withAnimation(.schifta) { proxy.scrollTo(f, anchor: .center) } }
            }
        }
    }

    private var page: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                identity
                // Vier Zeilen statt vier langer Formulare (Stefan, 26.12.2026, 13:17: „alles moderner, neuartiger"): jede zeigt, was drinsteht,
                // und klappt beim Antippen auf. So passt das ganze Profil auf einen Blick, und nichts fällt weg.
                if failed { LoadFailed { failed = false; Task { await load() } }.padding(.vertical, 24) } else {
                    VStack(spacing: 0) {
                        fold(.me, "person.text.rectangle", T("Name und über dich"), saved.about ?? "") { aboutFields }
                        fold(.contact, "phone", T("Kontakt"), [saved.phone ?? "", state.me?.email ?? saved.email ?? ""].first { !$0.isEmpty } ?? "") {
                            phoneRow(.phone)
                            fixed(T("E-Mail"), state.me?.email ?? saved.email ?? "")
                        }
                        fold(.address, "house", T("Anschrift"), addressLine) {
                            row(.street, T("Straße"), T("Straße und Hausnummer"), .default, .fullStreetAddress)
                            HStack(alignment: .top, spacing: 10) {
                                row(.zip, T("PLZ"), "", .numberPad, .postalCode).frame(width: 112)
                                row(.city, T("Ort"), "", .default, .addressCity)
                            }
                        }
                        fold(.emergency, "cross.case", T("Im Notfall"), [saved.emergencyName ?? "", saved.emergencyPhone ?? ""].filter { !$0.isEmpty }.joined(separator: ", ")) {
                            row(.emergencyName, T("Wen rufen wir an?"), T("Name"), .default, .name)
                            phoneRow(.emergencyPhone)
                        }
                        if hasWork { fold(.work, "clock", T("Arbeit"), workLine) { workFields } }
                    }
                    .padding(.vertical, 6)
                    .cardGround(28).environment(\.onCard, true)
                }
                // Meine Firmen: wo ich dabei bin, welche gewählt ist, und wie eine dazukommt (Workplaces.swift).
                WorkplacesSection()
                if state.lens != .client { links }
                if let e = error, e.0 == nil, !e.1.isEmpty { Text(e.1).font(Typo.strong).foregroundStyle(Palette.danger).fixedSize(horizontal: false, vertical: true) }
            }
            .padding(.horizontal, Metrics.pagePadding)
            .padding(.top, 14)
            .padding(.bottom, 40 + bottom)
            .opacity(loaded || failed ? 1 : 0.55)
        }
        // Oben läuft der Inhalt weich unter den Kopf, statt hart abgeschnitten zu werden.
        .mask { VStack(spacing: 0) { LinearGradient(colors: [.black.opacity(0), .black], startPoint: .top, endPoint: .bottom).frame(height: 12); Color.black } }
        .scrollDisabled(locked)
        .scrollDismissesKeyboard(.interactively)
        .onScrollGeometryChange(for: CGFloat.self, of: { $0.contentOffset.y + $0.contentInsets.top }) { _, v in overPull = min(0, v) }
        .onScrollPhaseChange { old, new in
            // Ganz oben weiter nach unten ziehen klappt die Seite wieder auf halb.
            if old == .interacting, new != .interacting, overPull < -70 { collapse() }
        }
        .onChange(of: focus) { old, new in
            if new != nil, locked { expand() }
            if let old, old != new { save(old) }
        }
        // Foto, Avatar oder Anfangsbuchstaben (Stefan, 26.12.2026, 13:52).
        .sheet(isPresented: $facing, onDismiss: { cardTick += 1 }) { FaceSheet().fittedSheet() }
        .task { await load() }
        .onDisappear { if let f = focus { save(f) } }
        .sheet(item: $place) { p in
            NavigationStack {
                Group {
                    switch p {
                    case .hours: TimesheetView()
                    case .absences: AbsencesView()
                    case .earnings: EarningsView()
                    case .documents: DocumentsNativeView()
                    case .devices: DevicesNativeView()
                    case .learn: LearnNativeView()
                    case .card: MarketView(opensCard: true)
                    }
                }
                .toolbar {
                    HeadItem(.topBarTrailing) {
                        Button { place = nil } label: { HeadIcon("xmark") }
                            .accessibilityLabel(T("Schließen"))
                    }
                }
            }
            .schiftaSheet()
        }
        .toolbar {
            ToolbarItemGroup(placement: .keyboard) {
                Spacer()
                Button(T("Fertig")) { focus = nil }.font(Typo.strong)
            }
        }
    }

    // MARK: Teile

    private enum Part: String { case me, contact, address, emergency, work }

    /// Kopf (Stefan, 26.12.2026, 12:38: „Bild nicht so groß, eher rund oben links, daneben die Daten"): rundes Foto, Name und Rolle daneben,
    /// darunter, wie vollständig das Profil ist. Ein Tipp auf das Foto ändert es; so, wie andere die Karte sehen, öffnet sie die Taste.
    private var identity: some View {
        let who = state.me?.name ?? state.me?.email ?? ""
        let full = filled
        return VStack(alignment: .leading, spacing: 10) {
            // Eine echte Karte statt einer Zeile (Stefan, 26.12.2026, 23:50): umdrehen zeigt den Code zum Archiv.
            IdentityCard(name: who, role: role, company: state.company?.company?.name ?? "", tarif: state.lens == .client ? nil : state.company?.company?.mine) { facing = true }
            // Die Reihe zur Wahl des Hintergrunds ist raus (Stefan, 31.12.2026, 01:09). Die Karte behält ihre Farbwelt.
            // Statt eines Balkens steht da, was als Nächstes fehlt; ein Tipp öffnet genau diese Stelle (Stefan, 26.12.2026, 22:51).
            if loaded, !failed, full < 5, let next = missing.first {
                Button { Haptics.tap(); if let p = next.part { withAnimation(.schifta) { open = p } } else { facing = true } } label: {
                    HStack(spacing: 12) {
                        ZStack {
                            Circle().stroke(Palette.ink.opacity(0.08), lineWidth: 3.5)
                            Circle().trim(from: 0, to: CGFloat(full) / 5).stroke(Palette.calm, style: StrokeStyle(lineWidth: 3.5, lineCap: .round)).rotationEffect(.degrees(-90))
                            Text("\(full)").font(.fixed(15, .bold)).monospacedDigit()
                        }
                        .frame(width: 38, height: 38).animation(.schifta, value: full)
                        VStack(alignment: .leading, spacing: 0) {
                            Text(T("%@ ergänzen", next.name)).font(.pt(16, .semibold)).lineLimit(1).contentTransition(.opacity)
                            Text(missing.count == 1 ? T("Dann ist dein Profil fertig") : T("Noch %d Angaben fehlen", missing.count)).font(.pt(14, .medium)).foregroundStyle(Palette.soft).lineLimit(2).multilineTextAlignment(.leading)
                        }
                        Spacer(minLength: 0)
                    }
                    .padding(.leading, 16).padding(.trailing, 16).padding(.vertical, 13).cardGround(24).contentShape(Rectangle())
                }
                .buttonStyle(PressStyle()).transition(.opacity)
                .accessibilityLabel(T("%d von 5 Angaben fertig", full) + ", " + T("%@ ergänzen", next.name))
            }
            // Alles, was an der Karte liegt: Verträge, Stundenzettel, Belehrungen, dazu ein Foto vom Papier (M1).
            if state.lens != .client, state.company?.company?.id != nil { ProofsRow() }
            HStack(spacing: 8) {
                key("eye", T("Vorschau")) { preview = true }.accessibilityHint(T("So sehen dich andere"))
                if state.marketOn, state.lens != .client, !state.isFree, !state.needsWay { key("storefront", T("Marktplatz")) { place = .card } }
            }
        }
        .foregroundStyle(Palette.ink)
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.bottom, 2)
        .sheet(isPresented: $preview) {
            // Das Fenster ist genau so hoch wie sein Inhalt: vorher blieb unten die halbe Fläche leer (Stefan, 26.12.2026, 22:41).
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    Text(T("So sehen dich andere")).sheetTitle()
                    ProfileCard(name: who, reload: cardTick) { _ in
                        // So sieht es bei den anderen aus; hier in der Vorschau führt die Taste nirgendwohin.
                        ProfileCardKey(symbol: "bubble.left", title: T("Nachricht")).opacity(0.55).allowsHitTesting(false).accessibilityHidden(true)
                    }
                }
                .padding(.horizontal, Metrics.pagePadding).padding(.top, 14).padding(.bottom, 24)
                .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { cardHeight = $0 }
            }
            .scrollBounceBehavior(.basedOnSize)
            .sheetGround().presentationDetents([.height(cardHeight + Metrics.gripSpace)]).schiftaSheet()
        }
    }

    private func key(_ symbol: String, _ title: String, _ run: @escaping () -> Void) -> some View {
        Button { Haptics.tap(); run() } label: {
            HStack(spacing: 7) { Image(systemName: symbol).font(.mark(13, .semibold)); Text(title).font(.pt(15, .semibold)).lineLimit(1).minimumScaleFactor(0.85) }
                .frame(maxWidth: .infinity).frame(height: 46).background(Palette.surface, in: Capsule()).contentShape(Capsule())
        }
        .buttonStyle(PressStyle())
    }

    /// Was von den fünf Teilen noch fehlt: Foto, Telefon, Anschrift, Notfall, ein Satz. `part` ist die Zeile, die sich dafür öffnet.
    private var missing: [(name: String, part: Part?)] {
        func has(_ s: String?) -> Bool { !(s ?? "").isEmpty }
        var out: [(name: String, part: Part?)] = []
        if !has(state.me?.avatarUrl) { out.append((T("Foto"), nil)) }
        if !has(saved.phone) { out.append((T("Telefon"), .contact)) }
        if !has(saved.street) || !has(saved.city) { out.append((T("Anschrift"), .address)) }
        if !has(saved.emergencyPhone) { out.append((T("Notfallkontakt"), .emergency)) }
        if !has(saved.about) { out.append((T("Ein Satz über dich"), .me)) }
        return out
    }
    private var filled: Int { 5 - missing.count }
    private var addressLine: String { [saved.street ?? "", [saved.zip ?? "", saved.city ?? ""].filter { !$0.isEmpty }.joined(separator: " ")].filter { !$0.isEmpty }.joined(separator: ", ") }
    private var workLine: String {
        [Fmt.date(fromDayKey: saved.startDate).map { T("seit %@", Fmt.date($0)) }, saved.weeklyHours.map { T("%@ Std. pro Woche", number($0)) }].compactMap { $0 }.joined(separator: ", ")
    }
    private var hasWork: Bool { leads || saved.startDate != nil || saved.weeklyHours != nil || saved.vacationDays != nil || saved.hourlyRate != nil || !(saved.qualifications ?? []).isEmpty }

    /// Wie weit ein Abschnitt ausgefüllt ist, 0 bis 1.
    private func fill(_ p: Part) -> CGFloat {
        func has(_ s: String?) -> Bool { !(s ?? "").trimmingCharacters(in: .whitespaces).isEmpty }
        let marks: [Bool]
        switch p {
        case .me: marks = [has(saved.name ?? state.me?.name), has(saved.about)]
        case .contact: marks = [has(saved.email ?? state.me?.email), has(saved.phone)]
        case .address: marks = [has(saved.street), has(saved.zip), has(saved.city)]
        case .emergency: marks = [has(saved.emergencyName), has(saved.emergencyPhone)]
        case .work: marks = [saved.startDate != nil, saved.weeklyHours != nil]
        }
        return marks.isEmpty ? 0 : CGFloat(marks.filter { $0 }.count) / CGFloat(marks.count)
    }

    /// Eine Zeile, die sich zu ihren Feldern öffnet. Fehlt etwas, sagt sie es.
    /// Zeichen und Schrift sind dieselben wie in den Zeilen von „Mehr" (`RowLabel`): Linien-Zeichen des Systems in 18, Titel in `Typo.row`,
    /// darunter der Wert in `Typo.rowSmall` (Stefan, 02.01.2027: „Profil: gleiche Zeichen und Schrift wie bei Mehr").
    private func fold<C: View>(_ p: Part, _ symbol: String, _ title: String, _ line: String, @ViewBuilder _ content: () -> C) -> some View {
        let on = open == p
        return VStack(alignment: .leading, spacing: 0) {
            Button {
                Haptics.tap()
                // Verlässt das Feld; gespeichert wird dabei genau einmal (onChange unten).
                if focus != nil { focus = nil }
                if locked { expand() }
                withAnimation(.schifta) { open = on ? nil : p }
            } label: {
                HStack(spacing: 10) {
                    // Ohne graue Kachel, wie die Zeilen in „Mehr" (Stefan, 26.12.2026, 22:43).
                    Image(systemName: RowLabel.line(symbol: symbol, image: nil)).font(.mark(18, .regular))
                        .foregroundStyle(Palette.ink).frame(width: 27, height: 27).accessibilityHidden(true)
                    VStack(alignment: .leading, spacing: 1) {
                        Text(title).font(Typo.row).foregroundStyle(Palette.ink)
                        // Leer steht nichts darunter: wie voll der Abschnitt ist, zeigt der Kreis rechts (Stefan, 31.12.2026, 05:24).
                        if !on, !line.isEmpty { Text(line).font(Typo.rowSmall).foregroundStyle(Palette.soft).truncationMode(.tail) }
                    }
                    .lineLimit(1)
                    Spacer(minLength: 6)
                    // Statt des Pfeils ein kleiner Kreis wie oben: wie weit der Abschnitt ausgefüllt ist.
                    let share = fill(p)
                    ZStack {
                        Circle().stroke(Palette.ink.opacity(0.08), lineWidth: 2.6)
                        Circle().trim(from: 0, to: share).stroke(Palette.calm, style: StrokeStyle(lineWidth: 2.6, lineCap: .round)).rotationEffect(.degrees(-90))
                    }
                    .frame(width: 22, height: 22).animation(.schifta, value: share)
                    .accessibilityLabel(T("%d Prozent ausgefüllt", Int((share * 100).rounded())))
                }
                .padding(.horizontal, 16).padding(.vertical, 10).frame(minHeight: 58).contentShape(Rectangle())
            }
            .buttonStyle(PressStyle()).accessibilityAddTraits(on ? .isSelected : [])
            if on { VStack(alignment: .leading, spacing: 10) { content() }.padding(.horizontal, 14).padding(.top, 4).padding(.bottom, 14).transition(.opacity) }
        }
        .clipped()
    }

    /// Ein Feld: eigene ruhige Fläche, oben klein, was hineingehört.
    private func box<C: View>(@ViewBuilder _ content: () -> C) -> some View {
        content().padding(.horizontal, 15).padding(.vertical, 10).frame(maxWidth: .infinity, alignment: .leading)
            .background(Palette.fill, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
    }

    @ViewBuilder private var aboutFields: some View {
        if let d = ISODate.parse(saved.nameOpensAt), d > Date() {
            fixed(T("Name"), saved.name ?? "")
            Text(T("Ab %@ kannst du deinen Namen wieder ändern.", Fmt.dayShort(d))).font(Typo.small).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
        } else {
            row(.name, T("Name"), T("Dein Name"), .default, .name)
            if focus == .name { Text(T("Danach erst wieder in zwei Wochen änderbar.")).font(Typo.small).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true).transition(.opacity) }
        }
        box {
            VStack(alignment: .leading, spacing: 2) {
                Text(T("Über dich")).font(.pt(14, .medium)).foregroundStyle(Palette.soft)
                HStack(spacing: 8) {
                    TextField(T("Ein Satz über dich"), text: bind(.about), axis: .vertical).lineLimit(2...8)
                        .font(.pt(17, .medium)).foregroundStyle(Palette.ink)
                        .submitLabel(.done).focused($focus, equals: .about)
                        .onChange(of: text[.about] ?? "") { _, v in
                            if v.count > 140 { text[.about] = String(v.prefix(140)) }
                            if v.contains("\n") { text[.about] = v.replacingOccurrences(of: "\n", with: ""); focus = nil }
                        }
                    mark(.about)
                }
            }
        }
        .id(Field.about)
        // Ging das Speichern hier schief, stand das bisher nirgends.
        if let e = error, e.0 == .about { Text(e.1).font(.pt(15, .semibold)).foregroundStyle(Palette.danger).fixedSize(horizontal: false, vertical: true) }
        Text(T("Das sehen dein Team und deine Leitung, wenn sie auf dein Profil tippen.")).font(Typo.small).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
    }

    private var role: String { state.myRoleWord }

    @ViewBuilder
    private var workFields: some View {
        let skills = (saved.qualifications ?? []).joined(separator: ", ")
        if leads {
            box {
                HStack {
                    Text(T("Dabei seit")).font(Typo.body).foregroundStyle(Palette.soft)
                    Spacer()
                    if let d = start {
                        DatePicker("", selection: Binding(get: { d }, set: { start = $0; saveStart($0) }), in: ...Date(), displayedComponents: .date)
                            .labelsHidden().tint(Palette.switchOn)
                    } else {
                        Button { start = Date(); saveStart(Date()); if locked { expand() } } label: {
                            Text(T("Datum wählen")).font(.pt(15, .semibold)).foregroundStyle(Palette.ink)
                                .padding(.horizontal, 14).frame(height: 36).background(Palette.lift, in: Capsule())
                        }
                        .buttonStyle(PressStyle())
                    }
                }
                .frame(minHeight: 38)
            }
            row(.hours, T("Stunden pro Woche"), T("z. B. 38,5"), .decimalPad, nil)
            if !skills.isEmpty { fixed(T("Fähigkeiten"), skills) }
        } else {
            if let d = Fmt.date(fromDayKey: saved.startDate) { fixed(T("Dabei seit"), Fmt.date(d)) }
            HStack(spacing: 10) {
                if let h = saved.weeklyHours { fixed(T("Stunden pro Woche"), number(h)) }
                if let v = saved.vacationDays { fixed(T("Urlaubstage im Jahr"), "\(v)") }
            }
            if let r = saved.hourlyRate { fixed(T("Stundenlohn"), r.formatted(.currency(code: "EUR"))) }
            if !skills.isEmpty { fixed(T("Fähigkeiten"), skills) }
            Text(T("Das trägt deine Leitung ein.")).font(Typo.small).foregroundStyle(Palette.soft)
        }
    }

    /// Die Wege aus dem Profil, als dieselben Zeilen wie in „Mehr": gleiches Zeichen je Ziel, gleiche Schrift (Stefan, 02.01.2027).
    /// Vorher standen hier Kacheln mit eigenen Zeichen.
    private var links: some View {
        Card(rows: true) {
            VStack(spacing: 0) {
                link("clock.fill", T("Meine Stunden"), .hours)
                link("eurosign.circle", T("Verdienst"), .earnings)
                link("doc.text.fill", T("Dokumente"), .documents)
                link("airplane", T("Abwesenheiten"), .absences)
                link("lightbulb.fill", T("Wissen"), .learn)
                link("iphone", T("Geräte"), .devices)
            }
        }
        .padding(.top, 4)
    }

    private func link(_ symbol: String, _ title: String, _ to: Place) -> some View {
        Button { Haptics.tap(); place = to } label: {
            RowLabel(symbol: symbol, title: title, showsChevron: true).padding(.horizontal, 12)
        }
        .buttonStyle(PressStyle())
    }

    private func row(_ field: Field, _ label: String, _ hint: String, _ keys: UIKeyboardType, _ content: UITextContentType?) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            box {
                VStack(alignment: .leading, spacing: 0) {
                    Text(label).font(.pt(14, .medium)).foregroundStyle(Palette.soft).lineLimit(1)
                    HStack(spacing: 8) {
                        TextField(hint, text: bind(field))
                            .font(.pt(17, .semibold)).foregroundStyle(Palette.ink)
                            .keyboardType(keys).textContentType(content).autocorrectionDisabled()
                            .submitLabel(.done).focused($focus, equals: field).onSubmit { focus = nil }
                            .frame(minHeight: 28)
                        // Alles auf einmal löschen, statt Buchstabe für Buchstabe.
                        if focus == field, !(text[field] ?? "").isEmpty {
                            Button { Haptics.tap(); text[field] = ""; if error?.0 == field { error = nil } } label: {
                                Image(systemName: "xmark").font(.mark(13, .bold)).foregroundStyle(Palette.soft).frame(width: 36, height: 28).contentShape(Rectangle())
                            }
                            .buttonStyle(.plain).accessibilityLabel(T("Löschen"))
                        }
                        mark(field)
                    }
                }
            }
            if let e = error, e.0 == field { Text(e.1).font(.pt(15, .semibold)).foregroundStyle(Palette.danger) }
        }
        .contentShape(Rectangle())
        .onTapGesture { focus = field }
        .id(field)
    }

    private func phoneRow(_ field: Field) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            box {
                VStack(alignment: .leading, spacing: 0) {
                    Text(T("Telefon")).font(.pt(14, .medium)).foregroundStyle(Palette.soft)
                    HStack(spacing: 8) {
                        PhoneField(hint: T("Nummer"), text: bind(field), focus: $focus, field: field) { if focus != field { save(field) } }
                        mark(field)
                    }
                }
            }
            if let e = error, e.0 == field { Text(e.1).font(.pt(15, .semibold)).foregroundStyle(Palette.danger) }
        }
        .id(field)
    }

    private func fixed(_ label: String, _ value: String) -> some View {
        box {
            VStack(alignment: .leading, spacing: 1) {
                Text(label).font(.pt(14, .medium)).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.85)
                Text(value).font(.pt(17, .semibold)).foregroundStyle(Palette.ink).textMenu(value)
            }
        }
    }

    /// Häkchen, kurz nachdem ein Feld gespeichert ist.
    @ViewBuilder
    private func mark(_ field: Field) -> some View {
        if tick == field {
            Image(systemName: "checkmark").font(.mark(15, .heavy)).foregroundStyle(Palette.live)
                .transition(.scale.combined(with: .opacity)).accessibilityLabel(T("Gespeichert"))
        }
    }

    // MARK: Laden und Speichern

    private func bind(_ f: Field) -> Binding<String> {
        Binding(get: { text[f] ?? "" }, set: { text[f] = $0; if error?.0 == f { error = nil } })
    }

    private func number(_ v: Double) -> String { v.formatted(.number.precision(.fractionLength(0...2)).locale(Locale(identifier: "de_DE"))) }

    private func value(_ f: Field) -> String {
        switch f {
        case .name: return saved.name ?? ""
        case .about: return saved.about ?? ""
        case .phone: return saved.phone ?? ""
        case .street: return saved.street ?? ""
        case .zip: return saved.zip ?? ""
        case .city: return saved.city ?? ""
        case .emergencyName: return saved.emergencyName ?? ""
        case .emergencyPhone: return saved.emergencyPhone ?? ""
        case .hours: return saved.weeklyHours.map { number($0) } ?? ""
        }
    }

    private func key(_ f: Field) -> String {
        switch f {
        case .name: return "name"
        case .about: return "about"
        case .phone: return "phone"
        case .street: return "street"
        case .zip: return "zip"
        case .city: return "city"
        case .emergencyName: return "emergencyName"
        case .emergencyPhone: return "emergencyPhone"
        case .hours: return "weeklyHours"
        }
    }

    private func take(_ d: ProfileData, keep: Set<Field> = []) {
        saved = d
        cardTick += 1
        for f in [Field.name, .about, .phone, .street, .zip, .city, .emergencyName, .emergencyPhone, .hours] where f != focus && !keep.contains(f) { text[f] = value(f) }
        start = Fmt.date(fromDayKey: d.startDate)
        if let look = d.cardLook { lookName = look }
    }

    private func load() async {
        if saved.name == nil { saved.name = state.me?.name; text[.name] = state.me?.name ?? "" }
        // Erst der letzte Stand vom Gerät, dann der frische: ohne Netz steht das Profil trotzdem da.
        if !loaded, let d = state.api.cached(Envelope.self, key: "profile")?.me { take(d); loaded = true }
        do {
            let r: Envelope = try await state.api.get("api/profile", cacheKey: "profile")
            if let d = r.me { take(d) }
            withAnimation(.schifta) { loaded = true; failed = false }
        } catch {
            let text = state.handle(error)
            if text.isEmpty { return }
            withAnimation(.schifta) { if loaded { self.error = (nil, text) } else { failed = true } }
        }
    }

    private func save(_ f: Field) {
        let now = (text[f] ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        guard loaded, now != value(f) else { return }
        // Leer bleibt leer, statt den alten Namen still zurückzuholen: so sieht man, dass noch einer fehlt.
        if f == .name, now.isEmpty { withAnimation { error = (.name, T("Ohne Namen geht es nicht. Trag bitte deinen Namen ein.")) }; Haptics.notify(.warning); return }
        var body: [String: Any] = [key(f): now]
        if f == .hours {
            if now.isEmpty { body = ["weeklyHours": NSNull()] }
            else if let n = Double(now.replacingOccurrences(of: ",", with: ".")), n >= 0, n <= 80 { body = ["weeklyHours": n] }
            else { withAnimation { error = (f, T("Bitte eine Zahl bis 80 eintragen.")) }; Haptics.notify(.warning); return }
        }
        send(body, f)
    }

    private func saveStart(_ d: Date) { send(["startDate": Fmt.dayKey(d)], nil) }

    private func send(_ body: [String: Any], _ f: Field?) {
        Task {
            do {
                let r: Envelope = try await state.api.request("PATCH", "api/profile", body: body)
                if let d = r.me {
                    // Andere Felder, die gerade getippt werden, bleiben stehen.
                    let open = Set([Field.name, .about, .phone, .street, .zip, .city, .emergencyName, .emergencyPhone, .hours].filter { $0 != f && (text[$0] ?? "") != value($0) })
                    take(d, keep: open)
                    if var me = state.me { me.name = d.name ?? me.name; me.avatarUrl = d.avatarUrl; state.me = me }
                }
                if error?.0 == f { error = nil }
                Haptics.notify(.success)
                withAnimation(.snappy) { tick = f }
                DispatchQueue.main.asyncAfter(deadline: .now() + 1.6) { withAnimation { if tick == f { tick = nil } } }
                if f == .name { await state.refreshCompany() }
            } catch {
                withAnimation { self.error = (f, state.handle(error)) }
                Haptics.notify(.error)
            }
        }
    }
}
