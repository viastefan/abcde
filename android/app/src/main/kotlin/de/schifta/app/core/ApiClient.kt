package de.schifta.app.core

import android.util.Base64
import android.webkit.MimeTypeMap
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.DeserializationStrategy
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonObjectBuilder
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.add
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import kotlinx.serialization.json.putJsonObject
import okhttp3.HttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.File
import java.io.IOException
import java.net.URLDecoder
import java.time.Instant
import java.util.UUID
import java.util.concurrent.TimeUnit

/**
 * Fehler der API. `message` ist die echte Meldung des Servers (die API
 * antwortet auf Deutsch); bei `status == 0` gab es keine Verbindung.
 */
class ApiException(val status: Int, val serverMessage: String?, val needName: Boolean = false, val raw: String? = null) :
    Exception(serverMessage ?: "HTTP $status") {
    val isNetwork: Boolean get() = status == 0
    val isUnauthorized: Boolean get() = status == 401
    /** Kam nicht an, oder der Server konnte gerade nicht: merken und später noch einmal, kein Nein. */
    val later: Boolean get() = status <= 0 || status == 401 || status == 408 || status == 429 || status >= 500
}

/**
 * Client gegen die bestehenden Stundello-Routen (`src/app/api/`). Anmeldung wie
 * im Web über das Sitzungs-Cookie; [SessionStore] hält es verschlüsselt.
 */
class ApiClient(baseUrl: String, private val session: SessionStore) {
    private val base: HttpUrl = baseUrl.toHttpUrl()

    /** Wird gerufen, wenn der Server eine bestehende Sitzung nicht mehr annimmt. */
    @Volatile var onSessionLost: (() -> Unit)? = null

    private val http = OkHttpClient.Builder()
        .cookieJar(session)
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(30, TimeUnit.SECONDS)
        .writeTimeout(30, TimeUnit.SECONDS)
        .followRedirects(false)
        .build()

    private fun url(path: String, query: Map<String, String> = emptyMap()): HttpUrl {
        val builder = base.newBuilder().addPathSegments(path.trimStart('/'))
        query.forEach { (k, v) -> builder.addQueryParameter(k, v) }
        return builder.build()
    }

    private fun request(method: String, path: String, body: JsonObject?, query: Map<String, String>): Request {
        val payload = when {
            body != null -> body.toString().toRequestBody(JSON_TYPE)
            method == "GET" -> null
            else -> "{}".toRequestBody(JSON_TYPE)
        }
        return Request.Builder()
            .url(url(path, query))
            .method(method, payload)
            .header("Accept", "application/json")
            .header("User-Agent", USER_AGENT)
            // Damit Nello und andere Antworten in der Sprache der App kommen.
            .header("Accept-Language", java.util.Locale.getDefault().toLanguageTag())
            .build()
    }

    private fun fail(status: Int, text: String, authCall: Boolean): ApiException {
        val obj = runCatching { json.parseToJsonElement(text) as? JsonObject }.getOrNull()
        val message = obj?.get("error")?.let { runCatching { it.jsonPrimitive.contentOrNull }.getOrNull() }
        val needName = obj?.get("needName")?.let { runCatching { it.jsonPrimitive.booleanOrNull }.getOrNull() } == true
        if (status == 401 && !authCall) onSessionLost?.invoke()
        // `raw`: die ganze Absage, wenn der Aufrufer ihre Felder selbst liest (Schichtstart: „zu weit weg").
        return ApiException(status, message, needName, text.take(2000))
    }

    private val slow by lazy { http.newBuilder().readTimeout(100, TimeUnit.SECONDS).build() }

    private suspend fun raw(
        method: String,
        path: String,
        body: JsonObject? = null,
        query: Map<String, String> = emptyMap(),
    ): String = withContext(Dispatchers.IO) {
        try {
            // Aven denkt manchmal länger nach als eine normale Anfrage dauert.
            (if (path.startsWith("api/ai/")) slow else http).newCall(request(method, path, body, query)).execute().use { res ->
                ServerClock.note(res.headers.getDate("Date")?.time, res.sentRequestAtMillis, res.receivedResponseAtMillis)
                val text = res.body?.string().orEmpty()
                if (!res.isSuccessful) throw fail(res.code, text, path.startsWith("api/auth/"))
                text
            }
        } catch (e: IOException) {
            throw ApiException(0, null)
        }
    }

    private suspend fun <T> call(
        serializer: DeserializationStrategy<T>,
        method: String,
        path: String,
        body: JsonObject? = null,
        query: Map<String, String> = emptyMap(),
    ): T {
        val text = raw(method, path, body, query)
        return try {
            json.decodeFromString(serializer, text)
        } catch (e: Exception) {
            throw ApiException(-1, null)
        }
    }

    private fun JsonObjectBuilder.geo(geo: GeoPoint?) {
        if (geo == null) return
        putJsonObject("geo") {
            put("lat", geo.lat)
            put("lng", geo.lng)
            geo.accuracy?.let { put("accuracy", it) }
            if (geo.simulated == true) put("simulated", true)
        }
    }

    // ── Anmeldung (/api/auth/*) ─────────────────────────────────────────

    /** POST /api/auth/code/request { email } */
    suspend fun requestCode(email: String): OkResponse =
        call(OkResponse.serializer(), "POST", "api/auth/code/request", buildJsonObject { put("email", email) })

    /** POST /api/auth/code/verify { email, code, name? } — 422 + needName, wenn das Konto neu ist. */
    suspend fun verifyCode(email: String, code: String, name: String?): OkResponse =
        call(
            OkResponse.serializer(), "POST", "api/auth/code/verify",
            buildJsonObject {
                put("email", email)
                put("code", code)
                if (!name.isNullOrBlank()) put("name", name)
            },
        )

    /** POST /api/problems: Nachricht aus dem Problem-Pop-up. */
    suspend fun sendProblem(body: JsonObject): OkResponse = call(OkResponse.serializer(), "POST", "api/problems", body)

    /** POST /api/auth/demo { as: "admin" | "worker" } */
    suspend fun demoLogin(asWorker: Boolean): OkResponse =
        call(OkResponse.serializer(), "POST", "api/auth/demo", buildJsonObject { put("as", if (asWorker) "worker" else "admin") })

    /** GET /api/auth/providers — ist die Anmeldung mit Google eingerichtet? */
    suspend fun providers(): ProvidersResponse = call(ProvidersResponse.serializer(), "GET", "api/auth/providers")

    /** POST /api/auth/native { code, verifier } — Einmal-Code aus der Google-Anmeldung gegen eine Sitzung. */
    suspend fun nativeLogin(code: String, verifier: String): OkResponse =
        call(OkResponse.serializer(), "POST", "api/auth/native", buildJsonObject { put("code", code); put("verifier", verifier) })

    /** POST /api/auth/logout — beendet die Sitzung auch serverseitig. */
    suspend fun logout() {
        runCatching { raw("POST", "api/auth/logout") }
    }

    /** GET /api/profile — wer bin ich, in welcher Firma. */
    suspend fun profile(): ProfileResponse = call(ProfileResponse.serializer(), "GET", "api/profile")

    /** Wer meinen Ort sieht, dazu für die Leitung Vorgabe und Wahl des Teams (GET /api/location-visibility). */
    suspend fun locationWho(): LocationWho = call(LocationWho.serializer(), "GET", "api/location-visibility")

    /** Eigene Wahl ("team" | "admin" | "none"), mit [preset] die Vorgabe der Firma für alle ohne eigene Wahl. */
    suspend fun setLocationViewers(value: String, preset: Boolean = false) {
        raw("POST", "api/location-visibility", buildJsonObject { put(if (preset) "companyDefault" else "visibility", value) })
    }

    /** Leitung: wo eine Schicht starten darf ("objekt" | "km" | "frei"). */
    suspend fun setStartRule(rule: String) {
        raw("POST", "api/company", buildJsonObject { put("action", "update"); put("startRule", rule) })
    }

    /** Leitung: Umkreis, der als „am Objekt" zählt. */
    suspend fun setSiteRadius(site: String, meters: Int) {
        raw("POST", "api/company", buildJsonObject { put("action", "site.radius"); put("site", site); put("radiusM", meters) })
    }

    /** Tarif der Firma kündigen (PATCH /api/company/tarif). true: ein bezahlter Zeitraum läuft noch bis zu seinem Ende. */
    suspend fun cancelPlan(): Boolean =
        raw("PATCH", "api/company/tarif", buildJsonObject { put("tarif", "free") }, emptyMap()).contains("\"endet\":true")

    /** Offene Kündigung zurücknehmen (POST /api/company cancel.undo): der Tarif läuft einfach weiter. */
    suspend fun keepPlan() {
        raw("POST", "api/company", buildJsonObject { put("action", "cancel.undo") })
    }

    /** Eigene Angaben ändern: Name, Satz über sich, Telefon. Die Antwort wird nicht gebraucht, das Profil lädt danach neu. */
    suspend fun saveProfile(field: String, value: String) {
        raw("PATCH", "api/profile", buildJsonObject { put(field, value) }, emptyMap())
    }

    /** Eigenes Bild: Foto als Data-URL, die Merkmale eines Avatars, oder null für nur die Anfangsbuchstaben. */
    suspend fun saveFace(photo: String? = null, make: Map<String, String>? = null) {
        raw("PATCH", "api/profile", buildJsonObject {
            if (make != null) putJsonObject("avatarMake") { make.forEach { (k, v) -> put(k, v) } } else put("avatar", photo?.let { JsonPrimitive(it) } ?: JsonNull)
        })
    }

    /** Der zuletzt gestaltete Avatar. */
    suspend fun avatarMake(): Map<String, String>? = call(AvatarMakeResponse.serializer(), "GET", "api/profile").me?.avatarMake

    /** Profilkarte einer Person der eigenen Firma; ohne E-Mail die eigene. */
    suspend fun profileCard(email: String?): ProfileCardData? =
        call(ProfileCardResponse.serializer(), "GET", "api/profile/card", query = if (email.isNullOrBlank()) emptyMap() else mapOf("email" to email)).card

    // ── Schichten (/api/shifts) ─────────────────────────────────────────

    suspend fun shifts(): List<Shift> = call(ShiftsResponse.serializer(), "GET", "api/shifts").shifts

    /**
     * POST /api/shifts { label?, geo?, far? } — die Zeit setzt der Server.
     * `far`: eigener Grund der Leitung für einen Start weit weg vom Objekt (Grund, Notiz).
     * `stampId`: Kennung dieses Tipps. Geht die Antwort verloren, erkennt der Server ihn beim Nachreichen wieder (ShiftQueue).
     */
    suspend fun startShift(label: String?, geo: GeoPoint?, far: Pair<String, String?>? = null, stampId: String? = null): Shift =
        call(
            ShiftResponse.serializer(), "POST", "api/shifts",
            buildJsonObject {
                if (!label.isNullOrBlank()) put("label", label)
                stampId?.let { put("stampId", it) }
                geo(geo)
                if (far != null) putJsonObject("far") {
                    put("why", far.first)
                    far.second?.takeIf { it.isNotBlank() }?.let { put("note", it) }
                }
            },
        ).shift ?: throw ApiException(-1, null)

    /** Liest die Felder einer Absage beim Schichtstart (409). */
    fun startRefusal(e: ApiException): StartRefusal? =
        e.raw?.let { runCatching { json.decodeFromString(StartRefusal.serializer(), it) }.getOrNull() }

    // ── Start weiter weg als erlaubt (/api/shifts/release, lib/startgate) ──

    /** Die eigene letzte Bitte von heute, falls es eine gibt. */
    suspend fun releaseMine(): StartRelease? = call(StartReleases.serializer(), "GET", "api/shifts/release").mine

    /** Leitung um eine einmalige Freigabe bitten. */
    suspend fun askRelease(site: String, why: String, note: String?, geo: GeoPoint?) {
        raw("POST", "api/shifts/release", buildJsonObject {
            put("site", site)
            put("why", why)
            note?.takeIf { it.isNotBlank() }?.let { put("note", it) }
            geo(geo)
        })
    }

    /** Leitung am Objekt: den Punkt des Objekts auf den eigenen Standort setzen. */
    suspend fun pinSite(site: String, geo: GeoPoint) {
        raw("PATCH", "api/shifts/release", buildJsonObject {
            put("site", site)
            put("pin", true)
            geo(geo)
        })
    }

    /** PATCH /api/shifts { id, action: pause | resume } */
    suspend fun shiftAction(id: String, action: String, stampId: String? = null): Shift =
        call(
            ShiftResponse.serializer(), "PATCH", "api/shifts",
            buildJsonObject {
                put("id", id)
                put("action", action)
                stampId?.let { put("stampId", it) }
            },
        ).shift ?: throw ApiException(-1, null)

    /** PATCH /api/shifts { id, action: "stop", geo?, earlyReason?, note? | closeout?: { condition, note? } } */
    suspend fun stopShift(id: String, geo: GeoPoint?, condition: String?, note: String?, early: String? = null, stampId: String? = null): Shift =
        call(
            ShiftResponse.serializer(), "PATCH", "api/shifts",
            buildJsonObject {
                put("id", id)
                put("action", "stop")
                stampId?.let { put("stampId", it) }
                geo(geo)
                closing(condition, note, early)
            },
        ).shift ?: throw ApiException(-1, null)

    /** Abschluss einer Schicht. Eine Notiz ohne Zustand steht an der Schicht selbst, der Abschluss verlangt am Server einen Zustand. */
    private fun JsonObjectBuilder.closing(condition: String?, note: String?, early: String?) {
        if (early != null) put("earlyReason", early)
        val text = note?.trim()?.takeIf { it.isNotEmpty() }
        if (condition != null) putJsonObject("closeout") {
            put("condition", condition)
            if (text != null) put("note", text)
        } else if (text != null) put("note", text)
    }

    /** Zustand und Notiz einer schon beendeten eigenen Schicht nachtragen. */
    suspend fun closeShift(id: String, condition: String?, note: String?) {
        raw("PATCH", "api/shifts", buildJsonObject {
            put("id", id)
            put("action", if (condition != null) "closeout" else "edit")
            closing(condition, note, null)
        })
    }

    /** POST /api/shifts/offline: alles, was ohne Netz getippt wurde, in einer Anfrage und in Reihenfolge. Doppelt schicken schadet nie. */
    suspend fun sendStamps(stamps: List<Stamp>): StampReply =
        call(
            StampReply.serializer(), "POST", "api/shifts/offline",
            buildJsonObject {
                put("sentAt", Instant.ofEpochMilli(System.currentTimeMillis()).toString())
                putJsonArray("stamps") {
                    stamps.forEach { s ->
                        add(buildJsonObject {
                            put("id", s.id)
                            put("kind", s.kind)
                            put("at", s.at)
                            if (s.kind == "start" && !s.label.isNullOrBlank()) put("label", s.label)
                            s.shiftId?.let { put("shiftId", it) }
                            s.startId?.let { put("startId", it) }
                            geo(s.geo)
                            if (s.kind == "stop") closing(s.condition, s.note, s.earlyReason)
                        })
                    }
                }
            },
        )

    /**
     * Dasselbe über den bisherigen Weg, solange ein Server den neuen noch nicht kennt: jeder Tipp einzeln, mit der gemerkten Uhrzeit
     * (`offlineCapture`, `clientAt`, höchstens 48 Stunden alt). Bricht das Netz mittendrin ab, bleibt der Rest liegen.
     */
    suspend fun sendStampsOneByOne(stamps: List<Stamp>): StampReply {
        val gap = ServerClock.now() - System.currentTimeMillis()
        val known = mutableMapOf<String, String>()
        val done = mutableListOf<StampResult>()
        for (s in stamps) {
            val at = Fmt.millis(s.at)?.let { Instant.ofEpochMilli(it + gap).toString() } ?: s.at
            try {
                if (s.kind == "start") {
                    val shift = call(ShiftResponse.serializer(), "POST", "api/shifts", buildJsonObject {
                        if (!s.label.isNullOrBlank()) put("label", s.label)
                        geo(s.geo)
                        put("offlineCapture", true)
                        put("clientAt", at)
                    }).shift ?: throw ApiException(-1, null)
                    known[s.id] = shift.id
                    done += StampResult(s.id, "ok", shift.id)
                } else {
                    val id = s.shiftId ?: s.startId?.let { known[it] } ?: shifts().firstOrNull { it.isActive }?.id
                    if (id != null) raw("PATCH", "api/shifts", buildJsonObject {
                        put("id", id)
                        put("action", s.kind)
                        geo(s.geo)
                        put("offlineCapture", true)
                        put("clientAt", at)
                        if (s.kind == "stop") closing(s.condition, s.note, s.earlyReason)
                    })
                    done += StampResult(s.id, "ok", id)
                }
            } catch (e: ApiException) {
                if (e.later) {
                    if (done.isEmpty()) throw e
                    break
                }
                // Läuft schon eine Schicht oder passt der Stand schon: die Antwort von vorhin war nur verloren gegangen.
                val running = if (s.kind == "start" && e.status == 409 && startRefusal(e)?.reason == null) runCatching { shifts() }.getOrNull()?.firstOrNull { it.isActive } else null
                if (running != null) known[s.id] = running.id
                done += if (running != null || e.status == 400) StampResult(s.id, "already", running?.id) else StampResult(s.id, "refused", error = e.serverMessage)
            }
        }
        return StampReply(done, runCatching { shifts() }.getOrNull())
    }

    // ── Aufgaben (/api/tasks) ───────────────────────────────────────────

    suspend fun tasks(): List<Task> = call(TasksResponse.serializer(), "GET", "api/tasks").tasks

    /** PATCH /api/tasks { id, action: "toggle", areaId, done } */
    suspend fun toggleArea(taskId: String, areaId: String, done: Boolean): Task =
        call(
            TaskResponse.serializer(), "PATCH", "api/tasks",
            buildJsonObject {
                put("id", taskId)
                put("action", "toggle")
                put("areaId", areaId)
                put("done", done)
            },
        ).task ?: throw ApiException(-1, null)

    /** PATCH /api/tasks { id, action: "finish" | "withdraw" | "seen" } */
    suspend fun taskAction(taskId: String, action: String, photo: ByteArray? = null): Task {
        val data = photo?.let { withContext(Dispatchers.Default) { "data:image/jpeg;base64," + Base64.encodeToString(it, Base64.NO_WRAP) } }
        return call(
            TaskResponse.serializer(), "PATCH", "api/tasks",
            buildJsonObject {
                put("id", taskId)
                put("action", action)
                if (data != null) put("photo", data)
            },
        ).task ?: throw ApiException(-1, null)
    }

    /** Leitung: mit Sternen abnehmen oder mit Grund zurückgeben. */
    suspend fun reviewTask(taskId: String, stars: Int?, text: String): Task =
        call(
            TaskResponse.serializer(), "PATCH", "api/tasks",
            buildJsonObject {
                put("id", taskId)
                put("action", "review")
                put("decision", if (stars != null) "ok" else "back")
                if (stars != null) put("stars", stars)
                put("text", text)
            },
        ).task ?: throw ApiException(-1, null)

    // ── Plan, Firma, Objekte ────────────────────────────────────────────

    /** Höchstens 62 Tage auf einmal. */
    suspend fun teamPlan(from: String, to: String): List<TeamPlanMember> = call(TeamPlan.serializer(), "GET", "api/admin/calendar", query = mapOf("from" to from, "to" to to)).members

    /** Einsatz-Id zu den Kollegen, die mit dabei sind (gleicher Tag, gleiches Objekt). */
    suspend fun scheduleCrew(): Map<String, List<CrewFace>> =
        call(ScheduleResponse.serializer(), "GET", "api/schedule", query = mapOf("crew" to "1")).entries.filter { it.crew.isNotEmpty() }.associate { it.id to it.crew }

    suspend fun schedule(): List<ScheduleEntry> = call(ScheduleResponse.serializer(), "GET", "api/schedule").entries

    /** Der Satz oben auf „Heute", nur auf Deutsch. */
    suspend fun greeting(last: String?): String? =
        call(GreetingResponse.serializer(), "GET", "api/greeting", query = if (last.isNullOrBlank()) emptyMap() else mapOf("last" to last)).text

    // ── Aven und Konnektoren ────────────────────────────────────────────

    suspend fun aiStatus(): AiStatus = call(AiStatus.serializer(), "GET", "api/ai/ask")

    /** Frage an Aven. Änderungen kommen als Vorschlag zurück und laufen erst nach [aiConfirm]. */
    suspend fun aiAsk(text: String, history: List<AvenLine>, files: List<Attachment>): AiReply {
        val encoded = withContext(Dispatchers.Default) { files.map { it to Base64.encodeToString(it.data, Base64.NO_WRAP) } }
        return call(
            AiReply.serializer(), "POST", "api/ai/ask",
            buildJsonObject {
                put("text", text)
                putJsonArray("history") {
                    history.takeLast(12).forEach { l ->
                        add(buildJsonObject {
                            put("role", if (l.mine) "user" else "assistant")
                            put("text", l.text)
                        })
                    }
                }
                putJsonArray("images") {
                    encoded.filter { (f, _) -> f.seen }.forEach { (f, data) ->
                        add(buildJsonObject {
                            put("mediaType", f.type)
                            put("data", data)
                        })
                    }
                }
                putJsonArray("files") {
                    encoded.filterNot { (f, _) -> f.seen }.forEach { (f, data) ->
                        add(buildJsonObject {
                            put("name", f.name)
                            put("data", data)
                        })
                    }
                }
            },
        )
    }

    /** Bild oder PDF: das liest das Modell selbst. Tabellen und Texte liest der Server vor. */
    private val Attachment.seen get() = type.startsWith("image/") || type == "application/pdf"

    suspend fun aiConfirm(id: String): AiReply = call(AiReply.serializer(), "POST", "api/ai/ask", buildJsonObject {
        put("confirm", true)
        put("pendingId", id)
    })

    suspend fun aiCancel(id: String) {
        raw("POST", "api/ai/ask", buildJsonObject {
            put("cancel", true)
            put("pendingId", id)
        })
    }

    suspend fun aiReport(question: String, answer: String) {
        raw("POST", "api/ai/report", buildJsonObject {
            put("question", question)
            put("answer", answer)
        })
    }

    suspend fun aiConsent(yes: Boolean) {
        raw("POST", "api/privacy", buildJsonObject {
            put("action", "aiConsent")
            put("yes", yes)
        })
    }

    suspend fun connectors(): Connectors = call(Connectors.serializer(), "GET", "api/connectors")

    /** Was die eigene KI eingetragen hat, und welche verbunden sind. */
    suspend fun aiActivity(): AiActivities = call(AiActivities.serializer(), "GET", "api/connectors/activity")

    /** Einträge der eigenen KI, die auf ein Ja warten, dazu die Einstellung „sofort" oder „erst freigeben". */
    suspend fun aiWishes(): AiWishes = call(AiWishes.serializer(), "GET", "api/connectors/wishes")

    suspend fun decideAiWish(id: String, yes: Boolean): AiWishes = call(AiWishes.serializer(), "POST", "api/connectors/wishes", buildJsonObject {
        put("action", if (yes) "ja" else "nein")
        put("id", id)
    })

    suspend fun setAiMode(ask: Boolean, wholeCompany: Boolean): AiWishes = call(AiWishes.serializer(), "POST", "api/connectors/wishes", buildJsonObject {
        put("action", "mode")
        put("mode", if (ask) "freigabe" else "sofort")
        if (wholeCompany) put("scope", "company")
    })

    /** token.create (label), token.revoke (id), byok.set (key), byok.delete. */
    suspend fun connectorAction(action: String, field: String? = null, value: String? = null): AiTokenMade =
        call(AiTokenMade.serializer(), "POST", "api/connectors", buildJsonObject {
            put("action", action)
            if (field != null && value != null) put(field, value)
        })

    /** Bild eines Objekts: eigenes Foto als JPEG oder [image] = "auto", "none", "stock:<name>". */
    suspend fun setSitePhoto(name: String, jpeg: ByteArray?, image: String?): SiteRecord {
        val data = jpeg?.let { withContext(Dispatchers.Default) { "data:image/jpeg;base64," + Base64.encodeToString(it, Base64.NO_WRAP) } }
        return call(
            SiteResponse.serializer(), "POST", "api/sites",
            buildJsonObject {
                put("name", name)
                if (data != null) put("imageDataUrl", data)
                if (image != null) put("image", image)
            },
        ).site
    }

    suspend fun sites(): List<SiteRecord> = call(SitesResponse.serializer(), "GET", "api/sites").sites

    /** GET /api/rooms?today=1&only=<Objekt>: die Räume dieses Objekts nach Priorität (für die Schicht-Karte). */
    suspend fun roomsToday(site: String): RoomsToday =
        call(RoomsToday.serializer(), "GET", "api/rooms?today=1&only=" + java.net.URLEncoder.encode(site, "UTF-8").replace("+", "%20"))

    /** GET /api/admin/live: wer läuft gerade und wo, gemessen am Objekt (nur Leitung). */
    suspend fun adminLive(): AdminLive = call(AdminLive.serializer(), "GET", "api/admin/live")

    /** Die Leitung bestätigt eine Bitte um den Live-Standort. Ohne Bitte der Person lehnt der Server ab (409). */
    suspend fun allowLive(email: String) {
        raw("POST", "api/location-consent", buildJsonObject { put("action", "decide"); put("approve", true); put("email", email) })
    }

    /** Einladen wie auf dem iPhone. Hat die Person schon ein Konto (409), kommt die Firma als weiterer Arbeitgeber dazu. */
    suspend fun invite(name: String, email: String, role: String): InviteAnswer {
        val byCompany = buildJsonObject { put("action", "invite"); put("email", email); put("role", role) }
        if (role != "worker") return call(InviteAnswer.serializer(), "POST", "api/company", byCompany)
        return try {
            call(InviteAnswer.serializer(), "POST", "api/admin/members", buildJsonObject { put("name", name); put("email", email) })
        } catch (e: ApiException) {
            if (e.status != 409) throw e
            call(InviteAnswer.serializer(), "POST", "api/company", byCompany)
        }
    }

    /** Link zum Teilen, ohne E-Mail (POST /api/company invite.link). */
    suspend fun inviteLink(role: String): InviteAnswer =
        call(InviteAnswer.serializer(), "POST", "api/company", buildJsonObject { put("action", "invite.link"); put("role", role) })

    // ── Land und Region (/api/region, Liste aus /api/wissen) ─────────

    suspend fun lands(): List<Land> = call(LandList.serializer(), "GET", "api/wissen").countries
    suspend fun region(): RegionNow = call(RegionNow.serializer(), "GET", "api/region")
    suspend fun saveRegion(country: String, state: String) {
        raw("PATCH", "api/region", buildJsonObject { put("country", country); put("state", state) })
    }

    // ── Ein Einsatz (/api/schedule/detail, /api/schedule/request) ────

    /** [email] nur, wenn die Leitung den Einsatz einer anderen Person ansieht. */
    suspend fun entryDetail(id: String, email: String?): EntryDetail =
        call(EntryDetail.serializer(), "GET", "api/schedule/detail", query = listOfNotNull("id" to id, email?.let { "email" to it }).toMap())

    /** kind: absage, verschieben (date, startTime, endTime), frage (note), zurueckziehen. */
    suspend fun entryRequest(id: String, kind: String, fields: Map<String, String> = emptyMap()): EntryAnswer =
        call(EntryAnswer.serializer(), "POST", "api/schedule/request", buildJsonObject { put("id", id); put("kind", kind); fields.forEach { (k, v) -> put(k, v) } })

    /** Leitung: Absage oder neue Zeit einer Person bestätigen oder ablehnen. */
    suspend fun decideEntry(id: String, email: String, yes: Boolean): EntryAnswer =
        call(EntryAnswer.serializer(), "PATCH", "api/schedule/request", buildJsonObject { put("id", id); put("email", email); put("decision", if (yes) "genehmigt" else "abgelehnt") })

    suspend fun company(): CompanyResponse = call(CompanyResponse.serializer(), "GET", "api/company")

    /** GET /api/admin/overview — nur Leitung. */
    /** Der Tag des Teams in Stunden und Geld. */
    suspend fun dayRows(day: String): DayRows = call(DayRows.serializer(), "GET", "api/timesheet", query = mapOf("day" to day))

    /** Eigenes Archiv: ohne [action] nur lesen, sonst "on", "off" oder "new". */
    suspend fun archive(action: String? = null): ArchiveState =
        if (action == null) call(ArchiveState.serializer(), "GET", "api/archiv")
        else call(ArchiveState.serializer(), "POST", "api/archiv", buildJsonObject { put("action", action) })

    suspend fun overview(): AdminOverview = call(AdminOverview.serializer(), "GET", "api/admin/overview")

    // ── Nicht angetreten (/api/ausfall) ──────────────────────────────

    suspend fun ausfall(): AusfallResponse = call(AusfallResponse.serializer(), "GET", "api/ausfall")

    /** Wer jetzt einspringen könnte, beste Wahl zuerst. */
    suspend fun coverChoices(id: String, email: String): List<CoverPerson> =
        call(CoverResponse.serializer(), "GET", "api/ausfall", query = mapOf("ersatz" to id, "email" to email)).people

    /** kommt | ersatz | entschuldigt | unentschuldigt | offen */
    suspend fun decideAusfall(id: String, email: String, decision: String, comesAt: String? = null, to: String? = null) {
        raw("PATCH", "api/ausfall", buildJsonObject {
            put("id", id)
            put("email", email)
            put("decision", decision)
            comesAt?.let { put("comesAt", it) }
            to?.let { put("to", it) }
        })
    }

    /** Den eigenen Einsatz absagen. Geplant hat ihn die Leitung, also entscheidet sie (POST /api/schedule/request). */
    suspend fun cancelEntry(id: String, note: String?) {
        raw("POST", "api/schedule/request", buildJsonObject {
            put("id", id)
            put("kind", "absage")
            note?.takeIf { it.isNotBlank() }?.let { put("note", it) }
        })
    }

    /** Eine Absage oder Abwesenheit genehmigen oder ablehnen, dort, wo sie gestellt wurde. */
    suspend fun decideAsk(item: AusfallItem, yes: Boolean) {
        val word = if (yes) "genehmigt" else "abgelehnt"
        if (item.ask?.type == "absence") raw("PATCH", "api/absences", buildJsonObject { put("action", "decide"); put("id", item.ask.id); put("decision", word) })
        else raw("PATCH", "api/schedule/request", buildJsonObject { put("id", item.id); put("email", item.email); put("decision", word) })
    }

    // ── Chat (/api/chat) ────────────────────────────────────────────────

    suspend fun conversations(): ChatOverview = call(ChatOverview.serializer(), "GET", "api/chat")

    suspend fun thread(withEmail: String): ChatThread =
        call(ChatThread.serializer(), "GET", "api/chat", query = mapOf("with" to withEmail))

    /** POST /api/chat { toEmail, body, files, replyTo } */
    suspend fun sendMessage(toEmail: String, text: String, files: List<String> = emptyList(), replyTo: String? = null, noteId: String? = null, effect: String? = null): ChatMessage =
        call(
            ChatSendResponse.serializer(), "POST", "api/chat",
            buildJsonObject {
                put("toEmail", toEmail)
                put("body", text)
                if (files.isNotEmpty()) putJsonArray("files") { files.forEach { add(it) } }
                if (!replyTo.isNullOrEmpty()) put("replyTo", replyTo)
                // Antwort auf eine Benachrichtigung: der Server zitiert sie und merkt sich, dass geantwortet wurde.
                if (noteId != null) put("noteId", noteId)
                if (effect != null) put("effect", effect)
            },
        ).message ?: throw ApiException(-1, null)

    // ── Ansagen (/api/chat/ansagen) ─────────────────────────────────────

    suspend fun announcements(): Announcements = call(Announcements.serializer(), "GET", "api/chat/ansagen")

    /** POST /api/chat/ansagen { id }: ich habe diese Ansage gelesen. */
    suspend fun confirmAnnouncement(id: String, choice: Int? = null) {
        raw("POST", "api/chat/ansagen", buildJsonObject {
            put("id", id)
            if (choice != null) put("choice", choice)
        })
    }

    /** POST /api/chat/ansagen { action: "neu", … }: Ansage der Leitung an alle, an Objekte oder Personen. */
    suspend fun sendAnnouncement(d: AnnDraft) {
        raw("POST", "api/chat/ansagen", buildJsonObject {
            put("action", "neu")
            put("title", d.title.trim())
            put("body", d.body.trim())
            put("important", d.important)
            if (d.sites.isNotEmpty()) put("sites", JsonArray(d.sites.map { JsonPrimitive(it) }))
            if (d.people.isNotEmpty()) put("people", JsonArray(d.people.map { JsonPrimitive(it) }))
            if (d.options.size > 1) put("options", JsonArray(d.options.map { JsonPrimitive(it) }))
            d.publishAt?.let { put("publishAt", it) }
            d.until?.let { put("until", it) }
        })
    }

    /** Ein Satz an Nello wird zur fertigen Ansage. Verschickt wird sie erst mit der Taste. */
    suspend fun draftAnnouncement(text: String): AnnDraft? =
        call(AnnDraftReply.serializer(), "POST", "api/ai/announce", buildJsonObject { put("text", text) }).draft

    /** PATCH /api/chat { action: "read", with } */
    suspend fun markThreadRead(withEmail: String) {
        raw("PATCH", "api/chat", buildJsonObject {
            put("action", "read")
            put("with", withEmail)
        })
    }

    /** Anhang hochladen (POST /api/chat/file): in Stücken, weil der Server höchstens 4,5 MB je Anfrage nimmt. */
    suspend fun uploadChatFile(toEmail: String, name: String, type: String, data: ByteArray, secs: Int? = null): ChatFile {
        val upload = UUID.randomUUID().toString()
        val total = maxOf(1, (data.size + CHUNK - 1) / CHUNK)
        var file: ChatFile? = null
        for (index in 0 until total) {
            val from = index * CHUNK
            val part = withContext(Dispatchers.Default) { Base64.encodeToString(data, from, minOf(CHUNK, data.size - from), Base64.NO_WRAP) }
            file = call(
                ChatFileResponse.serializer(), "POST", "api/chat/file",
                buildJsonObject {
                    put("toEmail", toEmail)
                    put("upload", upload)
                    put("index", index)
                    put("total", total)
                    put("name", name)
                    put("type", type)
                    // Dauer einer Sprachnachricht; der Server merkt sie nur bei Ton.
                    if (secs != null) put("secs", secs)
                    put("data", part)
                },
            ).file
        }
        return file ?: throw ApiException(-1, null)
    }

    // ── Sicher im Chat (/api/chat/safety) ───────────────────────────────

    suspend fun chatSafety(): ChatSafety = call(ChatSafety.serializer(), "GET", "api/chat/safety")

    suspend fun acceptChatRules() {
        raw("POST", "api/chat/safety", buildJsonObject { put("action", "rules") })
    }

    suspend fun setBlocked(email: String, on: Boolean) {
        raw("POST", "api/chat/safety", buildJsonObject {
            put("action", if (on) "block" else "unblock")
            put("email", email)
        })
    }

    suspend fun reportMessage(with: String, messageId: String, reason: String, note: String): ReportDone =
        call(
            ReportDone.serializer(), "POST", "api/chat/safety",
            buildJsonObject {
                put("action", "report")
                put("with", with)
                put("messageId", messageId)
                put("reason", reason)
                put("note", note)
            },
        )

    suspend fun decideReport(id: String, remove: Boolean) {
        raw("POST", "api/chat/safety", buildJsonObject {
            put("action", "decide")
            put("id", id)
            put("remove", remove)
        })
    }

    // ── Eingang (/api/notifications) ────────────────────────────────────

    suspend fun notifications(): NotificationsResponse =
        call(NotificationsResponse.serializer(), "GET", "api/notifications", query = mapOf("box" to "inbox"))

    /** PATCH /api/notifications { action: read | archive, id } bzw. { action: "readAll" } */
    suspend fun notificationAction(action: String, ids: List<String> = emptyList()) {
        raw("PATCH", "api/notifications", buildJsonObject {
            put("action", action)
            if (ids.isNotEmpty()) put("ids", kotlinx.serialization.json.JsonArray(ids.map { kotlinx.serialization.json.JsonPrimitive(it) }))
        })
    }

    // ── Dateien ─────────────────────────────────────────────────────────

    /** GET /api/export/pdf?kind=times&from=…&to=… — Stundenzettel als PDF in `target`. */
    suspend fun timesheetPdf(from: String, to: String, target: File): File = withContext(Dispatchers.IO) {
        val request = Request.Builder()
            .url(url("api/export/pdf", mapOf("kind" to "times", "from" to from, "to" to to)))
            .header("User-Agent", USER_AGENT)
            .build()
        try {
            http.newCall(request).execute().use { res ->
                val body = res.body
                if (!res.isSuccessful || body == null) throw fail(res.code, body?.string().orEmpty(), false)
                target.parentFile?.mkdirs()
                target.outputStream().use { out -> body.byteStream().copyTo(out) }
                target
            }
        } catch (e: IOException) {
            throw ApiException(0, null)
        }
    }

    /** Datei von Stundello holen. `address` ist die volle Adresse oder ein Pfad; der Name kommt vom Server. */
    suspend fun download(address: String, target: (String) -> File): File = withContext(Dispatchers.IO) {
        val from = base.resolve(address)?.takeIf { it.host == base.host && it.scheme == base.scheme } ?: throw ApiException(-1, null)
        try {
            http.newCall(Request.Builder().url(from).header("User-Agent", USER_AGENT).build()).execute().use { res ->
                val body = res.body
                if (!res.isSuccessful || body == null) throw fail(res.code, body?.string().orEmpty(), false)
                val file = target(fileName(res.header("Content-Disposition"), from, res.header("Content-Type")))
                file.parentFile?.mkdirs()
                file.outputStream().use { out -> body.byteStream().copyTo(out) }
                file
            }
        } catch (e: IOException) {
            throw ApiException(0, null)
        }
    }

    private val plain by lazy { OkHttpClient() }

    /** Profilbild aus der öffentlichen Ablage: eigener Weg, damit die Anmeldung nie an einen fremden Ort geht. */
    private suspend fun picture(url: HttpUrl, target: File) = withContext(Dispatchers.IO) {
        plain.newCall(Request.Builder().url(url).build()).execute().use { res ->
            val body = res.body
            if (!res.isSuccessful || body == null) throw ApiException(res.code, null)
            target.parentFile?.mkdirs()
            target.outputStream().use { out -> body.byteStream().copyTo(out) }
        }
    }

    suspend fun image(address: String, target: File) {
        val url = base.resolve(address) ?: throw ApiException(-1, null)
        if (url.isHttps && url.host.endsWith(".blob.vercel-storage.com")) picture(url, target) else download(address) { target }
    }

    private fun fileName(disposition: String?, url: HttpUrl, type: String?): String {
        val head = disposition.orEmpty()
        val star = Regex("filename\\*=UTF-8''([^;]+)", RegexOption.IGNORE_CASE).find(head)?.groupValues?.get(1)
            ?.let { runCatching { URLDecoder.decode(it.replace("+", "%2B"), "UTF-8") }.getOrNull() }
        val plain = Regex("filename=\"?([^\";]+)", RegexOption.IGNORE_CASE).find(head)?.groupValues?.get(1)
        val name = star ?: plain ?: url.pathSegments.lastOrNull { it.isNotBlank() } ?: "datei"
        if (name.contains('.')) return name
        val mime = type?.substringBefore(';')?.trim()
        return MimeTypeMap.getSingleton().getExtensionFromMimeType(mime)?.let { "$name.$it" } ?: name
    }

    // ── Datenschutz (/api/privacy) ──────────────────────────────────────

    /** POST /api/privacy { action: "export" } — alle eigenen Daten als JSON-Text. */
    suspend fun exportMyData(): String = raw("POST", "api/privacy", buildJsonObject { put("action", "export") })

    /** GET /api/privacy: was über mich gespeichert ist und ob ein Lösch-Antrag läuft. */
    suspend fun privacy(): PrivacyOverview = call(PrivacyOverview.serializer(), "GET", "api/privacy")

    /** POST /api/privacy { action: "deleteAccount", confirm: <eigene E-Mail> }. Wer eine Firma führt, stellt damit nur einen Antrag. */
    suspend fun deleteAccount(confirmEmail: String): DeleteAnswer =
        call(DeleteAnswer.serializer(), "POST", "api/privacy", buildJsonObject {
            put("action", "deleteAccount")
            put("confirm", confirmEmail)
        })

    /** Lösch-Antrag zurücknehmen. */
    suspend fun cancelDeletion() {
        raw("POST", "api/privacy", buildJsonObject { put("action", "cancelDeletion") })
    }

    /** GET /api/admin/times: alle fertigen Schichten des Teams (nur Leitung). */
    suspend fun teamTimes(): List<TeamTime> = call(TeamTimes.serializer(), "GET", "api/admin/times").times

    companion object {
        val json = Json {
            ignoreUnknownKeys = true
            isLenient = true
            coerceInputValues = true
            explicitNulls = false
        }
        private val JSON_TYPE = "application/json; charset=utf-8".toMediaType()
        private const val CHUNK = 3 * 1024 * 1024
        private const val USER_AGENT = "Schifta-Android"
    }
}
