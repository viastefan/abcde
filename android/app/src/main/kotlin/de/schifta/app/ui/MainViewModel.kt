package de.schifta.app.ui

import de.schifta.app.core.AnnDraft
import de.schifta.app.core.FarStart
import de.schifta.app.core.StartRelease
import de.schifta.app.core.Connectors
import de.schifta.app.core.GoogleLogin
import de.schifta.app.core.AvenLine
import de.schifta.app.core.AiTokenMade
import de.schifta.app.core.AiStatus
import de.schifta.app.core.AiReply
import de.schifta.app.core.AiActivities
import de.schifta.app.core.AiWishes
import de.schifta.app.core.ApiClient
import de.schifta.app.ui.aven.planWall
import de.schifta.app.ui.web.Area
import android.app.Application
import android.net.ConnectivityManager
import android.net.Network
import android.net.Uri
import android.webkit.CookieManager
import android.webkit.WebStorage
import androidx.annotation.StringRes
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import de.schifta.app.R
import de.schifta.app.SchiftaApp
import de.schifta.app.core.AdminOverview
import de.schifta.app.core.Announcements
import de.schifta.app.core.ApiException
import de.schifta.app.core.AppNotification
import de.schifta.app.core.Attachments
import de.schifta.app.core.Cache
import de.schifta.app.core.ChatMessage
import de.schifta.app.core.ChatOverview
import de.schifta.app.core.ChatReply
import de.schifta.app.core.ChatSafety
import de.schifta.app.core.ChatThread
import de.schifta.app.core.CompanyResponse
import de.schifta.app.core.Fmt
import de.schifta.app.core.NotificationsResponse
import de.schifta.app.core.ProfileResponse
import de.schifta.app.core.ScheduleEntry
import de.schifta.app.core.ServerClock
import de.schifta.app.core.Shift
import de.schifta.app.core.SiteRecord
import de.schifta.app.core.Stamp
import de.schifta.app.core.Stamps
import de.schifta.app.core.Task
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.combine
import de.schifta.app.core.Countdown
import de.schifta.app.core.ShiftWidget
import kotlinx.coroutines.flow.receiveAsFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.delay
import kotlinx.coroutines.async
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.KSerializer
import kotlinx.serialization.builtins.ListSerializer
import java.io.File
import java.time.Instant
import java.time.LocalDate
import java.util.UUID

/** Text für eine kurze Meldung: Server-Wortlaut oder ein Text der App. */
sealed interface UiText {
    data class Plain(val text: String) : UiText
    data class Res(@StringRes val id: Int) : UiText
}

fun Throwable.toUiText(): UiText {
    val api = this as? ApiException
    return when {
        api?.serverMessage != null -> UiText.Plain(api.serverMessage)
        api?.isNetwork == true -> UiText.Res(R.string.error_network)
        else -> UiText.Res(R.string.error_generic)
    }
}

sealed interface SessionState {
    data object Loading : SessionState
    data object SignedOut : SessionState
    /** Angemeldet, aber der Server war beim Start nicht erreichbar und es gibt keinen letzten Stand. */
    data object Unreachable : SessionState
    data class SignedIn(val profile: ProfileResponse, val demo: Boolean) : SessionState
}

/**
 * Ein Daten-Stand mit „erst der letzte Stand, dann frisch": zeigt sofort,
 * was zuletzt geladen war, und ersetzt es leise durch die Antwort des Servers.
 */
class Resource<T>(
    private val scope: CoroutineScope,
    private val cache: Cache,
    private val key: String,
    private val serializer: KSerializer<T>,
    private val fetch: suspend () -> T,
) {
    private val _data = MutableStateFlow(cache.read(key, serializer))
    val data: StateFlow<T?> = _data.asStateFlow()
    private val _loading = MutableStateFlow(false)
    val loading: StateFlow<Boolean> = _loading.asStateFlow()
    private val _error = MutableStateFlow<UiText?>(null)
    val error: StateFlow<UiText?> = _error.asStateFlow()
    private var job: Job? = null

    /** Zählt jede Änderung. Eine Antwort, die vor einem Tipp losging, darf ihn nicht wieder rückgängig machen. */
    private var version = 0

    fun refresh() {
        if (job?.isActive == true) return
        job = scope.launch {
            _loading.value = true
            try {
                var tries = 0
                while (true) {
                    val before = version
                    val fresh = fetch()
                    if (version == before || ++tries >= 3) {
                        set(fresh)
                        break
                    }
                }
                _error.value = null
            } catch (e: ApiException) {
                _error.value = e.toUiText()
            } finally {
                _loading.value = false
            }
        }
    }

    fun set(value: T) {
        version++
        _data.value = value
        scope.launch(Dispatchers.IO) { cache.write(key, serializer, value) }
    }

    fun update(transform: (T) -> T) {
        val current = _data.value ?: return
        set(transform(current))
    }
}

class MainViewModel(app: Application) : AndroidViewModel(app) {
    private val container = app as SchiftaApp
    private val api = container.api
    // Steht ganz oben: schon beim Anlegen der Daten-Stände wird die Merkliste gebraucht.
    private val queue = container.queue

    /** null: gerade nicht erreichbar, dann bleibt stehen, was da war. */
    suspend fun teamPlan(from: String, to: String): List<de.schifta.app.core.TeamPlanMember>? {
        val kept = keptPlans
        // Nach einem Abmelden gehört die Antwort noch zum alten Konto: dann landet sie in der alten, verworfenen Ablage.
        return runCatching { api.teamPlan(from, to) }.getOrNull()?.also { kept["$from/$to"] = it }
    }

    /** Wer mit mir zusammen eingeteilt ist; leer, wenn der Abruf scheitert. */
    suspend fun crews(): Map<String, List<de.schifta.app.core.CrewFace>> = runCatching { api.scheduleCrew() }.getOrDefault(emptyMap())

    /** Zuletzt geladener Team-Plan, damit der Plan sofort das ganze Team zeigt. */
    private var keptPlans = java.util.concurrent.ConcurrentHashMap<String, List<de.schifta.app.core.TeamPlanMember>>()
    fun keptTeamPlan(from: String, to: String): List<de.schifta.app.core.TeamPlanMember>? = keptPlans["$from/$to"]

    /** Standort im Einsatz für die Leitung; null: gerade nicht erreichbar, dann bleibt stehen, was da war. */
    suspend fun adminLive(): List<de.schifta.app.core.LiveRow>? = runCatching { api.adminLive().live }.getOrNull()

    suspend fun dayRows(): de.schifta.app.core.DayRows? = runCatching { api.dayRows(de.schifta.app.core.Fmt.dayKey(de.schifta.app.core.Fmt.today())) }.getOrNull()

    suspend fun archive(action: String? = null): de.schifta.app.core.ArchiveState? = runCatching { api.archive(action) }.getOrNull()

    suspend fun allowLive(email: String): Boolean = safetyCall { api.allowLive(email) }

    /** Vollständige Adresse zu einem Pfad der Website. */
    fun webAddress(path: String): String = if (path.startsWith("http")) path else de.schifta.app.BuildConfig.BASE_URL + (if (path.startsWith("/")) path else "/$path")

    suspend fun invite(name: String, email: String, role: String): Result<de.schifta.app.core.InviteAnswer> =
        runCatching { api.invite(name, email, role) }.onSuccess {
            company.refresh()
            overview.refresh()
        }

    suspend fun inviteLink(role: String): Result<String> =
        runCatching { webAddress(api.inviteLink(role).path ?: throw de.schifta.app.core.ApiException(-1, null)) }

    /** Räume des Objekts nach Priorität; null, wenn es keine gibt oder der Abruf scheitert (dann steht einfach nichts da). */
    suspend fun roomsToday(site: String): de.schifta.app.core.RoomsTodaySite? =
        runCatching { api.roomsToday(site).sites.firstOrNull() }.getOrNull()
    private val cache = container.cache

    // Steht vor allem anderen: schon der erste Blick auf die Anmeldung räumt ein altes Gespräch weg.
    /** Gespräch mit Aven, bleibt auf dem Gerät und verschwindet beim Abmelden. */
    private val _aven = MutableStateFlow<List<AvenLine>?>(null)
    val aven: StateFlow<List<AvenLine>?> = _aven.asStateFlow()
    private val _avenPlan = MutableStateFlow<AiReply?>(null)
    val avenPlan: StateFlow<AiReply?> = _avenPlan.asStateFlow()
    private val _avenBusy = MutableStateFlow(false)
    val avenBusy: StateFlow<Boolean> = _avenBusy.asStateFlow()
    private val _aiStatus = MutableStateFlow<AiStatus?>(null)
    val aiStatus: StateFlow<AiStatus?> = _aiStatus.asStateFlow()
    /** Wie [saveProfile], aber auch dann noch, wenn das Blatt schon zu ist. */
    fun keepProfile(field: String, value: String) {
        viewModelScope.launch { if (!saveProfile(field, value)) _messages.trySend(UiText.Res(R.string.error_generic)) }
    }
    /** Verbundene KIs und was sie eingetragen haben. Geladen wird beim Öffnen und beim Zurückkommen, nie im Takt. */
    private val _ki = MutableStateFlow<AiActivities?>(null)
    val ki: StateFlow<AiActivities?> = _ki.asStateFlow()
    /** Wann zuletzt ein Satz an die eigene KI ging (Uhr des Servers). */
    private var kiSent: Long? = null
    /** Laufende Frage; nur sie lässt sich anhalten, nie etwas schon Bestätigtes. */
    private var avenJob: Job? = null

    /** Ein Feld des eigenen Profils speichern; true, wenn es geklappt hat. Danach steht der neue Stand überall. */
    suspend fun saveProfile(field: String, value: String): Boolean =
        runCatching { api.saveProfile(field, value) }.isSuccess && loadProfile(showUnreachable = false)

    // Eigenes Bild (26.12.2026, 13:52): Foto, gestalteter Avatar oder nur die Anfangsbuchstaben.
    private suspend fun bytes(uri: Uri): ByteArray? =
        withContext(Dispatchers.IO) { runCatching { getApplication<Application>().contentResolver.openInputStream(uri)?.use { it.readBytes() } }.getOrNull() }
    suspend fun readPhoto(uri: Uri) = bytes(uri)?.let { withContext(Dispatchers.Default) { Attachments.decode(it, 1200) } }
    suspend fun setAvatarPhoto(uri: Uri): Boolean {
        val jpeg = bytes(uri)?.let { withContext(Dispatchers.Default) { Attachments.face(it) } }
        if (jpeg == null) {
            say(UiText.Res(R.string.file_failed))
            return false
        }
        return face { api.saveFace(photo = "data:image/jpeg;base64," + android.util.Base64.encodeToString(jpeg, android.util.Base64.NO_WRAP)) }
    }
    /** Eine Figur als eigenes Bild (Stefan, 31.12.2026, 02:39): frei, ohne Grund dahinter, wie am iPhone 512 Punkte mit etwas Rand. */
    suspend fun setAvatarFigure(res: Int): Boolean {
        val png = withContext(Dispatchers.Default) {
            runCatching {
                val src = android.graphics.BitmapFactory.decodeResource(getApplication<android.app.Application>().resources, res) ?: return@runCatching null
                val side = 512
                val inner = (side * 0.9f).toInt()
                val out = android.graphics.Bitmap.createBitmap(side, side, android.graphics.Bitmap.Config.ARGB_8888)
                val at = (side - inner) / 2
                android.graphics.Canvas(out).drawBitmap(src, null, android.graphics.Rect(at, at, at + inner, at + inner), android.graphics.Paint(android.graphics.Paint.FILTER_BITMAP_FLAG))
                java.io.ByteArrayOutputStream().also { out.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, it) }.toByteArray()
            }.getOrNull()
        }
        if (png == null) {
            say(UiText.Res(R.string.file_failed))
            return false
        }
        return face { api.saveFace(photo = "data:image/png;base64," + android.util.Base64.encodeToString(png, android.util.Base64.NO_WRAP)) }
    }
    suspend fun saveAvatar(make: Map<String, String>): Boolean = face { api.saveFace(make = make) }
    suspend fun clearAvatar(): Boolean = face { api.saveFace() }
    suspend fun avatarMake(): Map<String, String>? = runCatching { api.avatarMake() }.getOrNull()
    private suspend fun face(block: suspend () -> Unit): Boolean = safetyCall(block).also {
        if (it) {
            loadProfile(showUnreachable = false)
            company.refresh()
        }
    }

    /** Profilkarte laden; ohne Netz bleibt die Karte bei Name und Foto. */
    suspend fun profileCard(email: String?) = runCatching { api.profileCard(email) }.getOrNull()
    val settings = container.settings
    val location = container.location

    private val _session = MutableStateFlow<SessionState>(SessionState.Loading)
    val session: StateFlow<SessionState> = _session.asStateFlow()
    private val myself get() = (_session.value as? SessionState.SignedIn)?.profile?.me
    /** Eigene Adresse, um sich selbst in Listen als „Ich" zu zeigen. */
    val myEmail: String get() = myself?.email.orEmpty()

    /** Kurze Meldungen (unten eingeblendet). */
    private val _messages = Channel<UiText>(Channel.BUFFERED)
    val messages = _messages.receiveAsFlow()

    /** Läuft gerade eine Aktion an der Schicht (Start, Pause, Ende)? */
    private val _shiftBusy = MutableStateFlow(false)
    val shiftBusy: StateFlow<Boolean> = _shiftBusy.asStateFlow()

    // Daten-Stände — entstehen neu bei jeder Anmeldung.
    lateinit var shifts: Resource<List<Shift>> private set
    lateinit var company: Resource<CompanyResponse> private set
    lateinit var looks: Resource<List<SiteRecord>> private set
    lateinit var schedule: Resource<List<ScheduleEntry>> private set
    lateinit var tasks: Resource<List<Task>> private set
    lateinit var chats: Resource<ChatOverview> private set
    lateinit var inbox: Resource<NotificationsResponse> private set
    lateinit var overview: Resource<AdminOverview> private set
    lateinit var ausfall: Resource<de.schifta.app.core.AusfallResponse> private set
    lateinit var safety: Resource<ChatSafety> private set
    lateinit var announcements: Resource<Announcements> private set

    /** Fotos aus dem Chat. */
    val images get() = container.images

    private val _thread = MutableStateFlow<ChatThread?>(null)
    val thread: StateFlow<ChatThread?> = _thread.asStateFlow()
    private var threadEmail: String? = null
    private var threadVersion = 0

    // ── Countdown auf dem Sperrbildschirm ───────────────────────────────

    private var countJob: Job? = null
    private val countOn = MutableStateFlow(settings.countdown)

    private fun watchCountdown() {
        countJob?.cancel()
        val mine = shifts.data
        val plan = schedule.data
        countJob = viewModelScope.launch {
            combine(_session, mine, plan, countOn, overview.data) { s, a, b, on, team ->
                // Die Leitung sieht im Widget, wer gerade arbeitet, alle anderen ihren nächsten Einsatz.
                val busy = if ((s as? SessionState.SignedIn)?.profile?.me?.isLead == true) team?.members?.filter { it.active != null }?.map { it.name.ifBlank { it.email }.trim().substringBefore(' ') } else null
                Triple(on && s is SessionState.SignedIn && s.profile.me?.isClient != true, a to b, busy)
            }.collectLatest { (on, own, busy) ->
                val (a, b) = own
                // Kurz sammeln: beim Öffnen kommen mehrere Antworten nacheinander.
                delay(700)
                Countdown.sync(container, on, a, b)
                // Das Widget zeigt denselben Stand, auch wenn der Countdown aus ist.
                val who = _session.value
                ShiftWidget.save(container, who is SessionState.SignedIn && who.profile.me?.isClient != true, a, b, busy)
            }
        }
    }

    fun setCountdown(on: Boolean) {
        settings.countdown = on
        countOn.value = on
    }

    private val _startWanted = MutableStateFlow<String?>(null)
    /** Objekt aus „Schicht starten" auf dem Sperrbildschirm. „Heute" fragt dann nur noch kurz nach. */
    val startWanted: StateFlow<String?> = _startWanted.asStateFlow()
    fun wantStart(site: String?) { if (site != null) _startWanted.value = site.take(120) }
    fun startAsked() { _startWanted.value = null }

    private val _siteAsk = MutableStateFlow(false)
    /** „Anderes Objekt wählen" im Blatt „Nicht am Objekt": „Heute" öffnet dann die Auswahl. */
    val siteAsk: StateFlow<Boolean> = _siteAsk.asStateFlow()
    fun askSite(on: Boolean) { _siteAsk.value = on }
    private val _avenDraft = MutableStateFlow<String?>(null)
    /** Beispielsatz von einer Seite: er steht im Feld bereit, geschickt wird erst mit dem Tipp des Nutzers. */
    val avenDraft: StateFlow<String?> = _avenDraft.asStateFlow()
    fun suggest(text: String?) { _avenDraft.value = text }

    private val _tabWanted = MutableStateFlow<String?>(null)
    /** Reiter, der aufgehen soll, etwa aus einer Nachricht. */
    val tabWanted: StateFlow<String?> = _tabWanted.asStateFlow()
    fun wantTab(name: String) { _tabWanted.value = name }
    fun tabShown() { _tabWanted.value = null }

    private val _sign = MutableStateFlow<String?>(null)
    /** Gescanntes Raum-Schild (`stundello://raum/CODE`). Von außen kommt nur der Code, nichts anderes wird übernommen. */
    val sign: StateFlow<String?> = _sign.asStateFlow()
    fun wantSign(data: android.net.Uri?) {
        if (data?.scheme != "stundello" || data.host != "raum") return
        val code = data.lastPathSegment.orEmpty().uppercase()
        if (Regex("[0-9A-Z]{10}").matches(code)) _sign.value = code
    }
    fun signShown() { _sign.value = null }

    init {
        createResources()
        api.onSessionLost = { viewModelScope.launch { confirmLost() } }
        start()
    }

    private fun createResources() {
        shifts = Resource(viewModelScope, cache, "shifts", ListSerializer(Shift.serializer())) {
            // Erst nachreichen, was noch wartet, dann lesen. Was liegen bleibt, steht über dem Stand vom Server.
            if (queue.stamps.value.isNotEmpty()) queue.lane.withLock { queue.send() }
            withWaiting(api.shifts())
        }
        company = Resource(viewModelScope, cache, "company", CompanyResponse.serializer()) { api.company().also { c -> Area.marketOn = c.market; de.schifta.app.ui.components.Figures.leads = c.members.filter { it.memberRole == "admin" }.map { it.email.lowercase() }.toSet() } }
        looks = Resource(viewModelScope, cache, "looks", ListSerializer(SiteRecord.serializer())) { api.sites() }
        schedule = Resource(viewModelScope, cache, "schedule", ListSerializer(ScheduleEntry.serializer())) { api.schedule() }
        tasks = Resource(viewModelScope, cache, "tasks", ListSerializer(Task.serializer())) { api.tasks() }
        chats = Resource(viewModelScope, cache, "chats", ChatOverview.serializer()) { api.conversations() }
        inbox = Resource(viewModelScope, cache, "inbox", NotificationsResponse.serializer()) { api.notifications() }
        overview = Resource(viewModelScope, cache, "overview", AdminOverview.serializer()) { api.overview() }
        ausfall = Resource(viewModelScope, cache, "ausfall", de.schifta.app.core.AusfallResponse.serializer()) { api.ausfall() }
        safety = Resource(viewModelScope, cache, "safety", ChatSafety.serializer()) { api.chatSafety() }
        announcements = Resource(viewModelScope, cache, "ansagen", Announcements.serializer()) {
            // Kein Zutritt (Auftraggeber sehen keine Team-Ansagen): kein Fehler, es gibt für sie nur keine.
            try {
                api.announcements()
            } catch (e: ApiException) {
                if (e.status == 403) Announcements() else throw e
            }
        }
        watchCountdown()
    }

    // ── Sitzung ─────────────────────────────────────────────────────────

    private fun start() {
        if (!container.session.hasSession) {
            _session.value = SessionState.SignedOut
            forgetAven()
            return
        }
        val cached = cache.read("profile", ProfileResponse.serializer())
        if (cached?.me != null) enter(cached, settings.demo)
        viewModelScope.launch { loadProfile(showUnreachable = cached?.me == null) }
    }

    /** Angemeldet: zuerst die Merkliste dieses Kontos aufschlagen, dann die App zeigen. */
    private fun enter(profile: ProfileResponse, demo: Boolean) {
        queue.open(profile.me?.email)
        if (queue.stamps.value.isNotEmpty()) {
            if (shifts.data.value == null) shifts.set(withWaiting(emptyList()))
            queue.schedule()
        }
        _session.value = SessionState.SignedIn(profile, demo)
    }

    private suspend fun loadProfile(showUnreachable: Boolean): Boolean {
        return try {
            val profile = api.profile()
            if (profile.me == null) throw ApiException(-1, null)
            cache.write("profile", ProfileResponse.serializer(), profile)
            enter(profile, settings.demo)
            true
        } catch (e: ApiException) {
            if (e.isUnauthorized) {
                // onSessionLost räumt auf.
            } else if (showUnreachable) {
                _session.value = SessionState.Unreachable
            }
            false
        }
    }

    fun retryStart() {
        _session.value = SessionState.Loading
        viewModelScope.launch { loadProfile(showUnreachable = true) }
    }

    private var confirming = false

    /** Eine einzelne Absage des Servers meldet niemanden ab: erst wenn eine zweite Nachfrage sie bestätigt. */
    private suspend fun confirmLost() {
        if (confirming || _session.value is SessionState.SignedOut) return
        confirming = true
        try {
            delay(1_200)
            val gone = try {
                api.profile().me == null
            } catch (e: ApiException) {
                e.isUnauthorized
            }
            if (gone) dropSession(R.string.session_expired)
        } finally {
            confirming = false
        }
    }

    private fun dropSession(@StringRes message: Int?) {
        if (_session.value is SessionState.SignedOut) return
        container.session.clear()
        cache.clear()
        keptPlans = java.util.concurrent.ConcurrentHashMap()
        container.images.clear()
        clearWeb()
        settings.clearAccount()
        _thread.value = null
        threadEmail = null
        createResources()
        queue.open(null)
        _session.value = SessionState.SignedOut
        forgetAven()
        if (message != null) _messages.trySend(UiText.Res(message))
    }

    /** Eingebettete Bereiche: nichts von diesem Konto bleibt auf dem Gerät. */
    private fun clearWeb() {
        // Ohne System-WebView gibt es auch nichts zu löschen.
        runCatching {
            CookieManager.getInstance().removeAllCookies(null)
            WebStorage.getInstance().deleteAllData()
        }
    }

    fun sessionCookie(): String? = container.session.cookiePair()

    /** Die Web-Ansicht hat die Anmeldung verloren: gilt sie noch? Wenn nicht, räumt `onSessionLost` auf. */
    fun checkSession() {
        viewModelScope.launch { loadProfile(showUnreachable = false) }
    }

    /** „Demo ansehen": Beispieldaten, als Mitarbeiter oder als Leitung. */
    suspend fun demoLogin(asWorker: Boolean): UiText? = signIn(demo = true) { api.demoLogin(asWorker) }

    /** Welche Anbieter der Server eingerichtet hat. */
    suspend fun providers(): de.schifta.app.core.ProvidersResponse = runCatching { api.providers() }.getOrDefault(de.schifta.app.core.ProvidersResponse())

    private val _googleError = MutableStateFlow<UiText?>(null)
    val googleError: StateFlow<UiText?> = _googleError
    private var googleListening = false

    /** Nimmt den Rückweg aus dem Browser entgegen und meldet an. Einmal beim Start der Activity aufrufen. */
    fun listenGoogle() {
        if (googleListening) return
        googleListening = true
        viewModelScope.launch {
            GoogleLogin.result.collect { r ->
                if (r == null) return@collect
                _googleError.value = null
                val failure = when (r) {
                    is GoogleLogin.Result.Code -> signIn(demo = false) { api.nativeLogin(r.code, r.verifier) }
                    GoogleLogin.Result.Failed -> UiText.Res(R.string.google_failed)
                }
                GoogleLogin.consume()
                _googleError.value = failure
            }
        }
    }

    suspend fun requestCode(email: String): UiText? = try {
        api.requestCode(email)
        null
    } catch (e: ApiException) {
        e.toUiText()
    }

    /** Ergebnis der Code-Prüfung: fertig, Name fehlt (neues Konto) oder Fehler. */
    sealed interface VerifyResult {
        data object Done : VerifyResult
        data class NeedName(val message: UiText) : VerifyResult
        data class Failed(val message: UiText) : VerifyResult
    }

    suspend fun verifyCode(email: String, code: String, name: String?): VerifyResult {
        try {
            api.verifyCode(email, code, name)
        } catch (e: ApiException) {
            return if (e.needName) VerifyResult.NeedName(e.toUiText()) else VerifyResult.Failed(e.toUiText())
        }
        val error = signIn(demo = false) { }
        return if (error == null) VerifyResult.Done else VerifyResult.Failed(error)
    }

    private suspend fun demoProfile(): ProfileResponse {
        repeat(3) {
            try {
                return api.profile()
            } catch (e: ApiException) {
                if (e.status != 404) throw e
            }
            delay(1500)
        }
        return api.profile()
    }

    private suspend fun signIn(demo: Boolean, login: suspend () -> Unit): UiText? {
        return try {
            login()
            cache.clear()
            keptPlans = java.util.concurrent.ConcurrentHashMap()
            createResources()
            settings.demo = demo
            // Das Beispiel-Konto ist direkt nach dem Anlegen manchmal einen Moment nicht lesbar: dann kurz warten und noch einmal fragen.
            val profile = if (demo) demoProfile() else api.profile()
            if (profile.me == null) throw ApiException(-1, null)
            cache.write("profile", ProfileResponse.serializer(), profile)
            enter(profile, demo)
            null
        } catch (e: ApiException) {
            e.toUiText()
        }
    }

    fun signOut() {
        viewModelScope.launch {
            api.logout()
            dropSession(null)
        }
    }

    /** Wie „Konto löschen" ausging. */
    sealed interface DeleteResult {
        /** Sofort gelöscht und abgemeldet. */
        data object Gone : DeleteResult
        /** Wer eine Firma führt: nur beantragt, bis dahin läuft alles weiter (Prüfung 7.8). */
        data class Pending(val dueBy: String?) : DeleteResult
        data class Failed(val message: UiText) : DeleteResult
    }

    suspend fun deleteAccount(email: String): DeleteResult = try {
        val answer = api.deleteAccount(email)
        if (answer.pending) {
            DeleteResult.Pending(answer.dueBy)
        } else {
            queue.forget(email)
            dropSession(R.string.account_deleted)
            DeleteResult.Gone
        }
    } catch (e: ApiException) {
        DeleteResult.Failed(e.toUiText())
    }

    /** Lösch-Antrag zurücknehmen. true: der Antrag ist weg. */
    suspend fun cancelDeletion(): Boolean = safetyCall { api.cancelDeletion() }

    /** Was über mich gespeichert ist; bei einem Fehler der Grund. */
    suspend fun privacy(): Result<de.schifta.app.core.PrivacyOverview> = runCatching { api.privacy() }

    /** Fertige Schichten des Teams für die Protokolle; null, wenn der Abruf scheitert. */
    suspend fun teamTimes(): List<de.schifta.app.core.TeamTime>? = runCatching { api.teamTimes() }.getOrNull()

    private val _greeting = MutableStateFlow<String?>(null)
    val greeting: StateFlow<String?> = _greeting.asStateFlow()

    /** Der Satz oben kommt vom Server, nie zweimal derselbe. Die Sätze gibt es nur auf Deutsch. */
    fun loadGreeting(german: Boolean) {
        if (!german) {
            _greeting.value = null
            return
        }
        viewModelScope.launch {
            runCatching { api.greeting(_greeting.value) }.getOrNull()?.takeIf { it.isNotBlank() }?.let { _greeting.value = it }
        }
    }

    // ── Laden ───────────────────────────────────────────────────────────

    fun refreshHome(isLead: Boolean) {
        shifts.refresh()
        company.refresh()
        looks.refresh()
        schedule.refresh()
        tasks.refresh()
        inbox.refresh()
        chats.refresh()
        flushProblems()
        // Auch die Kraft sieht, wenn ihr eigener Einsatz längst begonnen haben sollte.
        ausfall.refresh()
        if (isLead) {
            overview.refresh()
            val (from, to) = de.schifta.app.ui.plan.planMonth(Fmt.today())
            viewModelScope.launch { teamPlan(from, to) }
        }
    }

    // ── Schicht ─────────────────────────────────────────────────────────

    // ── Problem melden ──────────────────────────────────────────────────

    private val _problem = MutableStateFlow<Problem?>(null)
    val problem: StateFlow<Problem?> = _problem.asStateFlow()

    /** Geschüttelt. Steht schon etwas da, bleibt es stehen. */
    fun openProblem() { if (_problem.value == null) _problem.value = Problem() }
    fun closeProblem() { _problem.value = null }

    /** Nachricht an uns. Ohne Netz wartet sie auf dem Gerät und geht mit dem nächsten Laden raus. */
    suspend fun sendProblem(text: String, error: String?, place: String?): Pair<ProblemSent?, UiText?> {
        val body = kotlinx.serialization.json.buildJsonObject {
            put("text", kotlinx.serialization.json.JsonPrimitive(text))
            if (error != null) put("error", kotlinx.serialization.json.JsonPrimitive(error))
            if (place != null) put("where", kotlinx.serialization.json.JsonPrimitive(place))
            put("app", kotlinx.serialization.json.JsonPrimitive("Android " + de.schifta.app.BuildConfig.VERSION_NAME))
            put("device", kotlinx.serialization.json.JsonPrimitive(android.os.Build.MODEL + ", Android " + android.os.Build.VERSION.RELEASE))
        }
        return try {
            api.sendProblem(body)
            ProblemSent.SENT to null
        } catch (e: ApiException) {
            if (!e.isNetwork) return null to e.toUiText()
            settings.problems = (settings.problems + body.toString()).takeLast(10)
            ProblemSent.LATER to null
        }
    }

    private fun flushProblems() {
        val kept = settings.problems
        if (kept.isEmpty()) return
        settings.problems = emptyList()
        viewModelScope.launch {
            kept.forEachIndexed { i, raw ->
                try {
                    api.sendProblem(kotlinx.serialization.json.Json.parseToJsonElement(raw) as kotlinx.serialization.json.JsonObject)
                } catch (e: ApiException) {
                    if (e.isNetwork) {
                        settings.problems = (settings.problems + kept.drop(i)).takeLast(10)
                        return@launch
                    }
                }
            }
        }
    }

    // ── Start, Pause, Ende, auch ohne Netz (ShiftQueue.kt) ──────────────

    val leads: Boolean get() = (_session.value as? SessionState.SignedIn)?.profile?.me?.isLead == true

    /** Tipps, die noch auf dem Gerät liegen. Während einer laufenden Anfrage steht der gerade getippte kurz mit darin. */
    val waiting: StateFlow<List<Stamp>> get() = queue.stamps

    private fun clockGap(): Long = ServerClock.now() - System.currentTimeMillis()
    private fun withWaiting(list: List<Shift>): List<Shift> = Stamps.over(list, queue.stamps.value, clockGap())

    /** Reicht Gemerktes nach: beim Öffnen, wenn das Netz wiederkommt, sonst höchstens einmal je Minute. */
    fun deliverWaiting() {
        if (queue.stamps.value.isEmpty() || _shiftBusy.value) return
        viewModelScope.launch {
            try {
                val fresh = queue.lane.withLock { queue.send() }
                if (fresh != null) shifts.set(withWaiting(fresh)) else shifts.refresh()
            } catch (e: ApiException) {
                // Immer noch kein Netz: alles bleibt liegen.
            }
        }
    }

    private fun stamp(kind: String, shift: String? = null, label: String? = null, early: String? = null, condition: String? = null, note: String? = null): Stamp {
        val start = shift?.let(Stamps::startOf)
        return Stamp(
            id = UUID.randomUUID().toString(), kind = kind, at = Instant.ofEpochMilli(System.currentTimeMillis()).toString(), label = label,
            shiftId = shift.takeIf { start == null }, startId = start, earlyReason = early, condition = condition, note = note,
        )
    }

    /**
     * Ein Tipp an der Schicht: erst auf dem Gerät gesichert und sofort gezeigt, dann zum Server. Kommt keine Antwort, bleibt er liegen und
     * geht später mit seiner echten Uhrzeit raus. Sagt der Server Nein, steht der alte Stand wieder da; [refused] zeigt dann das passende Blatt.
     */
    private fun tap(stamp: Stamp, @StringRes place: Int, locate: Boolean, again: () -> Unit, refused: (ApiException) -> Boolean = { false }, send: suspend (Stamp) -> Shift) {
        if (_shiftBusy.value) return
        _shiftBusy.value = true
        val before = shifts.data.value
        viewModelScope.launch {
            try {
                queue.held = stamp.id
                withContext(Dispatchers.IO) { queue.add(stamp) }
                shifts.set(Stamps.over(before.orEmpty(), listOf(stamp), clockGap()))
                val geo = if (locate) location.current() else null
                val full = if (geo == null) stamp else stamp.copy(geo = geo).also { withContext(Dispatchers.IO) { queue.replace(it) } }
                queue.lane.withLock {
                    if (queue.stamps.value.firstOrNull()?.id == full.id) {
                        val shift = send(full)
                        queue.settle(full.id, shift.id)
                        val local = Stamps.localId(full.id)
                        val rest = shifts.data.value.orEmpty().filter { it.id != local }
                        shifts.set(if (rest.any { it.id == shift.id }) rest.map { if (it.id == shift.id) shift else it } else listOf(shift) + rest)
                    } else {
                        // Es wartet schon etwas: immer hinten anstellen, nie daran vorbei.
                        queue.held = null
                        try {
                            queue.send()?.let { shifts.set(withWaiting(it)) }
                        } catch (e: ApiException) {
                            queue.schedule()
                        }
                    }
                }
            } catch (e: ApiException) {
                if (e.later) {
                    // Gemerkt. „Heute" sagt es in einer Zeile, ein Fehler-Fenster gibt es dafür nicht.
                    queue.schedule()
                } else {
                    queue.settle(stamp.id)
                    val fresh = runCatching { api.shifts() }.getOrNull()
                    val list = fresh?.let(::withWaiting) ?: before
                    if (list != null) shifts.set(list)
                    // Läuft schon eine Schicht (doppelt getippt, anderes Gerät) oder passt der Stand schon: einfach zeigen, nicht meckern.
                    val settled = fresh != null && (e.status == 409 && fresh.any { it.isActive } || e.status == 400 && e.serverMessage?.startsWith("Aktion passt nicht") == true)
                    if (!refused(e) && !settled) _problem.value = Problem(e.toUiText(), getApplication<Application>().getString(place), again)
                }
            } finally {
                queue.held = null
                _shiftBusy.value = false
            }
        }
    }

    private val net = object : ConnectivityManager.NetworkCallback() {
        override fun onAvailable(network: Network) { viewModelScope.launch { deliverWaiting() } }
    }

    private fun watchQueue() {
        runCatching { container.getSystemService(ConnectivityManager::class.java)?.registerDefaultNetworkCallback(net) }
        viewModelScope.launch { queue.delivered.collect { shifts.refresh() } }
        // Was der Server nicht annehmen konnte, sagt die App einmal klar, auch wenn es im Hintergrund passiert ist.
        viewModelScope.launch {
            queue.notes.collect { notes ->
                if (notes.isEmpty()) return@collect
                _problem.value = Problem(UiText.Plain(notes.joinToString("\n")), getApplication<Application>().getString(R.string.offline_place))
                queue.clearNotes()
            }
        }
    }

    override fun onCleared() {
        runCatching { container.getSystemService(ConnectivityManager::class.java)?.unregisterNetworkCallback(net) }
        super.onCleared()
    }

    /** Der Server startet die Schicht nur am Objekt (lib/startgate): das Blatt fragt, was los ist (FarStart.kt). */
    private val _farStart = MutableStateFlow<FarStart?>(null)
    val farStart: StateFlow<FarStart?> = _farStart.asStateFlow()
    fun closeFarStart() { _farStart.value = null }

    /**
     * Start: Standort nur, wenn erlaubt — sonst wird ohne Standort erfasst.
     * Sagt der Server „zu weit weg" oder „kein Standort", geht statt einer Fehlermeldung das Blatt auf.
     * `far`: eigener Grund der Leitung (Grund, Notiz).
     */
    fun startShift(label: String?, withLocation: Boolean, far: Pair<String, String?>? = null) {
        settings.lastLabel = label
        tap(
            stamp("start", label = label), R.string.start_shift, withLocation, again = { startShift(label, withLocation, far) },
            refused = { e ->
                val no = if (e.status == 409) api.startRefusal(e) else null
                if (no != null && (no.reason == "too-far" || no.reason == "need-location")) {
                    _farStart.value = FarStart(no.reason, label.orEmpty(), no.site, no.distanceM, no.limitM, no.lead)
                    true
                } else if (no != null && no.reason == "unterschrift") {
                    _farStart.value = null
                    _signFirst.value = true
                    true
                } else {
                    false
                }
            },
        ) { s ->
            if (withLocation && s.geo == null) _messages.trySend(UiText.Res(R.string.location_none))
            api.startShift(label, s.geo, far, s.id).also { _farStart.value = null }
        }
    }

    private val _signFirst = MutableStateFlow(false)
    /** „Start erst nach Unterschrift" (Schalter der Firma): das Blatt „Erst unterschreiben" führt zum Vertrag. */
    val signFirst: StateFlow<Boolean> = _signFirst.asStateFlow()
    fun signFirstShown() { _signFirst.value = false }

    /** Stand der eigenen Bitte um Freigabe für dieses Objekt, sonst null. */
    suspend fun releaseFor(site: String): StartRelease? =
        runCatching { api.releaseMine() }.getOrNull()?.takeIf { it.usedAt == null && it.site.equals(site, ignoreCase = true) }

    /** Leitung fragen. Gibt die Fehlermeldung zurück oder null, wenn es geklappt hat. */
    suspend fun askRelease(site: String, why: String, note: String?): UiText? = try {
        api.askRelease(site, why, note, location.current())
        null
    } catch (e: ApiException) { e.toUiText() }

    /** Leitung am Objekt: Punkt hierher setzen. Gibt die Fehlermeldung zurück oder null. */
    suspend fun pinSiteHere(site: String): UiText? {
        val geo = location.current() ?: return UiText.Res(R.string.far_need_geo)
        return try {
            api.pinSite(site, geo)
            company.refresh()
            null
        } catch (e: ApiException) { e.toUiText() }
    }

    fun pauseShift(id: String): Unit =
        tap(stamp("pause", id), R.string.pause, locate = false, again = { pauseShift(id) }) { s -> api.shiftAction(id, "pause", s.id) }

    fun resumeShift(id: String): Unit =
        tap(stamp("resume", id), R.string.pause, locate = false, again = { resumeShift(id) }) { s -> api.shiftAction(id, "resume", s.id) }

    /** [early]: warum die Schicht viel früher endet als geplant ("fertig" | "abgebrochen" | "abgeloest" | "anderes"). */
    fun stopShift(id: String, withLocation: Boolean, condition: String?, note: String?, early: String? = null): Unit =
        tap(stamp("stop", id, early = early, condition = condition, note = note), R.string.end_shift, withLocation, again = { stopShift(id, withLocation, condition, note, early) }) { s ->
            api.stopShift(id, s.geo, condition, note, early, s.id)
        }

    // ── Aufgaben ────────────────────────────────────────────────────────

    fun toggleArea(task: Task, areaId: String, done: Boolean) {
        // Sofort zeigen, dann mit der Antwort des Servers abgleichen.
        tasks.update { list ->
            list.map { t ->
                if (t.id != task.id) t else t.copy(areas = t.areas.map { a -> if (a.id == areaId) a.copy(done = done) else a })
            }
        }
        viewModelScope.launch {
            try {
                val fresh = api.toggleArea(task.id, areaId, done)
                tasks.update { list -> list.map { if (it.id == fresh.id) fresh else it } }
            } catch (e: ApiException) {
                _messages.trySend(e.toUiText())
                tasks.refresh()
            }
        }
    }

    /** Abgeben, zurückholen, gesehen. */
    fun taskAction(task: Task, action: String) = updateTask(task.id + action) { api.taskAction(task.id, action) }

    /** Mit dem verlangten Foto abgeben. */
    fun finishWithPhoto(task: Task, uri: Uri) {
        viewModelScope.launch {
            val jpeg = withContext(Dispatchers.IO) { runCatching { getApplication<Application>().contentResolver.openInputStream(uri)?.use { it.readBytes() }?.let(Attachments::cover) }.getOrNull() }
            if (jpeg == null) say(UiText.Res(R.string.file_failed)) else updateTask(task.id + "finish") { api.taskAction(task.id, "finish", jpeg) }
        }
    }

    /** Abnehmen (mit Sternen) oder zurückgeben (stars = null, dann mit Grund). */
    fun reviewTask(task: Task, stars: Int?, text: String) = updateTask(task.id + "review") { api.reviewTask(task.id, stars, text) }

    /** Doppeltes Tippen gibt nicht zweimal ab und nimmt nicht zweimal ab. */
    private val taskBusy = mutableSetOf<String>()

    private fun updateTask(what: String, call: suspend () -> Task) {
        if (!taskBusy.add(what)) return
        viewModelScope.launch {
            try {
                val fresh = call()
                tasks.update { list -> list.map { if (it.id == fresh.id) fresh else it } }
            } catch (e: ApiException) {
                _messages.trySend(e.toUiText())
                tasks.refresh()
            } finally {
                taskBusy.remove(what)
            }
        }
    }

    // ── Chat ────────────────────────────────────────────────────────────

    fun openThread(email: String) {
        if (threadEmail != email) {
            threadEmail = email
            _thread.value = cache.read(threadKey(email), ChatThread.serializer())
        }
    }

    private fun threadKey(email: String) = "thread-" + email.hashCode().toUInt().toString(16)

    /** Verlauf laden und als gelesen markieren. Liefert false bei einem Fehler. */
    suspend fun loadThread(email: String, silent: Boolean): Boolean = try {
        val before = threadVersion
        val fresh = api.thread(email)
        // Wurde inzwischen etwas geschrieben, ist diese Antwort veraltet; die nächste kommt gleich.
        if (threadEmail == email && before == threadVersion) {
            _thread.value = fresh
            withContext(Dispatchers.IO) { cache.write(threadKey(email), ChatThread.serializer(), fresh) }
        }
        if (fresh.messages.any { it.fromEmail.equals(email, ignoreCase = true) && it.readAt == null }) {
            runCatching { api.markThreadRead(email) }
            chats.refresh()
        }
        if (chats.data.value == null) chats.refresh()
        true
    } catch (e: ApiException) {
        if (!silent) _messages.trySend(e.toUiText())
        false
    }

    /** Nachricht senden (POST /api/chat { toEmail, body, files, replyTo }). `quote` ist die Nachricht, auf die geantwortet wird. */
    suspend fun sendMessage(email: String, text: String, files: List<String> = emptyList(), quote: ChatReply? = null): Boolean {
        // Sofort zeigen, dann durch die echte Nachricht ersetzen.
        val mine = (session.value as? SessionState.SignedIn)?.profile?.me?.email.orEmpty()
        val draft = ChatMessage(id = "neu-" + System.nanoTime(), fromEmail = mine, toEmail = email, body = text, createdAt = java.time.Instant.ofEpochMilli(ServerClock.now()).toString(), replyTo = quote)
        fun change(block: (List<ChatMessage>) -> List<ChatMessage>) {
            threadVersion++
            if (threadEmail == email) _thread.update { t -> (t ?: ChatThread()).let { it.copy(messages = block(it.messages)) } }
        }
        if (text.isNotEmpty()) change { it + draft }
        return try {
            val sent: ChatMessage = api.sendMessage(email, text, files, quote?.id)
            change { list -> list.filterNot { it.id == draft.id || it.id == sent.id } + sent }
            chats.refresh()
            true
        } catch (e: ApiException) {
            change { list -> list.filterNot { it.id == draft.id } }
            _messages.trySend(e.toUiText())
            false
        }
    }

    /** Fotos und Dateien schicken. Fotos werden vorher auf handliche 2000 Punkte gebracht. */
    suspend fun sendFiles(email: String, uris: List<Uri>, quote: ChatReply? = null): Boolean {
        val ids = mutableListOf<String>()
        try {
            for (uri in uris.take(10)) {
                val file = withContext(Dispatchers.IO) { Attachments.read(getApplication(), uri) }
                if (file == null) {
                    _messages.trySend(UiText.Res(R.string.file_too_big))
                    continue
                }
                ids += api.uploadChatFile(email, file.name, file.type, file.data).id
            }
        } catch (e: ApiException) {
            _messages.trySend(e.toUiText())
            return false
        }
        return ids.isNotEmpty() && sendMessage(email, "", ids, quote)
    }

    /** Läuft weiter, auch wenn man den Verlauf inzwischen verlässt. */
    fun sendFilesInBackground(email: String, uris: List<Uri>, quote: ChatReply? = null, onDone: (Boolean) -> Unit) {
        viewModelScope.launch {
            onDone(sendFiles(email, uris, quote))
        }
    }

    // ── Sprachnachrichten ───────────────────────────────────────────────

    /** Ablage für Aufnahmen und geladene Sprachnachrichten; wird beim Abmelden mit den Chat-Fotos geleert. */
    private fun voiceDir(): File = File(getApplication<Application>().cacheDir, "chat").apply { mkdirs() }

    /** Leere Datei für eine neue Aufnahme. Liegen gebliebene Aufnahmen von früher räumt sie weg. */
    fun newVoiceFile(keep: File? = null): File {
        val dir = voiceDir()
        runCatching { dir.listFiles()?.filter { it.name.startsWith("aufnahme-") && it != keep }?.forEach { it.delete() } }
        return File(dir, "aufnahme-" + System.nanoTime() + ".m4a")
    }

    /**
     * Sprachnachricht schicken: mit Dauer hochladen (POST /api/chat/file, Feld `secs`), dann als Nachricht.
     * Läuft weiter, auch wenn man den Verlauf verlässt. Klappt es nicht, bleibt die Datei liegen und
     * `onDone(false)` lässt die Ansicht „Noch einmal" anbieten.
     */
    fun sendVoiceInBackground(email: String, file: File, secs: Int, quote: ChatReply?, onDone: (Boolean) -> Unit) {
        viewModelScope.launch {
            val ok = try {
                val data = withContext(Dispatchers.IO) { file.readBytes() }
                val id = api.uploadChatFile(email, "Sprachnachricht.m4a", "audio/mp4", data, secs).id
                sendMessage(email, "", listOf(id), quote)
            } catch (e: ApiException) {
                _messages.trySend(e.toUiText())
                false
            } catch (e: java.io.IOException) {
                _messages.trySend(UiText.Res(R.string.error_generic))
                false
            }
            if (ok) withContext(Dispatchers.IO) { file.delete() }
            onDone(ok)
        }
    }

    /** Sprachnachricht zum Abspielen holen: einmal laden, danach vom Gerät. null = nicht erreichbar. */
    suspend fun voiceFile(id: String): File? = withContext(Dispatchers.IO) {
        val name = "ton-" + id.filter { it.isLetterOrDigit() || it == '-' }
        val file = File(voiceDir(), name)
        if (file.length() > 0L) return@withContext file
        try {
            // Erst ganz laden, dann umbenennen: ein Abbruch lässt keine halbe Datei zurück.
            val part = File(voiceDir(), "$name.teil")
            api.download("/api/chat/file?id=$id") { part }
            if (part.renameTo(file)) file else null
        } catch (e: ApiException) {
            null
        } catch (e: java.io.IOException) {
            null
        }
    }

    // ── Ansagen ─────────────────────────────────────────────────────────

    /** „Gelesen" bestätigen (POST /api/chat/ansagen { id }). Die Zeile zeigt es sofort, der Server liefert die Zeit nach. */
    suspend fun confirmAnnouncement(id: String, choice: Int? = null): Boolean = safetyCall {
        api.confirmAnnouncement(id, choice)
        val now = java.time.Instant.ofEpochMilli(ServerClock.now()).toString()
        announcements.update { all -> all.copy(items = all.items.map { if (it.id == id) it.copy(readAt = it.readAt ?: now, myChoice = choice ?: it.myChoice) else it }) }
        announcements.refresh()
    }

    /** Ansage verschicken (POST /api/chat/ansagen), nur Leitung. */
    suspend fun sendAnnouncement(d: AnnDraft): Boolean = safetyCall {
        api.sendAnnouncement(d)
        announcements.refresh()
    }

    /** Nello macht aus einem Satz die fertige Ansage. */
    suspend fun draftAnnouncement(text: String): AnnDraft? {
        var out: AnnDraft? = null
        safetyCall { out = api.draftAnnouncement(text) }
        return out
    }

    /** Leere Datei, in die die Kamera-App das Foto schreibt. */
    fun cameraFile(): File = File(sharedDir(), "kamera.jpg").apply { delete() }

    /** Foto eines Objekts ändern. [uri]: Galerie oder Kamera, sonst [image] = "auto", "none", "stock:<name>". */
    suspend fun setSitePhoto(name: String, uri: Uri? = null, image: String? = null): Boolean {
        val jpeg = uri?.let { u ->
            withContext(Dispatchers.IO) { runCatching { getApplication<Application>().contentResolver.openInputStream(u)?.use { it.readBytes() }?.let(Attachments::cover) }.getOrNull() }
        }
        if (uri != null && jpeg == null) {
            say(UiText.Res(R.string.file_failed))
            return false
        }
        return safetyCall {
            val done = api.setSitePhoto(name, jpeg, image)
            looks.set(looks.data.value.orEmpty().filterNot { it.name.equals(done.name, ignoreCase = true) } + done)
        }
    }

    // ── Aven ────────────────────────────────────────────────────────────

    private val avenStore = ListSerializer(AvenLine.serializer())

    fun openAven() {
        if (_aven.value == null) _aven.value = container.cache.read("aven", avenStore).orEmpty()
        viewModelScope.launch { runCatching { api.aiStatus() }.onSuccess { _aiStatus.value = it } }
    }

    private fun avenSay(lines: List<AvenLine>) {
        val next = lines.takeLast(60)
        _aven.value = next
        viewModelScope.launch(Dispatchers.IO) { container.cache.write("aven", avenStore, next) }
    }

    /** Nächstes Konto auf diesem Gerät: kein Wort aus dem alten Gespräch. */
    private fun forgetAven() {
        avenJob?.cancel()
        avenJob = null
        _aven.value = null
        _avenPlan.value = null
        _aiStatus.value = null
        _ki.value = null
        kiSent = null
    }

    fun clearAven() {
        stopAven(say = false)
        dropPlan()
        avenSay(emptyList())
    }

    /** Offenen Vorschlag verwerfen, auch auf dem Server. */
    private fun dropPlan() {
        val old = _avenPlan.value?.pendingId ?: return
        _avenPlan.value = null
        viewModelScope.launch { runCatching { api.aiCancel(old) } }
    }

    /** Denkt Nello gerade über eine Frage nach? Dann lässt er sich anhalten. */
    val avenStops: Boolean get() = avenJob?.isActive == true

    /** Nello anhalten, solange er denkt. */
    fun stopAven(say: Boolean = true) {
        val job = avenJob ?: return
        avenJob = null
        if (!job.isActive) return
        job.cancel()
        _avenBusy.value = false
        if (say) avenSay(_aven.value.orEmpty() + AvenLine(mine = false, text = word(R.string.nello_stopped)))
    }

    private fun word(@StringRes id: Int): String = getApplication<Application>().getString(id)

    /** Die eigene Schicht: Karte zum Antippen, sofort und ohne Server. */
    fun avenShift(text: String, wish: de.schifta.app.core.ShiftWish, words: String) {
        dropPlan()
        avenSay(_aven.value.orEmpty().filter { it.retry == null } + AvenLine(mine = true, text = text) + AvenLine(mine = false, text = words, shift = wish))
    }

    /** [again]: dieselbe Frage noch einmal, etwa nachdem der Tarif gebucht ist; dann steht sie nicht doppelt da. */
    fun askAven(text: String, uris: List<Uri> = emptyList(), again: Boolean = false) {
        if (_avenBusy.value) return
        _avenBusy.value = true
        // Eine neue Frage verwirft den offenen Vorschlag auch auf dem Server.
        dropPlan()
        val before = _aven.value.orEmpty().filter { it.retry == null }
        // „Nochmal versuchen": die Frage steht schon als letzte da.
        val said = before.lastOrNull()?.let { it.mine && it.text == text && it.files == uris.size } == true
        avenSay(if (again || said) before else before + AvenLine(mine = true, text = text, files = uris.size))
        val told = if (said) before.dropLast(1) else before
        avenJob = viewModelScope.launch {
            try {
                val files = withContext(Dispatchers.IO) { uris.take(3).mapNotNull { Attachments.read(getApplication(), it) } }
                // Eine Anfrage darf höchstens 4,5 MB haben.
                if (files.size < uris.take(3).size || files.sumOf { it.data.size } > 3_000_000) {
                    say(UiText.Res(R.string.aven_file_big))
                    avenSay(before)
                    return@launch
                }
                avenTake(api.aiAsk(text, told.filter { it.text.isNotBlank() }, files))
            } catch (e: ApiException) {
                if (coroutineContext[Job]?.isCancelled == true) return@launch
                val why = e.serverMessage?.takeIf { it.isNotBlank() } ?: word(if (e.status == 0) R.string.error_network else R.string.error_generic)
                // Das Tageskontingent ist leer: mehr gibt es erst im nächsten Tarif, noch einmal fragen hilft heute nicht.
                val wall = e.raw?.let { raw -> runCatching { ApiClient.json.decodeFromString(AiReply.serializer(), raw).upgrade }.getOrNull() }
                avenSay(_aven.value.orEmpty() + AvenLine(mine = false, text = why, retry = if (wall == null) text else null, plan = wall.takeIf { myself?.isLead == true }))
            } finally {
                // Angehalten: dann hat `stopAven` schon aufgeräumt, und vielleicht läuft längst die nächste Frage.
                if (coroutineContext[Job]?.isCancelled != true) {
                    _avenBusy.value = false
                    avenJob = null
                }
            }
            runCatching { api.aiStatus() }.onSuccess { _aiStatus.value = it }
        }
    }

    private fun avenTake(r: AiReply) {
        r.reply?.takeIf { it.isNotBlank() }?.let { said ->
            // Die Schritte schreibt der Server auf Deutsch.
            val german = getApplication<Application>().resources.configuration.locales[0].language == "de"
            val lead = myself?.isLead == true
            // Der Tarif reicht nicht: Karten darunter, aber nur für die Leitung. Ältere Server schicken kein `upgrade`, dann zählt der Wortlaut.
            val wall = (r.upgrade ?: if (r.pendingId == null) planWall(said, company.data.value?.company?.tarif) else null).takeIf { lead }
            // „Buch es gleich hier" stimmt auf Android nicht, hier wird nichts gebucht: für die Leitung gilt nur der erste Satz.
            val text = if (wall != null && r.upgrade != null) said.substringBefore(". ").trimEnd('.') + "." else said
            avenSay(_aven.value.orEmpty() + AvenLine(mine = false, text = text, show = r.show, intro = r.intro, saw = if (german && r.mode == "ki") r.actions else emptyList(), plan = wall))
        }
        _avenPlan.value = r.takeIf { it.pendingId != null && it.pending.isNotEmpty() }
    }

    /** Vorschlag ausführen oder verwerfen. [said]: das getippte Ja oder Nein, es steht dann im Gespräch. */
    fun decideAven(yes: Boolean, said: String? = null) {
        val id = _avenPlan.value?.pendingId ?: return
        if (_avenBusy.value) return
        if (said != null) avenSay(_aven.value.orEmpty() + AvenLine(mine = true, text = said))
        if (!yes) {
            dropPlan()
            avenSay(_aven.value.orEmpty() + AvenLine(mine = false, text = word(R.string.nello_nothing)))
            return
        }
        _avenBusy.value = true
        viewModelScope.launch {
            // Der Server nimmt jeden Vorschlag nur einmal an. Scheitert die Antwort, darf die Taste nicht noch einmal dastehen.
            try {
                avenTake(api.aiConfirm(id))
            } catch (e: ApiException) {
                _avenPlan.value = null
                avenSay(_aven.value.orEmpty() + AvenLine(mine = false, text = e.serverMessage?.takeIf { it.isNotBlank() } ?: word(if (e.isNetwork) R.string.nello_cut else R.string.error_generic)))
            } finally {
                _avenBusy.value = false
            }
            // Was Nello angelegt hat, soll sofort überall stehen, auch wenn nur die Antwort verloren ging.
            schedule.refresh()
            tasks.refresh()
            company.refresh()
            looks.refresh()
            chats.refresh()
            inbox.refresh()
        }
    }

    suspend fun allowAven(yes: Boolean): Boolean = safetyCall {
        api.aiConsent(yes)
        _aiStatus.value = runCatching { api.aiStatus() }.getOrNull() ?: _aiStatus.value?.copy(askConsent = !yes)
    }

    /** Antwort melden: geht an uns, ohne die App zu verlassen. */
    fun reportAven(index: Int) {
        val lines = _aven.value.orEmpty()
        val answer = lines.getOrNull(index) ?: return
        val question = lines.take(index).lastOrNull { it.mine }?.text.orEmpty()
        viewModelScope.launch {
            val ok = safetyCall { api.aiReport(question, answer.text) }
            if (ok) {
                avenSay(_aven.value.orEmpty().map { if (it == answer) it.copy(reported = true) else it })
                say(UiText.Res(R.string.aven_reported))
            }
        }
    }

    /** null: nicht zu laden, die Seite sagt es selbst und bietet „Nochmal versuchen" an. */
    suspend fun loadConnectors(): Connectors? = try {
        api.connectors()
    } catch (e: ApiException) {
        null
    }

    // ── Die eigene KI (Konnektor) ───────────────────────────────────────

    /** false: gerade nicht zu laden, dann bleibt stehen, was da war. */
    suspend fun loadKi(): Boolean = try {
        _ki.value = api.aiActivity()
        kiBack()
        true
    } catch (e: ApiException) {
        false
    }

    /** Der Satz geht an die eigene KI. Was sie über den Konnektor einträgt, kommt beim Zurückkehren ins Gespräch. */
    fun sentToKi(key: String, text: String) {
        dropPlan()
        kiSent = ServerClock.now()
        avenSay(_aven.value.orEmpty().filter { it.retry == null } + AvenLine(mine = true, text = text, via = key))
    }

    private fun kiBack() {
        val since = kiSent ?: return
        val known = _aven.value.orEmpty().mapNotNull { it.done?.id }.toSet()
        val fresh = _ki.value?.items.orEmpty().filter { it.kind != "bericht" && it.id !in known && (de.schifta.app.core.Fmt.millis(it.at) ?: 0L) > since }.sortedBy { it.at }
        if (fresh.isEmpty()) return
        avenSay(_aven.value.orEmpty() + fresh.map { AvenLine(mine = false, text = "", done = it) })
        schedule.refresh()
        tasks.refresh()
        company.refresh()
    }

    suspend fun aiWishes(): AiWishes? = runCatching { api.aiWishes() }.getOrNull()

    /** Eintrag der eigenen KI freigeben oder verwerfen. null: hat nicht geklappt, der Grund steht unten. */
    suspend fun decideAiWish(id: String, yes: Boolean): AiWishes? = try {
        api.decideAiWish(id, yes).also {
            if (yes) {
                schedule.refresh()
                tasks.refresh()
                company.refresh()
            }
        }
    } catch (e: ApiException) {
        _messages.trySend(e.toUiText())
        null
    }

    suspend fun setAiMode(ask: Boolean, wholeCompany: Boolean): AiWishes? = try {
        api.setAiMode(ask, wholeCompany)
    } catch (e: ApiException) {
        _messages.trySend(e.toUiText())
        null
    }

    /** null = hat nicht geklappt (steht dann schon unten). */
    suspend fun connectorAction(action: String, field: String? = null, value: String? = null): AiTokenMade? = try {
        api.connectorAction(action, field, value)
    } catch (e: ApiException) {
        _messages.trySend(e.toUiText())
        null
    }

    // ── Sicher im Chat ──────────────────────────────────────────────────

    private suspend fun safetyCall(block: suspend () -> Unit): Boolean = try {
        block()
        true
    } catch (e: ApiException) {
        _messages.trySend(e.toUiText())
        false
    }

    /** Eigene Adresse, leer ohne Anmeldung. */
    fun myEmail(): String = (session.value as? SessionState.SignedIn)?.profile?.me?.email.orEmpty()

    // ── Land und Region der Firma ───────────────────────────────────

    suspend fun lands(): List<de.schifta.app.core.Land>? = runCatching { api.lands() }.getOrNull()?.takeIf { it.isNotEmpty() }
    suspend fun region(): de.schifta.app.core.RegionNow? = runCatching { api.region() }.getOrNull()

    /** null: gespeichert. */
    suspend fun saveRegion(country: String, state: String): UiText? = try {
        api.saveRegion(country, state)
        company.refresh()
        null
    } catch (e: ApiException) {
        e.toUiText()
    }

    // ── Ein Einsatz im Detail ───────────────────────────────────────

    /** [email] nur für den Einsatz einer anderen Person (Leitung). */
    suspend fun entryDetail(id: String, email: String?): Result<de.schifta.app.core.EntryDetail> = try {
        Result.success(api.entryDetail(id, email))
    } catch (e: ApiException) {
        Result.failure(e)
    }

    /** Absagen, verschieben, nachfragen, krank melden, zurückziehen. */
    suspend fun entryRequest(id: String, kind: String, fields: Map<String, String> = emptyMap()): Result<de.schifta.app.core.EntryAnswer> = try {
        Result.success(api.entryRequest(id, kind, fields)).also { schedule.refresh() }
    } catch (e: ApiException) {
        Result.failure(e)
    }

    /** Leitung entscheidet über die Anfrage einer Person. null: erledigt. */
    suspend fun decideEntry(id: String, email: String, yes: Boolean): UiText? = try {
        api.decideEntry(id, email, yes)
        schedule.refresh()
        ausfall.refresh()
        inbox.refresh()
        null
    } catch (e: ApiException) {
        e.toUiText()
    }

    // ── Nicht angetreten ────────────────────────────────────────────

    suspend fun coverChoices(item: de.schifta.app.core.AusfallItem): List<de.schifta.app.core.CoverPerson>? =
        runCatching { api.coverChoices(item.id, item.email) }.getOrNull()

    /** null = gesichert, sonst die Meldung: sie gehört ins Blatt, unter ihm sieht sie niemand. */
    suspend fun decideAusfall(item: de.schifta.app.core.AusfallItem, decision: String, comesAt: String? = null, to: String? = null): UiText? =
        trouble { api.decideAusfall(item.id, item.email, decision, comesAt, to) }.also { if (it == null) afterAusfall() }

    suspend fun decideAsk(item: de.schifta.app.core.AusfallItem, yes: Boolean): UiText? = trouble { api.decideAsk(item, yes) }.also { if (it == null) afterAusfall() }

    /** Die Person selbst: „Komme später" mit Uhrzeit oder „Kann nicht kommen" mit einem Satz. Die Leitung bekommt sofort Bescheid. */
    suspend fun comeLater(item: de.schifta.app.core.AusfallItem, at: String): UiText? =
        trouble { api.decideAusfall(item.id, item.email, "kommt", comesAt = at) }.also { if (it == null) told() }

    suspend fun cancelEntry(id: String, note: String?): UiText? = trouble { api.cancelEntry(id, note) }.also { if (it == null) told() }

    private fun told() {
        ausfall.refresh()
        schedule.refresh()
        // Wer selbst leitet, hat niemanden, der Bescheid bekommt.
        if (!leads) say(UiText.Res(R.string.au_told))
    }

    private fun afterAusfall() {
        ausfall.refresh()
        schedule.refresh()
        overview.refresh()
        inbox.refresh()
    }

    suspend fun acceptChatRules(): Boolean = safetyCall {
        api.acceptChatRules()
        chats.update { it.copy(rules = true) }
        chats.refresh()
    }

    suspend fun setBlocked(email: String, on: Boolean): Boolean = safetyCall {
        api.setBlocked(email, on)
        // In einer Gruppe verschwinden die Nachrichten der Person, im Direktchat das Eingabefeld.
        threadEmail?.let { loadThread(it, silent = true) }
        chats.refresh()
    }

    suspend fun reportMessage(with: String, messageId: String, reason: String, note: String): Boolean = safetyCall {
        val done = api.reportMessage(with, messageId, reason, note)
        _messages.trySend(UiText.Res(if (done.support) R.string.reported_support else R.string.reported_lead))
    }

    fun decideReport(id: String, remove: Boolean) {
        viewModelScope.launch {
            if (safetyCall { api.decideReport(id, remove) }) safety.refresh()
        }
    }

    // ── Eingang ─────────────────────────────────────────────────────────

    /** Mehrere Nachrichten aus einem Gespräch sind eine Zeile und werden zusammen gelesen oder archiviert (26.12.2026, 21:43). */
    fun markRead(list: List<AppNotification>) {
        val ids = list.filter { it.readAt == null }.map { it.id }
        if (ids.isEmpty()) return
        inbox.update { r ->
            r.copy(
                notifications = r.notifications.map { if (it.id in ids) it.copy(readAt = "now") else it },
                unread = (r.unread - ids.size).coerceAtLeast(0),
            )
        }
        inboxCall { api.notificationAction("read", ids) }
    }

    fun archive(list: List<AppNotification>) {
        val ids = list.map { it.id }
        inbox.update { r ->
            r.copy(
                notifications = r.notifications.filterNot { it.id in ids },
                unread = (r.unread - r.notifications.count { it.id in ids && it.readAt == null }).coerceAtLeast(0),
            )
        }
        inboxCall { api.notificationAction("archive", ids) }
    }

    /** Auf eine Benachrichtigung antworten; die Antwort landet im Gespräch mit der richtigen Person. */
    suspend fun replyToNote(n: AppNotification, text: String, effect: String?): Boolean {
        val to = n.replyTo ?: return false
        return try {
            api.sendMessage(to, text, noteId = n.id, effect = effect)
            inbox.update { r -> r.copy(notifications = r.notifications.map { if (it.id == n.id) it.copy(repliedAt = "now") else it }) }
            chats.refresh()
            true
        } catch (e: ApiException) {
            _messages.trySend(e.toUiText())
            false
        }
    }

    fun markImportant(list: List<AppNotification>, on: Boolean) {
        val ids = list.map { it.id }
        inbox.update { r -> r.copy(notifications = r.notifications.map { if (it.id in ids) it.copy(level = if (on) "wichtig" else null) else it }) }
        inboxCall { api.notificationAction(if (on) "important" else "normal", ids) }
    }

    fun markAllRead() {
        inbox.update { r -> r.copy(notifications = r.notifications.map { it.copy(readAt = it.readAt ?: "now") }, unread = 0) }
        inboxCall { api.notificationAction("readAll") }
    }

    private fun inboxCall(block: suspend () -> Unit) {
        viewModelScope.launch {
            try {
                block()
            } catch (e: ApiException) {
                _messages.trySend(e.toUiText())
            }
            inbox.refresh()
        }
    }

    // ── Dateien ─────────────────────────────────────────────────────────

    private fun sharedDir(): File = File(getApplication<Application>().cacheDir, "shared").apply { mkdirs() }

    /** Platz für eine Datei, die gleich geöffnet oder geteilt wird. Der Name wird entschärft. */
    fun newSharedFile(name: String): File {
        val clean = name.replace(Regex("[\\\\/:*?\"<>|\\p{Cntrl}]"), "-").trim().trim('.').takeLast(100).ifBlank { "datei" }
        return File(sharedDir(), clean)
    }

    /** Datei aus Stundello laden (PDF, Foto, Tabelle). */
    suspend fun downloadFile(address: String): Result<File> = try {
        Result.success(api.download(address) { newSharedFile(it) })
    } catch (e: ApiException) {
        Result.failure(e)
    }

    /** Stundenzettel als PDF holen (GET /api/export/pdf?kind=times). */
    suspend fun timesheetPdf(from: LocalDate, to: LocalDate): Result<File> = try {
        val name = "stundenzettel-${Fmt.dayKey(from)}-bis-${Fmt.dayKey(to)}.pdf"
        Result.success(api.timesheetPdf(Fmt.dayKey(from), Fmt.dayKey(to), File(sharedDir(), name)))
    } catch (e: ApiException) {
        Result.failure(e)
    }

    /** Eigene Daten als JSON-Datei (POST /api/privacy export). */
    suspend fun exportMyData(): Result<File> = try {
        val text = api.exportMyData()
        val file = File(sharedDir(), "stundello-meine-daten.json")
        withContext(Dispatchers.IO) { file.writeText(text) }
        Result.success(file)
    } catch (e: ApiException) {
        Result.failure(e)
    }

    // ── Standort bei Schichten (LocationSheet.kt) ───────────────────────

    suspend fun locationWho(): de.schifta.app.core.LocationWho? = runCatching { api.locationWho() }.getOrNull()

    /** null = gesichert, sonst die Meldung für das Blatt. */
    private suspend fun trouble(block: suspend () -> Unit): UiText? = try {
        block()
        null
    } catch (e: ApiException) { e.toUiText() }

    suspend fun setLocationViewers(value: String): UiText? = trouble { api.setLocationViewers(value) }
    suspend fun setLocationPreset(value: String): UiText? = trouble { api.setLocationViewers(value, preset = true) }
    suspend fun setStartRule(rule: String): UiText? = trouble { api.setStartRule(rule); company.refresh() }
    suspend fun setSiteRadius(site: String, meters: Int): UiText? = trouble { api.setSiteRadius(site, meters); company.refresh() }

    /** Kündigen in der App (Stefan, 30.12.2026, 03:01): derselbe Weg wie im Web, nur für die Inhaberin. */
    suspend fun cancelPlan(): Boolean = planCall { if (api.cancelPlan()) R.string.plan_cancelled_end else R.string.plan_cancelled_now }

    /** Kündigung zurücknehmen, solange der bezahlte Zeitraum noch läuft. */
    suspend fun keepPlan(): Boolean = planCall { api.keepPlan(); R.string.mehr_plan_kept }

    /** Läuft auch weiter, wenn man „Mehr" inzwischen verlässt; danach steht überall der neue Stand. */
    private suspend fun planCall(call: suspend () -> Int): Boolean = viewModelScope.async {
        val done = safetyCall { _messages.trySend(UiText.Res(call())) }
        company.refresh()
        done
    }.await()

    fun say(text: UiText) {
        _messages.trySend(text)
    }

    // Zuletzt: erst hier sind alle Felder da, die gemeldete Antworten anfassen.
    init { watchQueue() }
}
