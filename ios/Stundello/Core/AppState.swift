import SwiftUI

enum AppPhase {
    case launching
    case signedOut
    case signedIn
}

/// Sicht auf die App: folgt der Rolle, die der Server liefert.
enum Lens {
    case worker
    case admin
    case client
}

enum AppTheme: String, CaseIterable {
    case system
    case light
    case dark

    var scheme: ColorScheme? {
        switch self {
        case .system: return nil
        case .light: return .light
        case .dark: return .dark
        }
    }

    var label: String {
        switch self {
        case .system: return T("System")
        case .light: return T("Hell")
        case .dark: return T("Dunkel")
        }
    }
}

/// Zustand der App: Sitzung, Konto, Firma und die Daten, die mehrere
/// Ansichten teilen (Schichten, Aufgaben, Plan). Jede Liste zeigt zuerst
/// den gemerkten Stand und wird dann frisch geladen.
@MainActor
final class AppState: ObservableObject {
    @Published var phase: AppPhase = .launching
    @Published var me: MeUser? { didSet { keepSavedFace() } }
    /// Eben selbst gespeichertes Profilbild. Antwortet der Server noch zwei Minuten lang mit dem alten Stand, bleibt trotzdem das neue
    /// stehen (A6, Stefan, 29.12.2026, 22:24: „Avatar erstellt, wird nicht angezeigt").
    var savedFace: (mail: String, url: String?, at: Date)?
    private func keepSavedFace() {
        guard let s = savedFace, Date().timeIntervalSince(s.at) < 120, var m = me, m.email == s.mail, m.avatarUrl != s.url else { return }
        m.avatarUrl = s.url
        me = m
    }
    @Published var company: CompanyResponse?
    /// Seitenmenü (15.12.2026): offen/zu, gewählter Tab und Ziel, das das Dashboard öffnen soll.
    @Published var menuOpen = false
    @Published var selectedTab = 0
    /// Gescanntes Raum-Schild, öffnet sein Fenster (RoomSigns.swift).
    @Published var sign: SignCode?
    /// Der Plan soll sich im Monat öffnen (Kalender-Knopf auf „Heute").
    @Published var planAsMonth = false
    @Published var homeRoute: HomeRoute?
    /// Ziel einer angetippten Nachricht (NoteRouting.swift).
    @Published var noteTarget: NoteTarget?
    /// Bericht eines Rundgangs, den eine Mitteilung öffnen soll (Kennung).
    @Published var walkWanted: String?
    /// Im Kalender gewählter Tag; das Plus oben plant genau dafür.
    @Published var planDay: Date?
    /// Zählt hoch, wenn über das Plus geplant wurde, damit der Kalender neu lädt.
    @Published var planTick = 0
    /// Langes Drücken aufs Profilbild: Foto ändern bzw. Konto bearbeiten in „Mehr“.
    @Published var pickAvatarRequest = false
    @Published var editAccountRequest = false
    /// Auftraggeber: offenes Gespräch mit der Leitung (ClientHome.swift).
    @Published var leadChat: ChatPerson?
    /// Profil-Blatt mit allen eigenen Daten (Tipp auf Bild oder Name).
    @Published var profileOpen = false
    /// Frage aus dem Plus-Blatt, die Aven beim Öffnen gleich beantwortet.
    var avenDraft: String?
    @Published var shifts: [Shift] = []
    @Published var tasks: [SchiftaTask] = []
    @Published var schedule: [ScheduleEntry] = []
    @Published var inboxUnread: Int = 0
    /// Neueste ungelesene Mitteilung, für „Neues" auf Heute.
    @Published var inboxLatest: AppNotification?
    @Published var chatUnread: Int = 0
    /// Seiten mit eigenem Eingabefeld unten (Chat-Gespräch): die Such-Kapsel bleibt weg, sonst liegt sie über dem Feld.
    /// Seiten mit eigenem Eingabefeld unten (Chat, Aushänge) blenden Suche und Leiste aus. Jede meldet sich selbst an und ab; mit einem
    /// einfachen Schalter blieb die Suche beim Wechsel zwischen zwei solchen Seiten manchmal weg (Stefan, 31.12.2026, 11:16).
    @Published var barHiders: Set<UUID> = []
    var hideSearch: Bool { !barHiders.isEmpty }
    @Published var isDemo: Bool
    @Published var theme: AppTheme
    /// Marktplatz eingeschaltet (auf diesem Gerät). Wirkt nur zusammen mit einem bezahlten Tarif.
    @Published var marketChosen: Bool = UserDefaults.standard.bool(forKey: "schifta.markt-an") {
        didSet { UserDefaults.standard.set(marketChosen, forKey: "schifta.markt-an") }
    }
    /// Die Leitung sieht die App wie eine Kraft. Bleibt über Neustarts, gilt nur auf diesem Gerät.
    @Published var staffView: Bool = UserDefaults.standard.bool(forKey: "schifta.sicht-kraft") {
        didSet { UserDefaults.standard.set(staffView, forKey: "schifta.sicht-kraft") }
    }
    @Published var busyShift: Bool = false
    /// Kurze Meldung für die Person (Fehler der API im Wortlaut).
    @Published var notice: String?
    /// Standort-Pflicht der Firma nicht erfüllt: Hinweis mit Weg in die Einstellungen (`locationBlockAlert`).
    @Published var locationBlocked = false
    /// Der Server startet die Schicht nur am Objekt (lib/startgate): das Blatt fragt, was los ist (`FarStartSheet`).
    @Published var farStart: FarStart?
    /// Die Firma verlangt den unterschriebenen Vertrag vor der ersten Schicht (J4): Blatt „Erst unterschreiben".
    @Published var signFirst = false
    /// „Heute außer Plan hier arbeiten": dieses Objekt darf heute ohne den geplanten Einsatz starten.
    var unplannedOK: String?
    /// Schicht per Stimme starten (Punkt 62, 02.01.2027): der Mensch hat es Nello in der App gesagt, Nello hat das Objekt zugeordnet.
    /// „Heute" übernimmt den Wunsch, setzt ihn sofort auf nil und löst den Start über seine eigene Taste mit allen Sperren aus
    /// (Ort, Zeit, Freigabe). Nimmt ihn niemand, springt nach gut einer Sekunde `VoiceStartHost` ein. Nie vom Konnektor gesetzt.
    @Published var voiceStart: VoiceStart?
    /// Name des Objekts, dessen Start-Taste gerade kurz „gedrückt" aussehen soll.
    @Published var voicePress: String?
    /// Tipps ohne Netz, die noch zum Server müssen (OfflineStamps.swift). Die Schicht steht trotzdem schon richtig da.
    @Published private(set) var waiting: [OfflineStamp] = []
    /// Gerade geht etwas davon raus.
    @Published private(set) var sending = false
    /// Gemerkter Start → Schicht auf dem Server, sobald er angekommen ist.
    private var born: [String: String] = [:]
    private var retry: Task<Void, Never>?
    private let net = NetWatch()
    private var online = true
    /// Gilt die Standort-Pflicht für mich? Die Firma verlangt ihn beim Start von Angestellten (Stefan, 22.12.2026).
    var mustLocate: Bool { !isDemo && (company?.company?.mustLocate ?? false) }

    let api = APIClient.shared
    let location: LocationManager

    private static let demoKey = "schifta.demo"
    private static let themeKey = "schifta.darstellung"

    /// Der laufende Zustand der App. Für Ansichten, die ohne Umgebung gezeichnet werden: Gesichter auf der Karte verlieren sie beim
    /// Kameraflug, das war ein Absturz (27.12.2026).
    static weak var current: AppState?

    init() {
        defer { AppState.current = self }
        location = LocationManager()
        isDemo = UserDefaults.standard.bool(forKey: AppState.demoKey)
        theme = AppTheme(rawValue: UserDefaults.standard.string(forKey: AppState.themeKey) ?? "") ?? .light
    }

    // MARK: Abgeleitetes

    /// Leitet diese Person wirklich eine Firma? Unabhängig davon, welche Sicht sie gerade gewählt hat.
    var leads: Bool { me?.role == "lead" && company?.company != nil }

    var lens: Lens {
        // Die Leitung kann sich die App aus der Sicht der Kraft ansehen (Stefan, 30.12.2026, 04:03): dieselbe Person,
        // dieselben eigenen Daten, nur die Ansicht der Kraft. Der Server prüft Rechte weiter selbst.
        if leads { return staffView ? .worker : .admin }
        if company?.myMemberRole == "client" { return .client }
        return .worker
    }

    /// Ohne Firma und auf eigene Rechnung unterwegs: Der Marktplatz ist die Startseite.
    /// Der Marktplatz ist erst einmal draußen (Stefan, 30.12.2026, 14:12): es bleibt eine Zeile „Marktplatz ansehen" mit
    /// Einführung. Eingeschaltet wird er dort, und nur mit einem bezahlten Tarif. Erst dann steht er überall in der App.
    /// Wer ohne Firma auf eigene Rechnung arbeitet, hat ihn wie bisher: für diese Konten ist er die Startseite.
    /// 31.12.2026, 03:33: ganz heraus, auch die Zeile (`AppConfig.marketInApp`). Der Code bleibt.
    var marketAllowed: Bool { AppConfig.marketInApp && company?.market != false }
    private var freeAccount: Bool { company != nil && company?.company == nil && company?.freelance == true }
    var paidPlan: Bool { (company?.company?.mine ?? "free") != "free" }
    var marketOn: Bool { marketAllowed && (freeAccount || (marketChosen && paidPlan)) }
    var isFree: Bool { freeAccount && marketAllowed }
    /// Noch kein eigenes Bild: gar keins oder nur der erste Avatar, den der Server aus dem Namen gemacht hat.
    var needsFace: Bool {
        guard let me else { return false }
        let now = me.avatarUrl ?? ""
        return now.isEmpty || now == me.avatarGuess
    }

    /// Ohne Firma und noch keinen Weg gewählt.
    var needsWay: Bool { company != nil && company?.company == nil && !isFree }

    var firstName: String {
        let full = (me?.name ?? "").trimmingCharacters(in: .whitespaces)
        return full.split(separator: " ").first.map(String.init) ?? ""
    }

    var sites: [JobSite] {
        // 0/0 heißt: keine genaue Adresse bekannt. Dann gibt es keinen Punkt auf der Karte.
        (company?.company?.sites?.items ?? []).map { s in
            guard s.lat == 0, s.lng == 0 else { return s }
            var copy = s
            copy.lat = nil
            copy.lng = nil
            return copy
        }
    }
    var activeShift: Shift? { shifts.first { $0.isActive } }

    func setTheme(_ value: AppTheme) {
        theme = value
        UserDefaults.standard.set(value.rawValue, forKey: AppState.themeKey)
    }

    private func setDemo(_ value: Bool) {
        isDemo = value
        UserDefaults.standard.set(value, forKey: AppState.demoKey)
    }

    // MARK: Start

    /// Beim Öffnen: Sitzung prüfen. Mit gemerktem Stand steht die App sofort.
    func bootstrap() async {
        guard api.hasSessionCookie else {
            phase = .signedOut
            return
        }
        if let cachedUser = api.cached(MeResponse.self, key: "me")?.user {
            me = cachedUser
            loadCached()
            phase = .signedIn
        }
        do {
            // Beides gleichzeitig holen, sonst wartet der erste Start zweimal hintereinander.
            let first = phase != .signedIn
            async let firm: Void = firstCompany(first)
            let res: MeResponse = try await api.get("api/auth/me", cacheKey: "me")
            await firm
            if let user = res.user {
                me = user
                if waiting.isEmpty { openWaiting() }
                if phase != .signedIn {
                    phase = .signedIn
                }
                await refreshAll()
            } else {
                // Eine einzelne leere Antwort meldet niemanden ab (Stefan, 29.12.2026, A2: „einfach aus der App geworfen"): kurz warten
                // und noch einmal fragen. Erst wenn der Server es bestätigt, geht es zur Anmeldung.
                try? await Task.sleep(nanoseconds: 1_200_000_000)
                let again: MeResponse = try await api.get("api/auth/me", cacheKey: "me")
                if let user = again.user {
                    me = user
                    if company == nil { await refreshCompany() }
                    phase = .signedIn
                    await refreshAll()
                } else {
                    clearLocal()
                    phase = .signedOut
                }
            }
            startFailed = false
        } catch {
            // Angemeldet, aber gerade kein Netz und kein gemerkter Stand (das iPhone räumt ihn bei wenig Speicher weg): das sagen und
            // noch einmal versuchen lassen. Vorher stand hier die Anmeldung, als wäre man abgemeldet.
            if phase != .signedIn { startFailed = true }
        }
    }
    /// Der Start kam nicht durch, die Anmeldung liegt aber noch auf dem Gerät.
    @Published var startFailed = false

    private func firstCompany(_ needed: Bool) async { if needed { await refreshCompany() } }

    private func loadCached() {
        company = api.cached(CompanyResponse.self, key: "company")
        openWaiting()
        shifts = OfflineStamp.merge(api.cached(ShiftsResponse.self, key: "shifts")?.shifts?.items ?? [], waiting)
        tasks = api.cached(TasksResponse.self, key: "tasks")?.tasks?.items ?? []
        schedule = api.cached(ScheduleResponse.self, key: "schedule")?.entries?.items ?? []
    }

    private func clearLocal() {
        #if DEBUG
        // Im Beispiel („Zustände") abmelden heißt nie, das echte Konto abmelden: beide teilen sich Anmeldung und Speicher.
        if Szenen.aktiv != nil { return }
        #endif
        startFailed = false
        api.clearCookies()
        ResponseCache.clear()
        Push.shared.forget()
        setDemo(false)
        savedFace = nil
        me = nil
        // Was noch wartet, bleibt für dieses Konto auf dem iPhone liegen.
        retry?.cancel()
        waiting = []
        born = [:]
        working = [:]
        PictureStore.clear()
        company = nil
        shifts = []
        tasks = []
        schedule = []
        inboxUnread = 0
        chatUnread = 0
        profileOpen = false
        leadChat = nil
    }

    // MARK: Anmelden und Abmelden

    /// Demo-Zugang: `POST /api/auth/demo` mit `{ "as": "admin" | "worker" }`.
    func signInDemo(asWorker: Bool) async throws {
        let _: OKResponse = try await api.request("POST", "api/auth/demo", body: ["as": asWorker ? "worker" : "admin"])
        // Das Beispiel-Konto ist direkt nach dem Anlegen manchmal einen Moment nicht lesbar: dann kurz warten und noch einmal.
        do { try await enter(demo: true) } catch { try await Task.sleep(nanoseconds: 1_500_000_000); try await enter(demo: true) }
        // Sicherheitsnetz (22.12.2026): Liefert die Ablage kurz noch den alten Stand, steht die Demo-Firma nicht da und
        // die App zeigte „Wie arbeitest du?". Dann ein paar Mal nachfragen und alles neu laden, statt so stehen zu bleiben.
        guard company?.company == nil else { return }
        for _ in 0..<6 where company?.company == nil {
            try? await Task.sleep(nanoseconds: 1_500_000_000)
            await refreshCompany()
        }
        if company?.company != nil { await refreshAll() }
    }

    /// Code anfordern: `POST /api/auth/code/request`. Zurück kommt die Kennung der Mail für `codeMailState`.
    func requestCode(email: String) async throws -> String? {
        struct Sent: Decodable { var ticket: String? }
        let sent: Sent = try await api.request("POST", "api/auth/code/request", body: ["email": email])
        return sent.ticket
    }

    /// Kam die Mail mit dem Code an? „unzustellbar", „angekommen", „unterwegs" oder „unbekannt" (A3).
    func codeMailState(email: String, ticket: String) async -> String {
        struct Answer: Decodable { var state: String? }
        let a: Answer? = try? await api.request("POST", "api/auth/code/status", body: ["email": email, "ticket": ticket])
        return a?.state ?? "unbekannt"
    }

    /// Code prüfen und anmelden: `POST /api/auth/code/verify`.
    /// Für ein neues Konto verlangt der Server den Namen (Grund „name“).
    func verifyCode(email: String, code: String, name: String) async throws {
        var body: [String: Any] = ["email": email, "code": code]
        let trimmed = name.trimmingCharacters(in: .whitespaces)
        if !trimmed.isEmpty { body["name"] = trimmed }
        let _: OKResponse = try await api.request("POST", "api/auth/code/verify", body: body)
        try await enterSurely()
    }

    /// Anmelden mit Google oder Apple: Einmal-Code aus dem Browser-Fenster gegen eine Sitzung tauschen.
    func signInWeb(_ web: GoogleSignIn, provider: String) async throws {
        let got = try await web.run(provider)
        let _: OKResponse = try await api.request("POST", "api/auth/native", body: ["code": got.code, "verifier": got.verifier])
        try await enterSurely()
    }

    /// Anmelden mit Apple: Der Server prüft Apples Unterschrift und gibt eine Sitzung.
    func signInApple(_ proof: AppleSignInKey.Proof) async throws {
        let _: OKResponse = try await api.request("POST", "api/auth/native/apple", body: ["idToken": proof.idToken, "code": proof.code, "nonce": proof.nonce, "name": proof.name])
        try await enterSurely()
    }

    /// Die Anmeldung steht, nur der erste Abruf danach kann hängen bleiben: noch einmal, bevor ein Fehler erscheint. Der Code gilt
    /// ja nur einmal, ein zweiter Tipp auf „Anmelden" würde ihn sonst ablehnen.
    private func enterSurely() async throws {
        do { try await enter(demo: false) } catch { try await Task.sleep(nanoseconds: 1_200_000_000); try await enter(demo: false) }
    }

    private func enter(demo: Bool) async throws {
        ResponseCache.clear()
        let res: MeResponse = try await api.get("api/auth/me", cacheKey: "me")
        guard let user = res.user else {
            throw APIError.unauthorized(message: T("Die Anmeldung hat nicht geklappt. Bitte versuch es noch einmal."))
        }
        setDemo(demo)
        me = user
        notice = nil
        openWaiting()
        await refreshCompany()
        phase = .signedIn
        await refreshAll()
    }

    /// Nach Arbeitgeber-Wechsel oder Beitritt: Rolle, Firma und Daten frisch holen.
    func reloadAccount() async {
        ResponseCache.clear()
        if let res: MeResponse = try? await api.get("api/auth/me", cacheKey: "me"), let user = res.user { me = user }
        selectedTab = 0
        await refreshAll()
    }

    /// Abmelden: `POST /api/auth/logout`, danach alles Lokale entfernen.
    func signOut() async {
        // Für den Hinweis „Meinst du …?" beim nächsten Anmelden (LoginView).
        if let mail = me?.email.lowercased(), mail.contains("@") { UserDefaults.standard.set(mail, forKey: "loginMail") }
        await Push.shared.leave()
        _ = try? await api.raw("POST", "api/auth/logout")
        clearLocal()
        phase = .signedOut
    }

    /// Nach einer Konto-Löschung: nur lokal aufräumen, der Server hat die Sitzung beendet.
    func leaveAfterDeletion() {
        clearLocal()
        phase = .signedOut
    }

    private var confirmingSignOut = false

    /// Eine einzelne Absage des Servers meldet niemanden ab: erst wenn eine zweite Nachfrage sie bestätigt.
    private func confirmSignedOut() {
        guard !confirmingSignOut else { return }
        confirmingSignOut = true
        Task {
            defer { confirmingSignOut = false }
            try? await Task.sleep(nanoseconds: 1_200_000_000)
            do {
                let res: MeResponse = try await api.get("api/auth/me")
                if res.user != nil { return }
            } catch {
                guard let e = error as? APIError, e.isUnauthorized else { return }
            }
            guard phase == .signedIn else { return }
            clearLocal()
            notice = T("Deine Sitzung ist abgelaufen. Bitte melde dich neu an.")
            phase = .signedOut
        }
    }

    /// Fehler einordnen: Bei abgelaufener Sitzung geht es zurück zur Anmeldung.
    @discardableResult
    func handle(_ error: Error) -> String {
        if error is CancellationError { return "" }
        if let apiError = error as? APIError, apiError.isUnauthorized, phase == .signedIn {
            confirmSignedOut()
            return ""
        }
        return error.localizedDescription
    }

    /// Etwas Wichtiges ging nicht: das Problem-Pop-up mit „Nochmal", Nachricht an uns und Nello, statt nur einer kurzen Meldung.
    func trouble(_ error: Error, _ place: String, retry: @escaping () -> Void) {
        let text = handle(error)
        guard !text.isEmpty else { return }
        Haptics.notify(.error)
        if !ProblemDoor.shared.open(Problem(error: text, place: place, retry: retry), state: self) { notice = text }
    }

    /// Zum Plan immer über den eigenen Reiter. Vorher öffnete er sich auf „Heute", und die Leiste unten blieb dort stehen.
    func openPlan() {
        homeRoute = nil
        selectedTab = lens == .admin ? 3 : lens == .client ? 1 : 2
    }

    // MARK: Laden

    func refreshAll() async {
        // Zuerst das, was ohne Netz getippt wurde: sonst zeigt der Server noch den alten Stand.
        await sendWaiting()
        async let a: Void = refreshCompany()
        async let b: Void = refreshShifts()
        async let c: Void = refreshTasks()
        async let d: Void = refreshSchedule()
        async let e: Void = refreshBadges()
        _ = await (a, b, c, d, e)
        await ProblemBox.flush(self)
    }

    /// `GET /api/company`
    func refreshCompany() async {
        do {
            let res: CompanyResponse = try await api.get("api/company", cacheKey: "company")
            company = res
        } catch {
            handle(error)
        }
    }

    /// `GET /api/shifts`
    private var shiftVersion = 0

    func refreshShifts() async {
        do {
            for attempt in 0..<3 {
                let before = shiftVersion
                let res: ShiftsResponse = try await api.get("api/shifts", cacheKey: "shifts")
                // Eine Antwort, die vor einem Tipp losging, darf ihn nicht wieder rückgängig machen.
                guard before == shiftVersion || attempt == 2 else { continue }
                let fresh = OfflineStamp.merge(res.shifts?.items ?? [], waiting)
                if fresh != shifts { shifts = fresh }
                return
            }
        } catch {
            handle(error)
        }
    }

    /// `GET /api/tasks`
    func refreshTasks() async {
        do {
            let res: TasksResponse = try await api.get("api/tasks", cacheKey: "tasks")
            let fresh = res.tasks?.items ?? []
            if fresh != tasks { tasks = fresh }
            if tasksFailed { tasksFailed = false }
        } catch {
            if !(error is CancellationError), !tasksFailed { tasksFailed = true }
            handle(error)
        }
    }

    /// `GET /api/schedule`
    func refreshSchedule() async {
        do {
            let res: ScheduleResponse = try await api.get("api/schedule", cacheKey: "schedule")
            let fresh = res.entries?.items ?? []
            if fresh != schedule { schedule = fresh }
            // Die nächsten Einsätze liegen schon bereit, wenn man sie antippt.
            let next = nextShiftEntries
            Task { await ShiftInfoModel.warm(next) }
        } catch {
            handle(error)
        }
    }

    /// Ungelesenes für die Zeichen an Eingang und Chat.
    func refreshBadges() async {
        if let res: NotificationsResponse = try? await api.get("api/notifications", query: ["box": "inbox", "limit": "20"]) {
            inboxUnread = res.unread ?? 0
            inboxLatest = res.notifications?.items.first(where: { $0.isUnread })
            let key = "schifta.beitritt.gesehen"
            let seen = UserDefaults.standard.stringArray(forKey: key) ?? []
            if joinNews == nil, let n = res.notifications?.items.first(where: { $0.ref?.type == "join" && $0.isUnread && !seen.contains($0.id) && !(lens == .client && $0.ref?.mine == true) }) {
                UserDefaults.standard.set(Array(([n.id] + seen).prefix(60)), forKey: key)
                withAnimation(.schifta) { joinNews = n }
            }
        }
        if lens != .client, let res: ChatOverview = try? await api.get("api/chat") {
            chatUnread = res.totalUnread ?? 0
        }
    }

    // MARK: Schicht

    private func upsert(_ shift: Shift) {
        shiftVersion += 1
        if let index = shifts.firstIndex(where: { $0.id == shift.id }) {
            shifts[index] = shift
        } else {
            shifts.insert(shift, at: 0)
        }
    }

    /// Firma da, aber noch kein Objekt: erst anlegen, dann starten (Stefan, 16.12.2026).
    var needsFirstSite: Bool { company?.company != nil && sites.isEmpty && activeShift == nil }

    /// Schicht starten: `POST /api/shifts` mit Objekt und, falls erlaubt, Standort.
    /// Sagt der Server „zu weit weg" oder „kein Standort", wird einmal frisch gemessen und noch einmal gefragt.
    /// Bleibt es dabei, geht das Blatt `FarStartSheet` auf. `far`: eigener Grund der Leitung.
    /// Ohne Netz läuft die Schicht sofort auf dem iPhone los und wird mit dieser Uhrzeit nachgereicht.
    func startShift(label: String?, far: [String: Any]? = nil) async {
        guard !busyShift else { return }
        // Ohne ein einziges Objekt gibt es nichts zu starten.
        if needsFirstSite {
            if lens == .admin { noteTarget = .site } else { notice = T("Deine Leitung legt zuerst ein Objekt an.") }
            return
        }
        // Pflicht der Firma: ohne erlaubten Standort startet ein Angestellter keine Schicht.
        // Ist er erlaubt und kommt nur kein Punkt (Keller, Tiefgarage), startet die Schicht trotzdem.
        if mustLocate {
            if location.isUndecided { await location.requestAuthorization() }
            if !location.isAllowed {
                Haptics.notify(.warning)
                locationBlocked = true
                return
            }
        }
        busyShift = true
        defer { busyShift = false }
        // Sofort laufen lassen, der Server bestätigt gleich danach.
        let tapped = Date(), stamp = UUID().uuidString
        Haptics.start()
        upsert(Shift(id: "pending-start", status: "running", startAt: ISODate.string(tapped), label: label))
        let geo = await location.currentPoint()
        // Wartet noch etwas aus dem letzten Funkloch, geht das zuerst raus. Die Reihenfolge bleibt.
        if !waiting.isEmpty { await sendWaiting() }
        if !waiting.isEmpty {
            startLater(stamp, tapped, label, geo)
            return
        }
        var body: [String: Any] = ["stampId": stamp]
        if let label, !label.isEmpty { body["label"] = label }
        if let geo { body["geo"] = geo }
        if let far { body["far"] = far }
        do {
            var (data, http) = try await api.raw("POST", "api/shifts", body: body, timeout: 15, accept: [409])
            var no = StartRefusal.read(data, http)
            if no?.asksForPoint == true, location.isAllowed {
                // Der gemerkte Punkt kann alt sein: einmal frisch messen und noch einmal fragen. Klappt das nicht, gilt die erste Antwort.
                if let better = await location.currentPoint(fresh: true) { body["geo"] = better }
                if let again = try? await api.raw("POST", "api/shifts", body: body, timeout: 15, accept: [409]) {
                    data = again.0
                    http = again.1
                    no = StartRefusal.read(data, http)
                }
            }
            dropPending()
            if http.statusCode == 409 {
                if let no, no.asksForPoint {
                    Haptics.notify(.warning)
                    farStart = FarStart(reason: no.reason ?? "", label: label ?? "", site: no.site, distanceM: no.distanceM, limitM: no.limitM, lead: no.lead ?? false)
                    return
                }
                // Kein Einsatz heute an diesem Objekt: Angestellte bitten die Leitung um eine einmalige Freigabe (Stefan, 02.01.2027).
                if no?.reason == "not-planned" {
                    Haptics.notify(.warning)
                    farStart = FarStart(reason: "not-planned", label: label ?? "", site: no?.site)
                    return
                }
                if no?.reason == "unterschrift" {
                    Haptics.notify(.warning)
                    signFirst = true
                    return
                }
                throw APIError.server(message: no?.error ?? T("Es läuft schon eine Schicht."), reason: no?.reason, status: 409)
            }
            if let shift = (try? JSONDecoder().decode(ShiftResponse.self, from: data))?.shift { upsert(shift) }
            farStart = nil
            unplannedOK = nil
            ArrivalNote.cancel()
        } catch {
            if OfflineStamp.later(error) {
                startLater(stamp, tapped, label, geo)
                return
            }
            dropPending()
            await refreshShifts()
            // Läuft schon eine Schicht (doppelt getippt, anderes Gerät): einfach zeigen, nicht meckern.
            if activeShift == nil { trouble(error, T("Schicht starten")) { [weak self] in Task { await self?.startShift(label: label) } } }
        }
    }

    private func dropPending() {
        shiftVersion += 1
        shifts.removeAll { $0.id == "pending-start" }
    }

    // MARK: Ohne Netz

    private func startLater(_ stamp: String, _ at: Date, _ label: String?, _ geo: [String: Any]?) {
        dropPending()
        farStart = nil
        unplannedOK = nil
        ArrivalNote.cancel()
        keep(OfflineStamp(id: stamp, kind: "start", at: at, label: label, geo: geo))
    }

    /// Den gemerkten Stand dieses Kontos aufmachen und auf Netz achten.
    private func openWaiting() {
        waiting = OfflineBox.load(me?.email)
        net.start { [weak self] up in self?.netChanged(up) }
        if !waiting.isEmpty { retryLater() }
    }

    private func netChanged(_ up: Bool) {
        let back = up && !online
        online = up
        if back, !waiting.isEmpty { Task { await sendWaiting() } }
    }

    private func keep(_ stamp: OfflineStamp) {
        waiting.append(stamp)
        OfflineBox.save(waiting, for: me?.email)
        shiftVersion += 1
        shifts = OfflineStamp.merge(shifts, [stamp])
        retryLater()
    }

    /// Nach ein paar Sekunden noch einmal (kurzer Aussetzer), danach höchstens einmal je Minute und nur mit Netz.
    private func retryLater() {
        retry?.cancel()
        retry = Task { [weak self] in
            var pause: UInt64 = 4
            while !Task.isCancelled {
                try? await Task.sleep(nanoseconds: pause * 1_000_000_000)
                guard !Task.isCancelled, let self, !self.waiting.isEmpty else { return }
                if self.online { await self.sendWaiting() }
                pause = 60
            }
        }
    }

    /// Alles Gemerkte der Reihe nach zum Server: `POST /api/shifts/offline`. Doppelt schicken schadet nie.
    func sendWaiting() async {
        guard !sending, !waiting.isEmpty, phase == .signedIn, let mail = me?.email else { return }
        sending = true
        defer { sending = false }
        let body: [String: Any] = ["sentAt": ISODate.string(Date()), "stamps": waiting.prefix(50).map(\.body)]
        guard let (data, _) = try? await api.raw("POST", "api/shifts/offline", body: body, timeout: 20),
              let reply = try? JSONDecoder().decode(OfflineReply.self, from: data), me?.email == mail else { return }
        let done = reply.results?.items ?? []
        guard !done.isEmpty else { return }
        let sent = waiting
        for r in done { if let id = r.shiftId, sent.contains(where: { $0.id == r.id && $0.kind == "start" }) { born[r.id] = id } }
        var rest = sent.filter { w in !done.contains { $0.id == w.id } }
        for i in rest.indices { if let start = rest[i].startId, let id = born[start] { rest[i].shiftId = id; rest[i].startId = nil } }
        waiting = rest
        OfflineBox.save(rest, for: mail)
        // Der Stand vom Server gilt, was noch wartet, liegt weiter darüber. Ein Start, der gerade läuft, bleibt stehen.
        shiftVersion += 1
        let pending = shifts.filter { $0.id == "pending-start" }
        shifts = pending + OfflineStamp.merge(reply.shifts?.items ?? [], rest)
        ResponseCache.write(data, key: "shifts")
        if let no = done.first(where: { $0.status == "refused" }) { refused(no, sent.first { $0.id == no.id }) }
    }

    /// Der Server konnte etwas nicht eintragen: sagen, was, und den Weg zeigen. Nie still verwerfen.
    private func refused(_ no: OfflineReply.Item, _ stamp: OfflineStamp?) {
        Haptics.notify(.warning)
        if stamp?.kind == "start", no.reason == "too-far" || no.reason == "need-location" {
            farStart = FarStart(reason: no.reason ?? "", label: stamp?.label ?? "", site: no.site, distanceM: no.distanceM, limitM: no.limitM, lead: no.lead ?? false)
        } else if stamp?.kind == "start", no.reason == "unterschrift" {
            signFirst = true
        } else {
            notice = no.error ?? T("Das ließ sich nicht eintragen. Bitte trag die Zeit nach.")
        }
    }

    /// App geht zu, während noch etwas wartet: das System schickt es, sobald es Netz gibt.
    func handOver() {
        guard phase == .signedIn, !waiting.isEmpty else { return }
        OfflineCourier.hand(waiting, baseURL: api.baseURL)
    }

    #if DEBUG
    /// Für die Szenen: zeigt gemerkte Tipps, ohne sie abzulegen oder zu senden.
    func preview(waiting list: [OfflineStamp]) {
        waiting = list
        shifts = OfflineStamp.merge(shifts, list)
    }
    #endif

    /// Pause/Weiter sofort anzeigen, bevor der Server antwortet.
    private func optimistic(_ action: String, _ shift: Shift, _ at: Date) -> Shift {
        var copy = shift
        var items = copy.breaks?.items ?? []
        let now = ISODate.string(at)
        if action == "pause" {
            items.append(Period(id: "pending-break", startAt: now, endAt: nil))
            copy.status = "paused"
        } else {
            for i in items.indices where items[i].endAt == nil { items[i].endAt = now }
            copy.status = "running"
        }
        copy.breaks = LossyList(items: items)
        return copy
    }

    /// Pause, Weiter, Beenden: `PATCH /api/shifts` mit `action`.
    /// Standort geht nur beim Beenden mit.
    /// Leiste unten: beim Runterscrollen schmal (nur Zeichen), beim Hochscrollen sofort wieder mit Text.
    @Published var endCeremony: EndCeremony?
    @Published var taskCeremony: TaskCeremony?
    /// Die Aufgaben ließen sich zuletzt nicht laden: die leere Seite sagt das, statt „Keine Aufgaben" zu behaupten.
    @Published var tasksFailed = false
    /// Angenommene Einladung, die noch niemand gesehen hat (JoinOverlay).
    @Published var joinNews: AppNotification?

    /// Falsches Objekt erwischt: laufende Schicht umhängen, die Zeit läuft weiter.
    func moveShift(_ shift: Shift, to name: String) async {
        guard name != shift.label else { return }
        var copy = shift
        copy.label = name
        upsert(copy)
        // Ohne Netz begonnen: dann ändert sich nur der gemerkte Start.
        if let i = waiting.firstIndex(where: { $0.kind == "start" && $0.id == shift.localStart }) {
            waiting[i].label = name
            OfflineBox.save(waiting, for: me?.email)
            return
        }
        do {
            let res: ShiftResponse = try await api.request("PATCH", "api/shifts", body: ["id": shift.id, "action": "edit", "label": name])
            if let updated = res.shift { upsert(updated) }
        } catch {
            notice = handle(error)
            await refreshShifts()
        }
    }

    /// Objekt, für das „Heute" gleich fragen und starten soll.
    @Published var startAsk: String?
    /// „Anderes Objekt wählen" aus dem Blatt „Nicht am Objekt": „Heute" öffnet die Auswahl.
    @Published var pickSiteAsk = false

    /// „Schicht hier starten" am Objekt: zu Heute springen, dort kommt die Frage.
    func startHere(_ name: String) {
        selectedTab = 0
        // Auch hier kommt immer die Frage nach dem Live-Standort (Stefan, 26.12.2026, 23:42).
        startAsk = name
    }

    func shiftAction(_ action: String, shift: Shift, earlyReason: String? = nil) async {
        guard !busyShift else { return }
        busyShift = true
        defer { busyShift = false }
        let tapped = Date(), stamp = UUID().uuidString
        // Ohne Netz begonnen und inzwischen angekommen: ab jetzt gilt die Kennung vom Server.
        var shift = shift
        if let start = shift.localStart, let id = born[start] { shift.id = id }
        if action == "stop" {
            endCeremony = EndCeremony(satz: EndPhrases.next(), duration: Fmt.duration(ms: shift.netMs(now: tapped)), place: shift.label)
        }
        if action == "pause" || action == "resume" { upsert(optimistic(action, shift, tapped)) }
        let geo = action == "stop" ? await location.currentPoint() : nil
        // Wartet noch etwas, geht das zuerst raus. Die Reihenfolge bleibt.
        if !waiting.isEmpty { await sendWaiting() }
        if let start = shift.localStart, let id = born[start] { shift.id = id }
        if !waiting.isEmpty {
            let start = shift.localStart
            actLater(OfflineStamp(id: stamp, kind: action, at: tapped, geo: geo, shiftId: start == nil ? shift.id : nil, startId: start, earlyReason: earlyReason))
            return
        }
        guard !shift.isLocal else {
            // Den Start hat der Server gerade abgelehnt: die Meldung dazu steht schon da.
            if action == "stop" { endCeremony = nil }
            await refreshShifts()
            return
        }
        let known = shift.id, before = shift
        var body: [String: Any] = ["id": known, "action": action, "stampId": stamp]
        if let earlyReason { body["earlyReason"] = earlyReason }
        if let geo { body["geo"] = geo }
        do {
            let (data, _) = try await api.raw("PATCH", "api/shifts", body: body, timeout: 15)
            guard let res = try? JSONDecoder().decode(ShiftResponse.self, from: data) else { throw APIError.unreadable }
            if let updated = res.shift { upsert(updated) }
            if action == "stop" {
                endCeremony?.seal = res.seal; endCeremony?.done = true
                // Steht der Stundenlohn fest, rechnet der Server den Verdienst dieser Schicht aus.
                Task {
                    let day = Fmt.dayKey(before.startDate ?? Date())
                    if let r: DayRowsResponse = try? await api.get("api/timesheet", query: ["day": day, "mine": "1"]), let w = r.rows?.items.first(where: { $0.id == known })?.wage, w > 0 { endCeremony?.wage = w }
                }
            }
        } catch {
            if OfflineStamp.later(error) {
                actLater(OfflineStamp(id: stamp, kind: action, at: tapped, geo: geo, shiftId: known, earlyReason: earlyReason))
                return
            }
            if action == "stop" { endCeremony = nil }
            upsert(before)
            await refreshShifts()
            // Auf einem anderen Gerät schon erledigt: der echte Stand steht jetzt da.
            guard let now = shifts.first(where: { $0.id == known }), now.isActive, now.status == before.status else { return }
            trouble(error, action == "stop" ? T("Schicht beenden") : T("Pause")) { [weak self] in Task { await self?.shiftAction(action, shift: now, earlyReason: earlyReason) } }
        }
    }

    /// Pause, Weiter oder Ende ohne Netz: merken, die Schicht steht trotzdem richtig da.
    private func actLater(_ stamp: OfflineStamp) {
        // Die Anzeige trägt die Pause schon. Erst zurück auf den Stand davor, dann einmal sauber eintragen.
        let target = stamp.target
        if let i = shifts.firstIndex(where: { $0.id == target }) {
            if stamp.kind == "pause" {
                shifts[i].breaks?.items.removeAll { $0.id == "pending-break" }
                shifts[i].status = "running"
            } else if stamp.kind == "resume" {
                shifts[i].status = "paused"
            }
        }
        keep(stamp)
        if stamp.kind == "stop" { endCeremony?.offline = true; endCeremony?.done = true }
    }

    // MARK: Live

    /// Zählt hoch, wenn die App wieder geöffnet wird; Ansichten mit eigenen Daten hören darauf.
    @Published var livePulse = 0
    private var openedOnce = false
    /// Wer gerade eine laufende Schicht hat (nur für die Leitung): der grüne Punkt am Profilbild.
    @Published var working: [String: WorkingNow] = [:]

    func refreshWorking() async {
        struct Who: Decodable { var working: LossyList<WorkingNow>? }
        guard lens == .admin else { if !working.isEmpty { working = [:] }; return }
        if let w: Who = try? await api.get("api/live", query: ["who": "1"]) {
            let now = Dictionary((w.working?.items ?? []).map { ($0.email.lowercased(), $0) }, uniquingKeysWith: { a, _ in a })
            if now != working { working = now }
        }
    }

    /// Kein Dauer-Puls mehr (Stefan, 27.12.2026: „stell das unbedingt aus“, Vercel-Kosten): vorher fragte die App
    /// alle 4 Sekunden den Server. Jetzt einmal je Öffnen; `refreshAll` holt beim Zurückkehren den ganzen Stand.
    func refreshOnOpen() async {
        await refreshWorking()
        if openedOnce { livePulse += 1 }
        openedOnce = true
    }

    // MARK: Aufgaben

    /// Alles abhaken, speichern und an die Leitung geben. Liefert, wie viele Bescheid bekommen haben; nil = Fehler.
    func finishTask(_ taskId: String, photo: UIImage? = nil) async -> Int? {
        do {
            var body: [String: Any] = ["id": taskId, "action": "finish"]
            if let photo {
                guard let url = PhotoEncoder.dataURL(from: photo) else { notice = T("Das Foto ließ sich nicht speichern."); return nil }
                body["photo"] = url
            }
            let res: TaskResponse = try await api.request("PATCH", "api/tasks", body: body)
            if let t = res.task, let i = tasks.firstIndex(where: { $0.id == taskId }) { tasks[i] = t }
            return res.told ?? 0
        } catch {
            notice = handle(error)
            return nil
        }
    }

    /// Eine Aufgabe ändern und den neuen Stand gleich zeigen. Liefert den Fehlertext, nil = hat geklappt.
    private func taskCall(_ taskId: String, _ body: [String: Any]) async -> String? {
        do {
            let res: TaskResponse = try await api.request("PATCH", "api/tasks", body: body.merging(["id": taskId]) { a, _ in a })
            if let t = res.task, let i = tasks.firstIndex(where: { $0.id == taskId }) { withAnimation(.schifta) { tasks[i] = t } }
            return nil
        } catch { return handle(error) }
    }
    /// Abgabe zurückholen, solange noch niemand entschieden hat.
    func withdrawTask(_ taskId: String) async { if let e = await taskCall(taskId, ["action": "withdraw"]) { notice = e } }
    /// Leitung hat die Abgabe geöffnet: die Person sieht „Gesehen".
    func seenTask(_ taskId: String) async { _ = await taskCall(taskId, ["action": "seen"]) }
    /// Abnehmen (mit Sternen) oder zurückgeben (mit Grund und den Bereichen, die noch einmal dran sind).
    func reviewTask(_ taskId: String, ok: Bool, stars: Int, text: String, areas: [String]) async -> String? {
        await taskCall(taskId, ["action": "review", "decision": ok ? "ok" : "back", "stars": stars, "text": text, "areaIds": areas])
    }

    /// Bereich abhaken: `PATCH /api/tasks` mit `action: "toggle"`, `areaId`, `done`.
    func toggleArea(taskId: String, areaId: String) async {
        guard let ti = tasks.firstIndex(where: { $0.id == taskId }),
              let ai = tasks[ti].areas?.items.firstIndex(where: { $0.id == areaId }) else { return }
        let before = tasks[ti]
        let newValue = !(before.areas?.items[ai].isDone ?? false)
        tasks[ti].areas?.items[ai].done = newValue
        do {
            let res: TaskResponse = try await api.request("PATCH", "api/tasks", body: [
                "id": taskId, "action": "toggle", "areaId": areaId, "done": newValue,
            ])
            if let updated = res.task, let index = tasks.firstIndex(where: { $0.id == taskId }) {
                tasks[index] = updated
            }
        } catch {
            if let index = tasks.firstIndex(where: { $0.id == taskId }) { tasks[index] = before }
            notice = handle(error)
        }
    }
}

/// Solange diese Seite zu sehen ist, sind Suche und Leiste weg.
struct HidesBar: ViewModifier {
    @EnvironmentObject private var state: AppState
    @State private var id = UUID()
    func body(content: Content) -> some View {
        content.onAppear { state.barHiders.insert(id) }.onDisappear { state.barHiders.remove(id) }
    }
}
