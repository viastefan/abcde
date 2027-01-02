#if DEBUG
import SwiftUI

// Ganze Seiten für den Prüfstand (26.12.2026): `-szene 30` bis `80`. Alles Beispieldaten auf dem Gerät, keine Anfrage verlässt die App.
// Mit `-lang` steht die Seite doppelt so lang auf halber Größe da, dann passt auch das untere Ende ins Bild.

enum SzenenSeiten {
    static let nummern = 30...144
    static func leitung(_ nr: Int) -> Bool { ![31, 34, 35, 36, 42, 69, 70, 71, 74, 75, 101, 102, 106, 109, 111, 112, 117, 119, 120, 125, 126, 127, 128, 134, 135, 136, 137, 139, 142, 143, 144].contains(nr) }

    private static var bald: ScheduleEntry { ScheduleEntry(id: "e", date: Fmt.dayKey(Date()), startTime: "17:00", endTime: "19:00", title: "Reinigung", label: "Praxis Dr. Sommer") }

    @MainActor @ViewBuilder
    static func seite(_ nr: Int, _ state: AppState) -> some View {
        let row = ObjectRow(id: "o1", name: "Praxis Dr. Sommer", city: "Landshut", address: "Altstadt 12, 84028 Landshut")
        switch nr {
        // 02.01.2027, Lohn, Stundenzettel, Abwesenheiten, Versicherung, Freigaben, Objekte-Liste (SzenenE.swift).
        case 190...199: SzenenE.seite(nr, state)
        case 30: SettingsView()
        // Agent A, 02.01.2027: Arbeitgeber, Wechsel der Ansicht, Firma hinzufügen, Tarif-Blatt, Leitung am Objekt, siehe `SzenenA.swift`.
        case 150...159: SzenenA.seite(nr, state)
        // Agent B, 02.01.2027: Nello plant die Woche (Karte mit Freigeben und Ändern), Absage mit Grund, Einsatz im Kalender ändern, siehe `SzenenB.swift`.
        case 160...169: SzenenB.seite(nr, state)
        // Agent C, 02.01.2027: Nello als Haupteingabe (Pille, Sprechen, verbundene KI), siehe `SzenenC.swift`.
        case 170...179: SzenenC.seite(nr, state)
        // Agent D, 02.01.2027: Material mit Notiz und Farben, Chat, Nachricht im Blatt, Meldung unten, siehe `SzenenD.swift`.
        case 180...189: SzenenD.seite(nr, state)
        case 31: NavigationStack { RewardsView() }
        case 32: NavigationStack { EarningsView() }
        case 33: NavigationStack { KeysView() }
        case 34: NavigationStack { InboxView() }
        case 35: NavigationStack { IdeasView() }
        case 36: NavigationStack { TimesheetView() }
        case 37: NavigationStack { LiveView(embedded: true) }
        case 38: NavigationStack { ObjectDetailView(row: row) }
        case 39: SzenenAkte()
        case 40: NavigationStack { ScrollView { HomeObjectsSection().padding(20) }.pageBackground() }
        case 41, 61: PlanView()
        case 42: ProfilePanel().onAppear { state.profileOpen = true }
        case 43: NavigationStack { ConnectorsNativeView() }
        case 44: ChatListView()
        case 45: NavigationStack { ContractsNativeView() }
        case 46: Blatt { LoginView().fittedSheet(veil: 0.46) }
        case 47, 48, 49, 50: OnboardingView(startPage: nr == 47 ? 0 : nr == 48 ? 1 : nr == 49 ? 3 : 5) {}
        case 52: Blatt { AnnounceSheet(sites: [.init(name: "Praxis Dr. Sommer", count: 2), .init(name: "Büro am Stadtpark", count: 1)], people: personen.map { .init(name: $0.0, email: $0.1) }) {}.fittedSheet() }
        case 53: Blatt { CalendarNewEntrySheet(date: Date().addingTimeInterval(62 * 86_400), members: kalender, presetSite: "Praxis Dr. Sommer") {}.fittedSheet() }
        case 80: Blatt { CalendarNewEntrySheet(date: Date().addingTimeInterval(86_400), members: kalender, presetSite: "Praxis Dr. Sommer", hints: ["Lena Hofer ist am \(tag(1)) als nicht verfügbar eingetragen."]) {}.fittedSheet() }
        case 54: NavigationStack { ScrollView { VStack(alignment: .leading, spacing: 34) {
            DayWagesCard(home: true, team: uebersicht)
            VStack(alignment: .leading, spacing: Metrics.headingGap) { Text(T("Heute geplant")).sectionHead(); PlannedDayCard(own: eigenerTag, team: uebersicht) }
        }.padding(20) }.pageBackground() }
        case 72: NavigationStack { MarketView() }
        case 73, 74: NavigationStack { StaffView() }
        case 75: Blatt { RoomSignSheet(code: "BEISPIEL22").fittedSheet() }
        case 76: Blatt { RoomSignsSheet(site: "Praxis Dr. Sommer").fittedSheet() }
        case 77, 108: AvenAskSheet().task { await AusfallStore.shared.load(state) }
        // 31.12.2026, ab 12:04: Monat einer Kraft mit Kollegen, Tarife im Chat, was Nello gerade sieht.
        case 106: PlanView()
        case 107: AvenAskSheet(sample: [.init(role: "user", text: "Lege eine Aufgabe für Lena an"), .init(role: "assistant", text: "Aufgaben anlegen geht ab Plus. Buch es gleich hier, dann lege ich los.", plan: "team")])
        case 109: AvenAskSheet()
        // 31.12.2026, 13:33: Geburtsdatum, Land und Bundesland mit den großen Rädern.
        case 113: Blatt { BirthSheet(day: .constant("1990-05-12")).presentationDetents([.height(588)]).schiftaSheet() }
        case 114: RegionPage().pageBackground()
        case 115: RegionPage(choosing: true).pageBackground()
        case 116: Blatt { CountrySheet(title: T("Geburtsland"), country: .constant("Polen")).presentationDetents([.large]).schiftaSheet() }
        case 110: AvenVoiceView()
        // 01.01.2027, 14 Uhr: Sprechen mit Markierungen, früher starten, leere Objekte des Auftraggebers, Nello aus.
        case 135: AvenVoiceView(sample: "Plane Lena am Freitag 17 bis 19 Uhr in die Praxis Dr. Sommer")
        case 136, 137: ZStack { Color.black.opacity(0.35).ignoresSafeArea(); EarlyPopup(entry: bald, starts: Date().addingTimeInterval(8100), sample: nr == 136 ? 0 : 1) {}.padding(22).background(Palette.popup, in: RoundedRectangle(cornerRadius: 34, style: .continuous)).padding(20) }
        case 138: NavigationStack { ScrollView { StartAsks().padding(20) }.pageBackground().onAppear { EarlyStore.shared.show([EarlyAsk(id: "1", userName: "Lena Hofer", userEmail: "lena@beispiel.de", site: "Praxis Dr. Sommer", why: "frueher", plan: .init(entryId: "e", date: Fmt.dayKey(Date()), startTime: "17:00"), check: .init(ok: true, text: "Plan und Ruhezeit passen."))]) } }
        case 139: NavigationStack { ScrollView { ClientNoSite().padding(.horizontal, 20) }.pageTitle(T("Objekte")).pageBackground() }
        case 140: NavigationStack { ScrollView { VStack(spacing: 40) { NelloFigure(size: 148, off: true); HStack { NelloFace(look: .happy); NelloFace(look: .wink); NelloFace(look: .wow); NelloFace(look: .sad) } }.padding(30) }.pageBackground() }
        case 142: NavigationStack { InboxView() }
        case 145: Blatt { FarStartSheet(info: FarStart(reason: "not-planned", label: "Praxis Dr. Sommer", site: "Praxis Dr. Sommer")) }
        case 143, 144: Blatt { NavigationStack { ChatThreadView(person: nr == 143 ? ChatPerson(name: "Stefan Huber", email: "leitung@beispiel.de", role: "lead") : ChatPerson(name: "Praxis Dr. Sommer", email: "room:1", role: "room", members: [ChatMate(name: "Anna Berger", email: "anna@beispiel.de"), ChatMate(name: "Stefan Huber", email: "leitung@beispiel.de"), ChatMate(name: "Marco Rossi", email: "marco@beispiel.de"), ChatMate(name: "Omar", email: "omar@beispiel.de"), ChatMate(name: "Lena Hofer", email: "lena@beispiel.de")]))
            .toolbar { HeadItem(.topBarTrailing) { Button {} label: { HeadIcon("xmark") } } } }.environment(\.closeable, true).presentationDetents(Metrics.tall).schiftaSheet() }
        case 141: NavigationStack { ScrollView { QuickAccessStrip(isLead: true, asList: true).padding(20) }.pageBackground() }
        // 31.12.2026, 18:20 und 16:43: Start mit laufender Uhr, leere Seiten mit Nello.
        case 117: Mitte { StartPopup(site: "Praxis Dr. Sommer", away: 1700) { _ in } }
        // 31.12.2026, 22:16: Beenden in der Mitte, viel zu früh und ganz normal.
        case 125, 126: Mitte { EndShiftPopup(shift: beendet(nr == 125 ? 62 : 171)) { _ in } }
        // 31.12.2026, 22:50: Formulare mit einzelnen Kacheln, Von und Bis groß.
        case 127: Blatt { CorrectionSheet(startOpen: "from").presentationDetents([.large]).schiftaSheet() }
        case 128: Blatt { TimeFixSheet(shift: beendet(240), startOpen: "pause").fittedSheet() }
        case 129: NavigationStack { IncidentsNativeView() }
        case 130: NavigationStack { DevicesNativeView() }
        case 131: NavigationStack { InboxView() }
        // 31.12.2026, 23:09: nach dem Beenden, Karte in der Mitte mit Haken.
        // 01.01.2027: Code eingeben und die Begrüßung für Auftraggeber.
        case 133: Blatt { LoginView(sample: "dirnbergerstefan8@gmail.com").fittedSheet(veil: 0.46) }
        case 134: Blatt { ClientWelcome {}.fittedSheet() }
        case 132: ZStack { Color.clear.pageBackground(); ShiftEndOverlay(ceremony: EndCeremony(satz: T("Alles erledigt. Jetzt beginnt dein Feierabend."), duration: "4:48", place: "Praxis Dr. Sommer", done: true, wage: 71.28)) }
        case 118, 119: TasksView()
        case 120: PlanView()
        case 111: AvenAskSheet(sample: [.init(role: "user", text: "Ich starte jetzt hier in der Praxis"), .init(role: "assistant", text: "Alles bereit. Ein Tipp, und deine Zeit läuft.", shift: ShiftWish(kind: .start, site: "Praxis Dr. Sommer", day: Fmt.dayKey(Date())))])
        case 112: AvenAskSheet(sample: [.init(role: "user", text: "Ich bin fertig"), .init(role: "assistant", text: "Gut gemacht. Tippe auf Beenden, wenn alles fertig ist.", shift: ShiftWish(kind: .end, site: nil, day: Fmt.dayKey(Date())))])
        case 78: AvenAskSheet(sample: Szenen.schalter("-laden") ? Array(gespraech.suffix(2)) : gespraech)
        case 79: Blatt { InviteSheet().schiftaSheet() }
        case 81: NavigationStack { RatingsNativeView() }
        case 55: Blatt { FaceSheet().fittedSheet() }
        case 56: Blatt { AvatarStudio(make: AvatarLists.start) { _ in nil }.presentationDetents(Metrics.tall).schiftaSheet() }
        case 57: Abgleich()
        case 58: NavigationStack { ApprovalsView() }
        case 62, 63: Blatt { Raumblatt(nello: nr == 62).fittedSheet() }
        case 64: SitesView()
        case 65, 66:
            Blatt { ProblemSheet(problem: nr == 65 ? Problem(error: T("Keine Verbindung. Bitte prüfe dein Netz."), retry: {}) : Problem()) { _ in }
                .sheetGround().presentationDetents([.fraction(nr == 65 ? 0.72 : 0.62)]).schiftaSheet() }
        case 68:
            Blatt { ScrollView { HintCard(rows: [(T("Zugang"), "Schlüssel im Tresor am Empfang, Hintereingang nutzen."), (T("Material"), "Desinfektionsmittel im Abstellraum links."), (T("Wichtig"), "Alarm vor dem Öffnen ausschalten.")]).padding(20).padding(.top, 20) }
                .sheetGround().fittedSheet() }
        case 69: Blatt { ProfileCard(name: "Lena Hofer") { _ in ProfileCardKey(symbol: "bubble.left", title: T("Nachricht")); ProfileCardKey(symbol: "phone") }
                .padding(20).padding(.top, 14).sheetGround().presentationDetents([.height(580)]).schiftaSheet() }
        case 70: NavigationStack { ScrollView { VStack(alignment: .leading, spacing: 34) {
            QuickAccessStrip(isLead: false, asList: true)
            HomeObjectsSection(); EmployerCard(); PointsChip()
            HStack { Text(T("Aufgaben")).sectionHead(); CountPill(4) }
            QuietButton(title: T("Fortfahren")) {}
        }.padding(20) }.pageBackground() }
        case 71: ZStack { NavigationStack { ScrollView { HomeObjectsSection().padding(20) }.pageBackground() }; MiniSearch(open: true) }
        case 67: MainTabView().onAppear { state.selectedTab = 0 }
        case 60: MainTabView().onAppear { state.selectedTab = 1 }
        case 59: HStack(spacing: 20) { ForEach([AvenIris.Mood.listening, .thinking, .speaking], id: \.self) { m in AvenIris(size: 100, mood: m) } }.frame(maxWidth: .infinity, maxHeight: .infinity).background(Palette.paper)
        // Seiten und Fenster vom 31.12.2026: gebaut ohne Gerät, hier zum Ansehen.
        case 82: Blatt { PlanBookSheet() }
        case 83: Blatt { EmploymentOfferSheet(email: "anna@beispiel.de", name: "Anna Berger") }
        case 84: Blatt { FocusEditSheet(site: "Praxis Dr. Sommer", rule: FocusRule(id: "f2", site: "Praxis Dr. Sommer", days: [3, 4], what: "WCs", who: "anna@beispiel.de", whoName: "Anna Berger"), all: []) { _ in } }
        case 85: NavigationStack { ProtocolView() }
        case 86: NavigationStack { CompanyNativeView() }
        case 87: Blatt { SignFirstSheet() }
        case 88: NavigationStack { NelloModelPage() }
        case 89: NavigationStack { PlanningView() }
        case 90: NavigationStack { ScrollView { ShiftProtocols().padding(20) }.pageBackground() }
        case 91: NavigationStack { ComplaintsNativeView() }
        case 93: NavigationStack { LearnNativeView() }
        // 31.12.2026, ab 10:48: nicht angetreten, Nachweis einer Schicht, Karten je Tarif.
        case 94: NavigationStack { ScrollView { VStack(alignment: .leading, spacing: 26) {
            AusfallToday(overview: uebersicht)
            VStack(alignment: .leading, spacing: Metrics.headingGap) { Text(T("Heute geplant")).sectionHead(); PlannedDayCard(own: eigenerTag, team: uebersicht) }
        }.padding(20) }.pageBackground().task { await AusfallStore.shared.load(state) } }
        case 95, 96: Blatt { AusfallBlatt(nr: nr == 95 ? 0 : 1) }
        case 97: Blatt { ShiftProofSheet(id: "1", email: "anna@beispiel.de") }
        case 98: ScrollView { VStack(spacing: 18) {
            ForEach(["free", "team", "ultra"], id: \.self) { t in IdentityCard(name: "Lena Hofer", role: T("Leitung"), company: "Glanzwerk Landshut", tarif: t) {} }
            HStack(spacing: 8) { ForEach(["free", "team", "ultra"], id: \.self) { TarifTag(tarif: $0) } }
        }.padding(20) }.pageBackground()
        // KI verbunden: was sie heute eingetragen hat, Nachweis, Nello mit Wahl der KI.
        case 99: ScrollView { VStack(alignment: .leading, spacing: 26) { KiToday(); BrandCircles(size: 46); KiTiles { _ in } }.padding(20) }.pageBackground()
        case 100: Blatt { KiNachweis() }
        // „Mehr" und Objekt für Mitarbeitende, Mittel und Tücher, Formulare, Frage nach dem Bild.
        case 101: SettingsView()
        case 102: NavigationStack { ObjectDetailView(row: row) }
        case 103: NavigationStack { ScrollView { OnSiteSection(site: "Praxis Dr. Sommer").padding(20) }.pageBackground() }
        case 104: NavigationStack { FormsNativeView() }
        case 105: Blatt { FaceAskSheet {}.schiftaSheet() }
        // 31.12.2026, 21:55: Geräte als 3D-Bild, eines im Ganzen, ein neues, das Foto wird gelesen.
        case 121: NavigationStack { DevicesNativeView() }
        case 122: NavigationStack { DeviceDetailView(id: "g2") }
        case 123: Blatt { DeviceFormSheet(existing: nil, res: nil).fittedSheet() }
        case 124: NavigationStack { ScrollView { VStack(spacing: 16) {
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 10), count: 3), spacing: 10) { ForEach(DeviceLook.kinds, id: \.self) { k in VStack(spacing: 4) { DeviceArt(kind: k).frame(height: 84); Text(T(k)).font(Typo.small).lineLimit(1).minimumScaleFactor(0.6) }.padding(8).cardGround(22) } }
            DeviceScanCard(image: .constant(UIImage(named: "geraet3d-leiter")), kind: "Leiter", name: "", reading: true)
            DeviceScanCard(image: .constant(UIImage(named: "geraet3d-akkusauger")), kind: "Staubsauger", name: "Akku-Sauger", reading: false)
        }.padding(20) }.pageBackground() }
        case 92:
            // Der kunstvolle Code groß auf Weiß: so lässt er sich aus dem Bild heraus prüfen.
            VStack(spacing: 24) {
                QRArt(text: "https://stundello.com/archiv/BEISPIEL-2026-1234").frame(width: 300, height: 300).padding(18).background(.white, in: RoundedRectangle(cornerRadius: 28, style: .continuous))
                QRArt(text: "https://stundello.com/archiv/BEISPIEL-2026-1234").frame(width: 120, height: 120).padding(13).background(.white, in: RoundedRectangle(cornerRadius: 24, style: .continuous))
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity).background(Palette.paper)
        default: Blatt { AppearanceSheet().presentationDetents([.fraction(0.72), .large]).schiftaSheet() }
        }
    }

    private static var gespraech: [AvenAskSheet.Msg] {
        [.init(role: "user", text: "Was ist heute offen?"),
         .init(role: "assistant", text: "Zwei Aufgaben sind offen.", show: NelloShow(kind: "tasks", items: [
            .init(id: "a", title: "Behandlungsräume wischen", site: "Praxis Dr. Sommer", day: "Heute", done: 1, total: 3, room: .init(index: 0)),
            .init(id: "b", title: "Flur saugen", site: "Büro am Stadtpark", day: "Gestern", late: true, done: 0, total: 1)], more: 0), saw: ["Aufgaben gelesen (2)"]),
         .init(role: "user", text: "Wer kann heute Nachmittag aushelfen?"),
         .init(role: "assistant", text: "Für **Praxis Dr. Sommer** fehlt ab 14 Uhr noch jemand:\n- Lena ist frei\n- Marco hat bis 13 Uhr zu tun\n\nSoll ich Lena einteilen?", show: NelloShow(kind: "people", items: [
            .init(name: "Lena Hofer", email: "lena@beispiel.de", text: "Frei ab 12 Uhr", value: "18 h"), .init(name: "Marco Weiß", email: "marco@beispiel.de", text: "Kita Sonnenhof", value: "08–13")], more: 0), saw: ["Dienstplan gelesen (3 Einsätze)"])]
    }
    /// Eine Schicht, die seit so vielen Minuten läuft.
    private static func beendet(_ minuten: Double) -> Shift {
        let raw: [String: Any] = ["id": "s1", "status": "running", "startAt": iso(-Int(minuten)), "label": "Praxis Dr. Sommer"]
        return try! JSONDecoder().decode(Shift.self, from: JSONSerialization.data(withJSONObject: raw))
    }
    private static let personen = [("Lena Hofer", "lena@beispiel.de"), ("Anna Berger", "anna@beispiel.de"), ("Marco Weiß", "marco@beispiel.de")]
    private static func lies<T: Decodable>(_ pfad: String, _ feld: String) -> T? {
        guard let o = antwort(pfad, [:]) as? [String: Any], let l = o[feld], let d = try? JSONSerialization.data(withJSONObject: l) else { return nil }
        return try? JSONDecoder().decode(T.self, from: d)
    }
    private static var kalender: [CalMember] { lies("api/admin/calendar", "members") ?? [] }
    private static var eigenerTag: [ScheduleEntry] {
        let l: [[String: Any]] = [["id": "e1", "date": tag(0), "startTime": "07:00", "endTime": "08:00", "label": "Praxis Dr. Sommer", "title": "Kontrolle", "note": "Zusammen mit Frau Dr. Sommer"]]
        return ((try? JSONSerialization.data(withJSONObject: l)).flatMap { try? JSONDecoder().decode([ScheduleEntry].self, from: $0) }) ?? []
    }
    private static var uebersicht: [OverviewMember] { lies("api/admin/overview", "members") ?? [] }

    /// Ein Fenster über einer Seite.
    private struct Blatt<C: View>: View {
        @ViewBuilder let inhalt: () -> C
        @State private var offen = false
        var body: some View { WelcomeView().sheet(isPresented: $offen) { inhalt() }.onAppear { DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { offen = true } } }
    }

    private struct Mitte<C: View>: View {
        @ViewBuilder let inhalt: () -> C
        @State private var offen = false
        var body: some View { MainTabView().centerPopup(isPresented: $offen) { inhalt() }.onAppear { DispatchQueue.main.asyncAfter(deadline: .now() + 0.8) { offen = true } } }
    }

    private struct KiNachweis: View {
        @EnvironmentObject private var state: AppState
        @ObservedObject private var ki = KiStore.shared
        var body: some View { Group { if let e = ki.entries.first { KiProofSheet(entry: e) } else { Color.clear } }.task { await ki.load(state) }.schiftaSheet() }
    }

    /// Rot (jemand fehlt) oder gelb (jemand hat abgesagt), erst wenn die Beispieldaten da sind.
    private struct AusfallBlatt: View {
        let nr: Int
        @EnvironmentObject private var state: AppState
        @ObservedObject private var store = AusfallStore.shared
        var body: some View {
            Group { if store.items.count > nr { AusfallSheet(item: store.items[nr]) } else { Color.clear } }.task { await store.load(state) }
        }
    }

    private struct Raumblatt: View {
        let nello: Bool
        @StateObject private var model = RoomsModel()
        var body: some View {
            Group { if model.rooms.isEmpty { Color.clear } else if nello { NelloRooms(model: model) } else { RoomPage(id: "5", model: model) } }
                .task { await model.load("Praxis Dr. Sommer") }
        }
    }

    nonisolated static var raumwunsch: [String: Any] {
        ["draft": [["id": "2", "name": "WC", "focus": "Auf Kalk achten", "change": "hoch"], ["id": "4", "name": "Küche", "focus": "", "change": "hoch"], ["id": "1", "name": "Behandlungsraum 1", "focus": "Griffe und Lichtschalter"],
                   ["name": "Teeküche", "focus": "", "change": "neu"], ["id": "5", "name": "Flur", "focus": ""]] as [[String: Any]],
         "removed": [["id": "3", "name": "Empfang", "focus": ""]]]
    }

    /// Beispielfotos der Website und was die Erkennung daraus baut.
    private struct Abgleich: View {
        @State private var paare: [(UIImage, AvatarMake?)] = []
        var body: some View {
            LazyVGrid(columns: Array(repeating: GridItem(.flexible()), count: 4), spacing: 8) {
                ForEach(paare.indices, id: \.self) { i in
                    Image(uiImage: paare[i].0).resizable().scaledToFill().frame(width: 84, height: 84).clipShape(Circle())
                    if let m = paare[i].1 { AvatarFace(make: m, size: 256).frame(width: 84, height: 84).clipShape(Circle()) } else { Text("nichts") }
                }
            }
            .padding().frame(maxHeight: .infinity).background(Palette.paper)
            .task {
                for n in [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 21, 22, 23] {
                    guard let u = URL(string: "/kugel/p\(String(format: "%02d", n)).webp", relativeTo: AppConfig.baseURL), let (d, _) = try? await URLSession.shared.data(from: u), let img = UIImage(data: d) else { continue }
                    paare.append((img, await AvatarFromPhoto.read(img)))
                }
            }
        }
    }

    private struct SzenenAkte: View {
        @EnvironmentObject private var state: AppState
        @State private var d: ObjectDetailResponse?
        var body: some View {
            Group { if let d { EconomicsSheet(siteId: "o1", site: "Praxis Dr. Sommer", detail: d) {} } else { Color.clear } }
                .background(Palette.paper)
                .task { d = (try? await state.api.get("api/objects", query: ["id": "o1"]) as ObjectDetailEnvelope)?.object }
        }
    }

    // MARK: Antworten

    /// Uhrzeit von jetzt aus, für Einsätze von heute.
    nonisolated private static func uhr(_ minuten: Int) -> String {
        let f = DateFormatter(); f.locale = Locale(identifier: "en_US_POSIX"); f.dateFormat = "HH:mm"
        return f.string(from: Date().addingTimeInterval(Double(minuten) * 60))
    }
    nonisolated private static func iso(_ minuten: Int) -> String { ISO8601DateFormatter().string(from: Date().addingTimeInterval(Double(minuten) * 60)) }
    nonisolated private static func tag(_ plus: Int) -> String {
        let f = DateFormatter(); f.locale = Locale(identifier: "en_US_POSIX"); f.dateFormat = "yyyy-MM-dd"
        return f.string(from: Date().addingTimeInterval(Double(plus) * 86_400))
    }
    nonisolated private static let leute: [[String: Any]] = [["name": "Lena Hofer", "email": "lena@beispiel.de"], ["name": "Anna Berger", "email": "anna@beispiel.de"], ["name": "Marco Weiß", "email": "marco@beispiel.de"]]

    nonisolated static func antwort(_ path: String, _ query: [String: String]) -> Any? {
        switch path {
        case _ where SzenenE.kennt(path, query): return SzenenE.antwort(path, query)
        case "api/schedule" where query["crew"] != nil:
            let lena: [String: Any] = ["name": "Anna Berger", "email": "anna@beispiel.de"], marco: [String: Any] = ["name": "Marco Weiß", "email": "marco@beispiel.de"], stefan: [String: Any] = ["name": "Stefan Huber", "email": "leitung@beispiel.de"]
            return ["entries": [["id": "n-9", "crew": [lena]] as [String: Any], ["id": "n-3", "crew": [lena, marco]] as [String: Any], ["id": "n0", "crew": [marco]] as [String: Any], ["id": "n1", "crew": [lena, marco, stefan]] as [String: Any]]] as [String: Any]
        case "api/company/tarif": return ["tarif": "free", "mitarbeiter": 6, "buchbar": true, "preise": ["free": 0, "team": 288, "ultra": 699]] as [String: Any]
        case "api/onsite":
            let farben: [[String: String]] = [["id": "rot", "name": "Rot", "hex": "#d9413a"], ["id": "gelb", "name": "Gelb", "hex": "#efb52a"], ["id": "blau", "name": "Blau", "hex": "#3478e5"], ["id": "gruen", "name": "Grün", "hex": "#35a35f"]]
            let mittel: [[String: Any]] = [["id": "m1", "name": "Sanitärreiniger", "use": "Waschbecken, Dusche, Armaturen gegen Kalk", "how": ["Aufsprühen"], "ph": "sauer", "cloth": "gelb"] as [String: Any],
                                           ["id": "m2", "name": "Allzweckreiniger", "use": "Tische, Türen, abwaschbare Flächen", "how": ["Feucht wischen"], "ph": "neutral", "cloth": "blau"] as [String: Any],
                                           ["id": "m3", "name": "Flächendesinfektion", "use": "Griffe, Liegen, Arbeitsflächen nach Hygieneplan", "how": ["Erst reinigen"], "cloth": "gruen"] as [String: Any]]
            let onsite: [String: Any] = ["services": [["id": "unterhalt", "rhythm": "Täglich"]], "supplies": mittel, "cloths": ["rot": "Toilette und Urinal", "gelb": "Waschbecken, Fliesen, Armaturen", "blau": "Tische, Türen, Oberflächen", "gruen": "Küche, in Praxen Patientenbereich"]]
            let wahl: [String: Any] = ["services": [["id": "unterhalt", "name": "Unterhaltsreinigung", "text": "Regelmäßig sauber halten", "icon": "wischmop"]], "rhythms": ["Täglich"], "cloths": farben, "moreCloths": [["id": "lila", "name": "Lila", "hex": "#8e5ce6"]], "supplies": mittel]
            return ["onsite": onsite, "canEdit": true, "options": wahl] as [String: Any]
        case "api/forms":
            let felder: [[String: Any]] = [["id": "a", "label": "Was fehlt?", "type": "textarea", "required": true] as [String: Any], ["id": "b", "label": "Eilig", "type": "checkbox"] as [String: Any]]
            let vorlagen: [[String: Any]] = [["id": "v1", "name": "Material-Checkliste", "description": "Was vor Ort fehlt", "fields": felder, "active": true] as [String: Any], ["id": "v2", "name": "Übergabe", "description": "Schlüssel und Hinweise", "fields": felder, "active": true] as [String: Any]]
            let da: [[String: Any]] = [["id": "s1", "templateId": "v1", "templateName": "Material-Checkliste", "byName": "Anna Berger", "site": "Praxis Dr. Sommer", "values": ["a": "Glasreiniger, zwei Flaschen", "b": "Ja"], "createdAt": iso(-40)] as [String: Any],
                                       ["id": "s2", "templateId": "v2", "templateName": "Übergabe", "byName": "Marco Weiß", "site": "Kita Sonnenhof", "values": ["a": "Schlüssel liegt im Tresor", "b": ""], "createdAt": iso(-95)] as [String: Any],
                                       ["id": "s3", "templateId": "v1", "templateName": "Material-Checkliste", "byName": "Lena Hofer", "site": "Büro am Stadtpark", "values": ["a": "Müllbeutel", "b": ""], "createdAt": iso(-1500)] as [String: Any]]
            return ["me": ["role": "lead"], "templates": vorlagen, "submissions": da] as [String: Any]
        case "api/ausfall":
            if query["ersatz"] != nil {
                return ["people": [["email": "anna@beispiel.de", "name": "Anna Berger", "reasons": ["Kennt das Objekt", "Heute frei"]] as [String: Any]]] as [String: Any]
            }
            let fehlt: [String: Any] = ["id": "20", "email": "marco@beispiel.de", "name": "Marco Weiß", "date": tag(0), "startTime": uhr(-167), "endTime": uhr(240), "site": "Kita Sonnenhof", "art": "ohne", "state": "fehlt", "open": true, "planned": true]
            let absage: [String: Any] = ["id": "10", "email": "anna@beispiel.de", "name": "Anna Berger", "date": tag(0), "startTime": uhr(60), "endTime": uhr(240), "site": "Büro am Stadtpark", "art": "absage", "status": "offen",
                                         "saidAt": iso(-95), "note": "Mein Kind ist krank, ich finde keine Betreuung.", "state": "angesagt", "open": true, "planned": true, "ask": ["type": "request", "id": "r1"]]
            let frueher: [String: Any] = ["id": "x1", "email": "lena@beispiel.de", "name": "Lena Hofer", "date": tag(-2), "startTime": "08:00", "endTime": "12:00", "site": "Praxis Dr. Sommer", "art": "ohne", "state": "fehlt", "open": true]
            return ["lead": true, "today": tag(0), "items": [fehlt, absage, frueher], "open": 3] as [String: Any]
        case "api/focus":
            let regeln: [[String: Any]] = [["id": "f1", "site": "Praxis Dr. Sommer", "days": [1, 2], "what": "Behandlungsräume"],
                                           ["id": "f2", "site": "Praxis Dr. Sommer", "days": [3, 4], "what": "WCs", "who": "anna@beispiel.de", "whoName": "Anna Berger"],
                                           ["id": "f3", "site": "Praxis Dr. Sommer", "days": [5], "what": "Wartezimmer und Fenster"]]
            return ["lead": true, "rules": regeln, "today": [regeln[0]]] as [String: Any]
        case "api/admin/protocol/feed":
            let zeilen: [[String: Any]] = [
                ["id": "p1", "at": iso(-35), "area": "zeiten", "text": "Schicht beendet · Ende 09:42 · Praxis Dr. Sommer", "name": "Anna Berger", "email": "anna@beispiel.de", "no": 128, "seal": "9f2c41ab"],
                ["id": "p2", "at": iso(-250), "area": "zeiten", "text": "Schicht gestartet · 06:01 · Praxis Dr. Sommer · am Objekt", "name": "Anna Berger", "email": "anna@beispiel.de", "no": 127, "seal": "51d07c3e"],
                ["id": "p3", "at": iso(-1500), "area": "plan", "text": "Einsatz geplant: Kita Sonnenhof, Mo 06:00 bis 09:30", "name": "Stefan Huber", "email": "leitung@beispiel.de", "no": 126, "seal": "c07a9e12"],
                ["id": "p4", "at": iso(-1700), "area": "team", "text": "Marco Weiß ist dem Team beigetreten", "name": "Marco Weiß", "email": "marco@beispiel.de", "no": 125, "seal": "0be4d7f9"]]
            return ["chain": ["valid": true, "count": 128, "since": iso(-60 * 24 * 40)] as [String: Any], "total": 128, "counts": ["zeiten": 80, "plan": 30, "team": 18],
                    "people": [["email": "anna@beispiel.de", "name": "Anna Berger", "n": 60] as [String: Any], ["email": "leitung@beispiel.de", "name": "Stefan Huber", "n": 40] as [String: Any]], "items": zeilen] as [String: Any]
        case "api/company":
            return ["company": ["name": "Glanzwerk Landshut", "inviteCode": "GLANZ-4821", "ownerEmail": "leitung@beispiel.de",
                                "sites": [["id": "o1", "name": "Praxis Dr. Sommer"], ["id": "o2", "name": "Büro am Stadtpark"], ["id": "o3", "name": "Kita Sonnenhof"]]] as [String: Any],
                    "isOwner": true, "members": leute.map { $0.merging(["memberRole": "worker"]) { a, _ in a } }] as [String: Any]
        case "api/automations": return ["automations": ["shiftReminder": true, "weeklyReport": true, "invoiceReminder": false, "correctionAutoCheck": true], "isAdmin": true] as [String: Any]
        case "api/employment": return ["role": "lead", "startNachUnterschrift": false] as [String: Any]
        case "api/autopilot": return ["mode": "vorschlag", "weekPlan": false, "tarif": "ultra", "canSet": true, "today": tag(0), "events": [[String: Any]](), "people": leute] as [String: Any]
        case "api/admin/demands": return ["demands": [["id": "d1", "siteName": "Praxis Dr. Sommer", "weekdays": [1, 2, 3, 4, 5], "startTime": "06:00", "endTime": "09:30", "headcount": 2, "active": true] as [String: Any]]]
        case "api/complaints":
            return ["me": ["email": "leitung@beispiel.de", "lead": true] as [String: Any], "sites": ["Praxis Dr. Sommer", "Büro am Stadtpark"], "people": leute,
                    "complaints": [["id": "c1", "fromName": "Dr. Sommer", "fromEmail": "kunde@beispiel.de", "siteName": "Praxis Dr. Sommer", "room": "WC", "text": "Der Spiegel im WC hat Streifen.", "assigneeEmail": "anna@beispiel.de", "assigneeName": "Anna Berger", "status": "in_arbeit", "createdAt": iso(-300), "photoCount": 1] as [String: Any],
                                   ["id": "c2", "fromName": "Lena Hofer", "fromEmail": "lena@beispiel.de", "siteName": "Büro am Stadtpark", "text": "Im Flur fehlt seit Montag der Mopp.", "status": "offen", "createdAt": iso(-1500)] as [String: Any]]] as [String: Any]
        case "api/ai/ask":
            return ["plan": ["tarif": "ultra", "name": "Ultra", "abilities": [] as [String], "dailyLimit": 1000] as [String: Any], "usedToday": 2, "model": true, "askConsent": false] as [String: Any]
        case "api/staff":
            let leer: [String: Any] = ["birth": "1990-05-12", "street": "Altstadt 10", "zip": "84028", "city": "Landshut", "healthKind": "gesetzlich", "healthName": "AOK Bayern", "social": "", "socialNone": false,
                                       "birthName": "", "birthPlace": "", "birthCountry": "", "other": "nein", "taxId": "", "iban": "", "idNote": false]
            if ProcessInfo.processInfo.arguments.contains("74") {
                return ["role": "member", "country": "DE", "me": ["form": leer, "missing": ["iban", "idNote"], "at": iso(-90), "ends": ["social": "•••• 103", "taxId": "•••• 719"]] as [String: Any]] as [String: Any]
            }
            return ["role": "lead", "country": "DE", "people": [["email": "lena@beispiel.de", "name": "Lena Hofer", "missing": ["healthName", "iban"], "at": iso(-900), "sofort": ["at": iso(-900), "by": "Petra"]] as [String: Any],
                                                                 ["email": "marco@beispiel.de", "name": "Marco Weiß", "missing": ["birth", "address", "social", "taxId", "iban"]] as [String: Any],
                                                                 ["email": "anna@beispiel.de", "name": "Anna Berger", "missing": [] as [String], "at": iso(-4000), "sofort": ["at": iso(-4000), "by": "Petra"]] as [String: Any]],
                    "firm": ["betriebsnummer": "12345678", "policies": [["id": "1", "kind": "haftpflicht", "name": "Beispiel Versicherung", "until": tag(12)], ["id": "2", "kind": "unfall", "name": "BG BAU", "number": "12345678"]]] as [String: Any]] as [String: Any]
        case "api/profile/card":
            return ["card": ["email": "lena@beispiel.de", "name": "Lena Hofer", "role": "worker", "company": "Glanzwerk Landshut", "since": "2024-04-01", "monthMinutes": 4260, "shifts": 26, "working": true, "about": "Ich mag es, wenn es glänzt."] as [String: Any]]
        case "api/game/me":
            return ["enabled": true, "balance": 340, "available": 340, "lifetime": 640,
                    "level": ["level": 3, "name": "Glanzprofi", "from": 500, "nextAt": 900, "nextName": "Meister", "progress": 0.42, "toGo": 260] as [String: Any],
                    "stations": [["key": "a", "label": "Neuling", "sub": "0", "reached": true], ["key": "b", "label": "Helfer", "sub": "200", "reached": true], ["key": "c", "label": "Glanzprofi", "sub": "500", "reached": true],
                                 ["key": "d", "label": "Meister", "sub": "900", "reached": false, "current": true], ["key": "e", "label": "Legende", "sub": "1500", "reached": false]],
                    "rewards": [["id": "1", "title": "Kinogutschein", "cost": 300, "detail": "Für zwei Personen"], ["id": "2", "title": "Ein freier Nachmittag", "cost": 800, "detail": "Nach Absprache mit der Leitung"]],
                    "redemptions": [["id": "r", "title": "Tankgutschein", "cost": 200, "status": "aktiv"]],
                    "trophies": [["id": "erste-schicht", "title": "Erste Schicht", "hint": "Deine erste abgeschlossene Schicht.", "glyph": "1", "unlocked": true], ["id": "zehn-schichten", "title": "10 Schichten", "hint": "Zehn abgeschlossene Schichten.", "glyph": "10", "unlocked": true],
                                 ["id": "hundert-schichten", "title": "100 Schichten", "hint": "Hundert.", "glyph": "100", "unlocked": true], ["id": "puenktlich", "title": "Pünktlich", "hint": "Zehnmal pünktlich.", "glyph": "P", "unlocked": false], ["id": "jahr", "title": "Ein Jahr dabei", "hint": "Ein Jahr.", "glyph": "1J", "unlocked": false]],
                    "ledger": [["id": "1", "coins": 20, "reason": "Schicht pünktlich begonnen", "at": iso(-200)], ["id": "2", "coins": 10, "reason": "Aufgabe abgenommen", "at": iso(-1500)], ["id": "3", "coins": -200, "reason": "Tankgutschein", "at": iso(-3000)]]] as [String: Any]
        case "api/wages/summary":
            return ["role": "lead", "month": String(tag(0).prefix(7)), "rows": [["email": "lena@beispiel.de", "name": "Lena Hofer", "minutes": 2520, "totalAmount": 630.0, "shiftsApproved": 14, "shiftsOpen": 2], ["email": "anna@beispiel.de", "name": "Anna Berger", "minutes": 1200, "totalAmount": 300.0, "shiftsApproved": 6, "shiftsOpen": 0],
                                                                                  ["email": "marco@beispiel.de", "name": "Marco Weiß", "minutes": 0, "shiftsApproved": 0, "shiftsOpen": 4]]] as [String: Any]
        case "api/admin/times":
            return ["times": [["id": "1", "userEmail": "anna@beispiel.de", "userName": "Anna Berger", "startAt": iso(-330), "endAt": iso(-120), "label": "Büro am Stadtpark", "netMinutes": 180, "breakMinutes": 30] as [String: Any],
                              ["id": "2", "userEmail": "lena@beispiel.de", "userName": "Lena Hofer", "startAt": iso(-1700), "endAt": iso(-1490), "label": "Praxis Dr. Sommer", "netMinutes": 210] as [String: Any],
                              ["id": "3", "userEmail": "marco@beispiel.de", "userName": "Marco Weiß", "startAt": iso(-1650), "endAt": iso(-1410), "label": "Kita Sonnenhof", "netMinutes": 240] as [String: Any]]] as [String: Any]
        case "api/timesheet":
            guard query["day"] != nil else { return ["events": []] }
            return ["day": tag(0), "lead": true, "total": 118.52, "rows": [["id": "a", "email": "anna@beispiel.de", "name": "Anna Berger", "label": "Büro am Stadtpark", "status": "done", "startAt": iso(-330), "endAt": iso(-120), "minutes": 210, "wage": 54.25] as [String: Any],
                                                                            ["id": "b", "email": "lena@beispiel.de", "name": "Lena Hofer", "label": "Praxis Dr. Sommer", "status": "running", "startAt": iso(-95), "minutes": 95, "wage": 64.27] as [String: Any]]] as [String: Any]
        case "api/devices":
            return ["company": ["sites": [["id": "o1", "name": "Praxis Dr. Sommer"], ["id": "o2", "name": "Büro am Stadtpark"]]] as [String: Any], "me": ["role": "lead"], "guides": [["kind": "Scheuersaugmaschine", "steps": ["Warnschild aufstellen und Akku prüfen.", "Frischwasser einfüllen, Mittel mit wenig Schaum dosieren."], "care": ["Tanks leeren und offen trocknen lassen"], "safety": "Nie ohne Warnschild fahren."] as [String: Any]], "devices": [
                ["id": "g1", "name": "Akku-Sauger", "kind": "Akku-Sauger", "siteId": "o1", "siteName": "Praxis Dr. Sommer", "count": 2, "due": "ok"] as [String: Any],
                ["id": "g2", "name": "Große Bodenmaschine", "kind": "Scheuersaugmaschine", "brand": "Kärcher", "model": "BD 50/50", "siteId": "o2", "siteName": "Büro am Stadtpark", "due": "bald", "maintenanceDate": tag(9), "defects": [["id": "d1", "text": "Saugt das Wasser nicht mehr richtig auf", "byName": "Anna", "at": iso(-900)]]] as [String: Any],
                ["id": "g3", "name": "Bohnermaschine", "kind": "Bohnermaschine", "siteId": "o1", "siteName": "Praxis Dr. Sommer", "due": "ok", "loan": ["siteName": "Kita Sonnenhof", "from": tag(-1), "until": tag(3), "byName": "Lena Hofer", "back": "fahrer"]] as [String: Any],
                ["id": "g4", "name": "Stehleiter, 6 Stufen", "kind": "Leiter", "siteId": "o2", "siteName": "Büro am Stadtpark", "due": "ok"] as [String: Any],
                ["id": "g5", "name": "Transporter LA-GW 210", "kind": "Fahrzeug", "due": "faellig"] as [String: Any],
                ["id": "g6", "name": "Wagen mit Eimern", "kind": "Reinigungswagen", "siteId": "o1", "siteName": "Praxis Dr. Sommer", "due": "ok"] as [String: Any]]] as [String: Any]
        case "api/keys":
            return ["role": "lead", "keys": [["id": "1", "siteName": "Praxis Dr. Sommer", "label": "Haupteingang", "holderName": "Lena Hofer", "holderEmail": "lena@beispiel.de"], ["id": "2", "siteName": "Praxis Dr. Sommer", "label": "Keller"], ["id": "3", "siteName": "Kita Sonnenhof", "label": "Tor", "note": "Klemmt etwas, fest drehen"]]] as [String: Any]
        case "api/signs/BEISPIEL22":
            return ["company": "Sauber GmbH", "site": "Praxis Dr. Sommer", "room": "Empfang", "team": ["lead": false, "site": "Praxis Dr. Sommer", "room": "3", "index": 2, "focus": "Glastür innen und außen", "reports": [["id": "r1", "text": "Seife oder Papier fehlt", "again": 2]] as [[String: Any]], "note": ["text": "Schlüssel für den Spender liegt in der Küche", "name": "Marco"], "items": [
                ["task": "a", "area": "1", "title": "Tresen und Telefone abwischen", "done": true], ["task": "a", "area": "2", "title": "Boden wischen", "hint": "Hinter dem Tresen steht der Eimer", "done": false], ["task": "b", "area": "3", "title": "Papierkörbe leeren", "done": false]] as [[String: Any]]] as [String: Any]]
        case "api/ratings":
            return ["lead": true, "avg": 4.4, "count": 38, "before": 4.1, "dist": [21, 11, 4, 2, 0], "weeks": [3.8, 4.0, 3.9, 4.2, 4.1, 4.3, 4.0, 4.4, 4.5, 4.3, 4.6, 4.7],
                    "sites": [["name": "Kita Sonnenhof", "avg": 3.9, "count": 11, "rooms": [["name": "WC", "avg": 3.4, "count": 5], ["name": "Gruppenraum", "avg": 4.3, "count": 6]]] as [String: Any], ["name": "Praxis Dr. Sommer", "avg": 4.7, "count": 27, "rooms": [["name": "Empfang", "avg": 4.8, "count": 16]]] as [String: Any]],
                    "items": [["id": "1", "site": "Praxis Dr. Sommer", "room": "Empfang", "stars": 5, "tags": ["frisch", "ordentlich"], "text": "Heute richtig schön hier. Danke!", "at": iso(-90)] as [String: Any], ["id": "2", "site": "Kita Sonnenhof", "room": "WC", "stars": 2, "tags": ["muell"], "text": "Der Eimer war seit gestern voll.", "at": iso(-900)] as [String: Any], ["id": "3", "site": "Praxis Dr. Sommer", "room": "WC", "stars": 4, "tags": ["voll"], "text": "", "at": iso(-2800), "praised": 2] as [String: Any]]] as [String: Any]
        case "api/signs":
            return ["on": true, "show": true, "rooms": ["Behandlungsraum 1", "WC", "Empfang", "Küche"].enumerated().map { i, n in ["id": "\(i)", "name": n, "code": "BEISPIEL2\(i)"] }]
        case "api/rooms" where query["site"] != nil:
            return ["rooms": [["id": "1", "name": "Behandlungsraum 1", "focus": "Griffe und Lichtschalter"], ["id": "2", "name": "WC", "focus": "Armaturen und Fugen"], ["id": "3", "name": "Empfang"], ["id": "4", "name": "Küche"], ["id": "5", "name": "Flur"]], "today": tag(0), "canEdit": true, "tarif": "ultra", "starter": ["WC", "Küche", "Empfang", "Flur"]] as [String: Any]
        case "api/notifications":
            return ["unread": 6, "notifications": [["id": "8", "kind": "shift.start", "title": "Marco hat noch nicht begonnen", "body": "Kita Sonnenhof, geplant ab 07:00 Uhr", "level": "dringend", "createdAt": iso(-12)], ["id": "9", "kind": "contract.deadline", "title": "Frist am Objekt Praxis Dr. Sommer", "body": "Kündigen geht noch bis 15.01.2027.", "level": "wichtig", "createdAt": iso(-20)], ["id": "1", "kind": "chat.message", "title": "Anna Berger", "body": "Danke euch, bis morgen", "createdAt": iso(-30)], ["id": "12", "kind": "chat.message", "title": "Anna Berger", "body": "Schlüssel liegt im Kasten", "createdAt": iso(-32)], ["id": "14", "kind": "chat.message", "title": "Anna Berger", "body": "Bin fertig", "createdAt": iso(-34)], ["id": "2", "kind": "shift.end", "title": "Anna hat die Schicht beendet", "body": "2:30 Std., Büro am Stadtpark", "createdAt": iso(-90)], ["id": "3", "kind": "material", "title": "Material bestellt", "body": "Glasreiniger, 4 Flaschen", "createdAt": iso(-60 * 40), "readAt": iso(-60 * 30)]]] as [String: Any]
        case "api/wishes": return ["wishes": [["id": "1", "text": "Bitte eine Karte mit allen Objekten.", "status": "in_arbeit"], ["id": "2", "text": "Dunkler Modus wäre schön.", "status": "live"]]]
        case "api/admin/overview":
            return ["members": [["name": "Lena Hofer", "email": "lena@beispiel.de", "active": ["status": "running", "startAt": iso(-95), "label": "Praxis Dr. Sommer"], "todayPlan": [["label": "Praxis Dr. Sommer", "startTime": "08:00", "endTime": Szenen.schalter("-laden") ? "12:00" : "23:00"]]] as [String: Any],
                                ["name": "Anna Berger", "email": "anna@beispiel.de", "active": ["status": "paused", "startAt": iso(-200), "breakStartedAt": iso(-9), "label": "Büro am Stadtpark"]] as [String: Any],
                                ["name": "Marco Weiß", "email": "marco@beispiel.de", "todayPlan": [["label": "Kita Sonnenhof", "startTime": "14:00", "endTime": "16:30"]]] as [String: Any]]]
        case "api/objects":
            if query["mine"] != nil {
                let chef: [String: Any] = ["company": "Glanzwerk Landshut", "name": "Stefan Huber", "email": "stefan@beispiel.de"]
                return ["mine": ["site": "Praxis Dr. Sommer", "address": "Altstadt 12, 84028 Landshut", "employer": chef, "shifts": 9, "hours": 21.5, "hoursMonth": 21.5, "hourlyRate": 15.0, "earned": 322.5, "earnedMonth": 322.5, "lastAt": iso(-1440),
                                 "next": [["date": tag(0), "startTime": "14:00", "endTime": "17:00"], ["date": tag(1), "startTime": "08:00", "endTime": "12:00"]]] as [String: Any]]
            }
            if query["id"] != nil {
                return ["object": ["site": ["name": "Praxis Dr. Sommer", "address": "Altstadt 12, 84028 Landshut", "lat": 48.5369, "lng": 12.1522],
                                   "people": [["email": "lena@beispiel.de", "name": "Lena Hofer", "hourlyRate": 15.0, "assigned": true], ["email": "anna@beispiel.de", "name": "Anna Berger", "assigned": true]],
                                   "tasks": [["id": "t", "title": "Fenster im Wartezimmer", "forEmail": "lena@beispiel.de", "date": tag(0), "progress": ["done": 1, "total": 3]] as [String: Any], ["id": "t2", "title": "Konferenzraum für den Kundentermin vorbereiten", "priority": "hoch", "date": tag(0), "progress": ["done": 0, "total": 2]] as [String: Any], ["id": "t3", "title": "Flur saugen und wischen", "forEmail": "anna@beispiel.de", "date": tag(-1), "progress": ["done": 2, "total": 2]] as [String: Any]], "numbers": ["shifts": 14, "hours": 42.0, "byPerson": [["email": "lena@beispiel.de", "minutes": 1980, "shifts": 11], ["email": "anna@beispiel.de", "minutes": 540, "shifts": 3]]],
                                   "file": ["contract": ["billing": "pauschale", "amount": 890.0], "customer": ["company": "Praxis Dr. Sommer", "contactName": "Dr. Eva Sommer", "phone": "0871 123456", "email": "praxis@beispiel.de"]],
                                   "economics": ["revenue": 890.0, "labor": 495.0, "laborComplete": false, "margin": 395.0, "marginPct": 44.4, "billing": "pauschale", "amount": 890.0]] as [String: Any]]
            }
            return ["objects": [["id": "o1", "name": "Praxis Dr. Sommer", "city": "Landshut", "customer": "Dr. Eva Sommer", "team": 4, "openTasks": 2, "weekMs": 30_600_000.0, "todayTasks": 5, "todayDone": 2, "crew": leute, "liveNow": [["name": "Lena Hofer", "email": "lena@beispiel.de", "startAt": iso(-95)]]] as [String: Any],
                                ["id": "o2", "name": "Büro am Stadtpark", "city": "Landshut", "team": 1, "absent": 1, "crew": [leute[1]]] as [String: Any]]]
        case "api/admin/calendar":
            let wo = ["Praxis Dr. Sommer", "Büro am Stadtpark", "Kita Sonnenhof"]
            return ["members": leute.enumerated().map { i, p -> [String: Any] in
                var m = p
                m["entries"] = [0, 2, 3, 5].map { d in ["id": "\(i)\(d)", "date": tag(d + (i == 2 ? 1 : 0)), "startTime": "0\(7 + i):00", "endTime": "1\(i):30", "label": wo[i], "title": wo[i], "createdAt": iso(-9000)] as [String: Any] }
                m["shifts"] = [1, 2, 4, 5].map { d in ["id": "s\(i)\(d)", "date": tag(-d), "status": "done", "label": wo[i]] }
                return m
            }]
        case "api/region": return ["region": ["country": "DE", "state": "BY"], "chosen": true, "holidays": [String(tag(0).prefix(4)) + "-12-25": "1. Weihnachtstag", String(tag(0).prefix(4)) + "-12-26": "2. Weihnachtstag"]] as [String: Any]
        case "api/wissen":
            let de: [[String: String]] = [["id": "BW", "name": "Baden-Württemberg"], ["id": "BY", "name": "Bayern"], ["id": "BE", "name": "Berlin"], ["id": "BB", "name": "Brandenburg"], ["id": "HB", "name": "Bremen"], ["id": "HH", "name": "Hamburg"], ["id": "HE", "name": "Hessen"], ["id": "MV", "name": "Mecklenburg-Vorpommern"], ["id": "NI", "name": "Niedersachsen"], ["id": "NW", "name": "Nordrhein-Westfalen"], ["id": "RP", "name": "Rheinland-Pfalz"], ["id": "SL", "name": "Saarland"], ["id": "SN", "name": "Sachsen"], ["id": "ST", "name": "Sachsen-Anhalt"], ["id": "SH", "name": "Schleswig-Holstein"], ["id": "TH", "name": "Thüringen"]]
            let at: [[String: String]] = [["id": "1", "name": "Burgenland"], ["id": "2", "name": "Kärnten"], ["id": "3", "name": "Niederösterreich"], ["id": "4", "name": "Oberösterreich"], ["id": "5", "name": "Salzburg"], ["id": "6", "name": "Steiermark"], ["id": "7", "name": "Tirol"], ["id": "8", "name": "Vorarlberg"], ["id": "9", "name": "Wien"]]
            let ch: [[String: String]] = [["id": "AG", "name": "Aargau"], ["id": "AI", "name": "Appenzell Innerrhoden"], ["id": "AR", "name": "Appenzell Ausserrhoden"], ["id": "BE", "name": "Bern"], ["id": "BL", "name": "Basel-Landschaft"], ["id": "BS", "name": "Basel-Stadt"], ["id": "FR", "name": "Freiburg"], ["id": "GE", "name": "Genf"], ["id": "GL", "name": "Glarus"], ["id": "GR", "name": "Graubünden"], ["id": "JU", "name": "Jura"], ["id": "LU", "name": "Luzern"], ["id": "NE", "name": "Neuenburg"], ["id": "NW", "name": "Nidwalden"], ["id": "OW", "name": "Obwalden"], ["id": "SG", "name": "St. Gallen"], ["id": "SH", "name": "Schaffhausen"], ["id": "SO", "name": "Solothurn"], ["id": "SZ", "name": "Schwyz"], ["id": "TG", "name": "Thurgau"], ["id": "TI", "name": "Tessin"], ["id": "UR", "name": "Uri"], ["id": "VD", "name": "Waadt"], ["id": "VS", "name": "Wallis"], ["id": "ZG", "name": "Zug"], ["id": "ZH", "name": "Zürich"]]
            let laender: [[String: Any]] = [["id": "DE", "name": "Deutschland", "stateWord": "Bundesland", "states": de] as [String: Any], ["id": "AT", "name": "Österreich", "stateWord": "Bundesland", "states": at] as [String: Any], ["id": "CH", "name": "Schweiz", "stateWord": "Kanton", "states": ch] as [String: Any]]
            let feiertage: [[String: String]] = [["date": String(tag(0).prefix(4)) + "-12-25", "name": "1. Weihnachtstag"], ["date": String(tag(0).prefix(4)) + "-12-26", "name": "2. Weihnachtstag"], ["date": String(tag(0).prefix(4)) + "-12-31", "name": "Silvester (kein Feiertag)"]]
            let regeln: [[String: String]] = [["id": "r1", "icon": "sanduhr", "title": "Pause ab 6 Stunden", "value": "30 Minuten", "text": "Wer länger als sechs Stunden arbeitet, macht mindestens 30 Minuten Pause.", "source": "ArbZG § 4", "url": "https://www.gesetze-im-internet.de/arbzg/__4.html"],
                              ["id": "r2", "icon": "uhr", "title": "Höchstens am Tag", "value": "10 Stunden", "text": "Mehr als zehn Stunden am Tag sind nicht erlaubt.", "source": "ArbZG § 3", "url": "https://www.gesetze-im-internet.de/arbzg/__3.html"],
                              ["id": "r3", "icon": "kalender", "title": "Ruhezeit", "value": "11 Stunden", "text": "Zwischen zwei Schichten liegen mindestens elf Stunden.", "source": "ArbZG § 5", "url": "https://www.gesetze-im-internet.de/arbzg/__5.html"],
                              ["id": "r4", "icon": "geld", "title": "Mindestlohn", "value": "Gesetzlich geregelt", "text": "Beispieltext.", "source": "MiLoG", "url": "https://www.gesetze-im-internet.de/milog/"]]
            let gesetze: [[String: String]] = [["title": "Arbeitszeitgesetz", "text": "Pausen, Ruhezeiten, Höchstzeiten", "url": "https://www.gesetze-im-internet.de/arbzg/"]]
            let kurse: [[String: Any]] = [["id": "grundlagen", "title": "Vier-Farben-System", "text": "Welches Tuch wohin", "icon": "putzmittel", "tone": "blue", "lessons": [["title": "Rot", "points": ["WC"]], ["title": "Gelb", "points": ["Waschbecken"]]], "quiz": [[String: Any]]()] as [String: Any],
                                ["id": "chemie", "title": "Sicher mit Reinigern", "text": "Dosieren und mischen", "icon": "wischmop", "tone": "teal", "lessons": [["title": "Dosieren", "points": ["Kappe"]]], "quiz": [[String: Any]]()] as [String: Any],
                                ["id": "maschinen", "title": "Schlüssel und Zugang", "text": "Was tun, wenn", "icon": "schluessel", "tone": "pink", "lessons": [["title": "Verlust", "points": ["Melden"]], ["title": "Alarm", "points": ["Ruhe"]], ["title": "Abschließen", "points": ["Prüfen"]]], "quiz": [[String: Any]]()] as [String: Any]]
            var alles: [String: Any] = ["countries": laender, "holidays": feiertage, "rules": regeln, "laws": gesetze, "courses": kurse]
            alles["region"] = ["country": "DE", "state": "BY", "countryName": "Deutschland", "stateName": "Bayern"]
            alles["canEdit"] = true
            alles["stand"] = "Dezember 2026"
            alles["done"] = ["grundlagen"]
            alles["articles"] = [[String: Any]]()
            return alles
        case "api/connectors": return ["mcpUrl": "https://stundello.com/api/mcp", "aiMode": "regeln", "masterPrompt": "Du arbeitest mit Stundello.", "tokens": [["id": "1", "label": "Claude", "active": true]]] as [String: Any]
        case "api/connectors/activity":
            let plan: [String: Any] = ["id": "1", "kind": "aktion", "clientKey": "claude", "client": "Claude", "tool": "schifta_schedule_create", "title": "Einsatz angelegt", "status": "abgeschlossen", "createdAt": iso(-14), "updatedAt": iso(-14), "proof": ["no": 218, "sum": "9f3ac1b7e204"],
                                       "ref": ["type": "shift", "id": "10", "email": "anna@beispiel.de", "name": "Anna Berger", "date": tag(1), "startTime": "08:00", "endTime": "12:00", "place": "Praxis Dr. Sommer", "told": true] as [String: Any]]
            let aufgabe: [String: Any] = ["id": "2", "kind": "aktion", "clientKey": "chatgpt", "client": "ChatGPT", "tool": "schifta_task_create", "title": "Aufgabe angelegt", "status": "abgeschlossen", "createdAt": iso(-52), "updatedAt": iso(-52),
                                          "ref": ["type": "task", "id": "t9", "email": "lena@beispiel.de", "name": "Lena Hofer", "date": tag(0), "place": "Fenster im Wartezimmer"] as [String: Any]]
            return ["items": [plan, aufgabe], "connections": [["id": "1", "label": "Claude", "client": "Claude", "key": "claude", "mine": true, "lastUsedAt": iso(-14)] as [String: Any], ["id": "2", "label": "ChatGPT", "client": "ChatGPT", "key": "chatgpt", "mine": true, "lastUsedAt": iso(-52)] as [String: Any]]] as [String: Any]
        case "api/connectors/rights": return SzenenC.rechte
        case "api/privacy" where Szenen.aktiv == 178: return ["isCompanyOwner": true, "aiConsentAt": iso(-900)] as [String: Any]
        case "api/connectors/wishes": return ["wishes": [], "own": "sofort", "company": "sofort", "lead": true] as [String: Any]
        case "api/materials": return SzenenD.material
        case "api/chat" where query["with"] != nil && SzenenD.aktiv: return SzenenD.gespraech
        case "api/chat":
            return ["conversations": [["person": ["name": "Anna Berger", "email": "anna@beispiel.de"], "unread": 2, "lastMessage": ["body": "Bin gleich fertig, Schlüssel liegt im Kasten.", "createdAt": iso(-12), "fromEmail": "anna@beispiel.de"]] as [String: Any],
                                      ["person": ["name": "Alle im Team", "email": "room:alle", "role": "room", "members": leute] as [String: Any], "unread": 0, "lastMessage": ["body": "Frohe Weihnachten euch allen!", "createdAt": iso(-1600), "fromEmail": "leitung@beispiel.de", "fromName": "Stefan Huber"]] as [String: Any],
                                      ["person": ["name": "Kita Sonnenhof", "email": "room:kita", "role": "room", "site": "Kita Sonnenhof", "members": leute] as [String: Any], "unread": 0] as [String: Any],
                                      ["person": ["name": "Marco Weiß", "email": "marco@beispiel.de"], "unread": 0, "lastMessage": ["body": "Passt, danke dir", "createdAt": iso(-6000), "fromEmail": "marco@beispiel.de"]] as [String: Any]]]
        case "api/chat/ansagen": return ["lead": true, "items": [["id": "1", "title": "Neue Handschuhe im Lager", "body": "Bitte ab Montag die blauen nehmen.", "fromName": "Stefan", "createdAt": iso(-400), "mine": true]]] as [String: Any]
        case "api/contracts":
            return ["contracts": [["id": "1", "client": "Büro am Stadtpark", "site": "Büro am Stadtpark", "service": "unterhalt", "billing": "stunden", "hourlyRate": 34.5, "hoursPerMonth": 62.0, "rhythm": "Mo bis Fr", "noticeMonths": 3.0, "startDate": "2025-03-01", "contactName": "Jan Keller", "contactEmail": "keller@beispiel.de"] as [String: Any],
                                  ["id": "2", "client": "Kita Sonnenhof", "site": "Kita Sonnenhof", "service": "glas", "billing": "pauschal", "monthlyFee": 420.0, "rhythm": "Monatlich", "noticeMonths": 1.0, "startDate": "2025-03-01"] as [String: Any],
                                  ["id": "3", "client": "Praxis Dr. Sommer", "site": "Praxis Dr. Sommer", "service": "unterhalt", "billing": "pauschal", "monthlyFee": 1890.0, "status": "gekuendigt", "startDate": "2025-03-01"] as [String: Any]]]
        case "api/profile": return ["me": ["name": "Lena Hofer", "email": "lena@beispiel.de", "phone": "+49 163 1234567", "about": "Ich mag es, wenn es glänzt.", "startDate": "2024-04-01", "weeklyHours": 30.0, "vacationDays": 24, "hourlyRate": 15.0] as [String: Any]]
        case "api/employers": return ["employers": [["id": "beispiel", "name": "Glanzwerk Landshut", "role": "worker", "active": true, "contactName": "Stefan Huber"] as [String: Any]]]
        case "api/wages": return ["lines": [["month": "2026-11", "status": "ausgezahlt", "amount": 1240.5]]]
        case "api/privacy": return ["isCompanyOwner": true]
        case "api/auth/providers": return ["google": true, "appleApp": true]
        default: return nil
        }
    }
}
#endif
