package de.schifta.app.core

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonElement

/**
 * Datenmodelle — Spiegel der Antworten aus `src/app/api/` (Web).
 * Bewusst nachsichtig: jedes Feld hat einen Standardwert oder ist optional,
 * unbekannte Felder werden überlesen (siehe [ApiClient.json]).
 * Zeitangaben bleiben ISO-Texte wie im JSON; [Fmt] wandelt für die Anzeige.
 */

// ── Standort ────────────────────────────────────────────────────────────

@Serializable
data class GeoPoint(
    val lat: Double = 0.0,
    val lng: Double = 0.0,
    val accuracy: Double? = null,
    val at: String? = null,
    /** Künstlicher Standort (Fake-GPS) erkannt. */
    val simulated: Boolean? = null,
)

@Serializable
data class GeoFlag(
    val siteName: String = "",
    val distanceM: Double = 0.0,
    val radiusM: Double = 0.0,
)

// ── Schicht (/api/shifts) ───────────────────────────────────────────────

@Serializable
data class Period(
    val id: String = "",
    val startAt: String = "",
    val endAt: String? = null,
)

@Serializable
data class Shift(
    val id: String = "",
    val userEmail: String = "",
    /** "running" | "paused" | "done" */
    val status: String = "done",
    val startAt: String = "",
    val endAt: String? = null,
    val startGeo: GeoPoint? = null,
    val endGeo: GeoPoint? = null,
    val breaks: List<Period>? = null,
    val drives: List<Period>? = null,
    val label: String? = null,
    val note: String? = null,
    val closeout: ShiftCloseout? = null,
    val geoFlag: GeoFlag? = null,
    /** Ohne Netz erfasst: gemerkt auf dem Gerät und später nachgereicht. */
    val offline: Boolean? = null,
    val createdAt: String? = null,
) {
    val isActive: Boolean get() = status == "running" || status == "paused"
    val isPaused: Boolean get() = status == "paused"

    /** Beginn der offenen Pause, falls gerade Pause ist. */
    val openBreakStart: String? get() = breaks?.firstOrNull { it.endAt == null }?.startAt

    private fun periodsMs(list: List<Period>?, nowMs: Long): Long {
        var sum = 0L
        for (p in list ?: emptyList()) {
            val s = Fmt.millis(p.startAt) ?: continue
            val e = Fmt.millis(p.endAt) ?: nowMs
            sum += (e - s).coerceAtLeast(0L)
        }
        return sum
    }

    fun breakMs(nowMs: Long = ServerClock.now()): Long = periodsMs(breaks, nowMs)

    /** Netto-Arbeitszeit: Brutto minus Pausen minus Fahrzeit — dieselbe Rechnung wie `netMs` im Web. */
    fun netMs(nowMs: Long = ServerClock.now()): Long {
        val start = Fmt.millis(startAt) ?: return 0L
        val end = Fmt.millis(endAt) ?: nowMs
        return (end - start - periodsMs(breaks, nowMs) - periodsMs(drives, nowMs)).coerceAtLeast(0L)
    }
}

/** Zustand vor Ort beim Beenden: leicht | normal | stark, dazu auf Wunsch ein Satz. */
@Serializable data class ShiftCloseout(val condition: String = "", val note: String? = null)

@Serializable data class ShiftsResponse(val shifts: List<Shift> = emptyList())
@Serializable data class ShiftResponse(val shift: Shift? = null)

/** Absage beim Schichtstart (409): Grund und, bei „zu weit weg", Objekt, Entfernung und Grenze (lib/startgate). */
@Serializable data class StartRefusal(
    val error: String? = null,
    val reason: String? = null,
    val site: String? = null,
    val distanceM: Double? = null,
    val limitM: Double? = null,
    val lead: Boolean = false,
    val date: String? = null,
)

/** Bitte um eine Freigabe: „offen", „frei" oder „nein". */
@Serializable data class StartRelease(
    val id: String = "",
    val site: String = "",
    val status: String = "",
    val why: String = "",
    val byName: String? = null,
    val usedAt: String? = null,
)
@Serializable data class StartReleases(val mine: StartRelease? = null)

/** Was das Blatt „Nicht am Objekt" zeigt: „too-far" oder „need-location". */
data class FarStart(
    val reason: String,
    val label: String,
    val site: String? = null,
    val distanceM: Double? = null,
    val limitM: Double? = null,
    val lead: Boolean = false,
) {
    val place: String get() = site?.takeIf { it.isNotBlank() } ?: label
}

// ── Aufgaben (/api/tasks) ───────────────────────────────────────────────

@Serializable
data class TaskArea(
    val id: String = "",
    val label: String = "",
    val icon: String? = null,
    val done: Boolean = false,
    val doneAt: String? = null,
    val doneBy: String? = null,
    val note: String? = null,
    /** Vom Server erkannter Raum mit seiner Priorität. */
    val room: TaskRoom? = null,
    val photos: List<TaskPhoto> = emptyList(),
)

/** Foto an einem Bereich; „soll" ist das Vorbild der Leitung und zählt nicht als Nachweis. */
@Serializable data class TaskPhoto(val url: String = "", val at: String = "", val kind: String? = null)

/** Raum aus „Räume nach Priorität", der in einer Aufgabe steckt: index 0 ist A. */
@Serializable data class TaskRoom(val id: String = "", val name: String = "", val index: Int = 0)

@Serializable
data class TaskReview(
    val state: String = "",
    val at: String = "",
    val by: String? = null,
    val stars: Int? = null,
    val text: String? = null,
    val points: Int? = null,
)

@Serializable
data class Task(
    val id: String = "",
    val companyId: String? = null,
    val title: String = "",
    val forEmail: String = "",
    val createdBy: String? = null,
    val siteName: String? = null,
    /** YYYY-MM-DD */
    val date: String = "",
    val dueTime: String? = null,
    val note: String? = null,
    /** Wichtigster offener Raum; danach sortiert der Server. */
    val room: TaskRoom? = null,
    val areas: List<TaskArea> = emptyList(),
    val createdAt: String? = null,
    val completedAt: String? = null,
    /** Abgegeben von der Person; danach nimmt die Leitung ab. */
    val finishedAt: String? = null,
    val finishedBy: String? = null,
    val seenAt: String? = null,
    val seenBy: String? = null,
    val review: TaskReview? = null,
    /** Foto-Pflicht: ohne Foto lässt sich die Aufgabe nicht abgeben (wie `photoMissing` im Web). */
    val needsPhoto: Boolean? = null,
) {
    val photoMissing: Boolean
        get() {
            val since = review?.takeIf { it.state == "zurueck" }?.at.orEmpty()
            return needsPhoto == true && areas.none { a -> a.photos.any { it.kind != "soll" && it.at > since } }
        }
    val doneCount: Int get() = areas.count { it.done }
    val isComplete: Boolean get() = areas.isNotEmpty() && doneCount == areas.size

    /** Wie taskStage() auf dem Server: wartet, abgenommen, zurückgegeben. */
    val accepted: Boolean get() = review?.state == "abgenommen"
    val waiting: Boolean get() = !accepted && finishedAt != null
    val returned: Boolean get() = !waiting && review?.state == "zurueck"
}

@Serializable data class TasksResponse(val tasks: List<Task> = emptyList(), val scope: String? = null)
@Serializable data class TaskResponse(val task: Task? = null)

// ── Plan (/api/schedule) ────────────────────────────────────────────────

@Serializable
data class ScheduleEntry(
    val id: String = "",
    /** YYYY-MM-DD */
    val date: String = "",
    /** HH:MM */
    val startTime: String = "",
    val endTime: String? = null,
    val title: String = "",
    val label: String? = null,
    val note: String? = null,
    val assignedBy: String? = null,
    val createdAt: String? = null,
    /** Wer am selben Einsatz mitarbeitet; nur auf Nachfrage des Kalenders dabei. */
    val crew: List<CrewFace> = emptyList(),
    /** Offene oder entschiedene Anfrage der Person (absagen, verschieben). */
    val request: EntryRequest? = null,
) {
    val place: String get() = (label?.takeIf { it.isNotBlank() } ?: title).trim()
}

/** Anfrage zu einem Einsatz: kind "absage" | "verschieben", status "offen" | "genehmigt" | "abgelehnt". */
@Serializable data class EntryRequest(val kind: String = "", val status: String = "", val note: String? = null, val date: String? = null, val startTime: String? = null, val endTime: String? = null, val answer: String? = null)

// ── Einsatz im Detail (GET /api/schedule/detail, dieselbe Quelle wie Web und iPhone) ──
@Serializable data class EntryDetail(
    val entry: ScheduleEntry? = null,
    val person: EntryPerson? = null,
    val employer: EntryEmployer? = null,
    val site: EntrySite? = null,
    val hints: EntryHints? = null,
    val tasks: List<EntryTask> = emptyList(),
    val crew: List<EntryCrew> = emptyList(),
    val absence: EntryAbsence? = null,
    /** Von der Leitung geplant: absagen und verschieben gehen dann als Anfrage an sie. */
    val planned: Boolean = false,
    val canDecide: Boolean = false,
)
@Serializable data class EntryPerson(val name: String = "", val email: String = "", val avatarUrl: String? = null, val me: Boolean = true)
@Serializable data class EntryEmployer(val name: String = "", val own: Boolean = false)
@Serializable data class EntrySite(val id: String? = null, val name: String = "", val address: String? = null, val lat: Double? = null, val lng: Double? = null, val imageUrl: String? = null)
@Serializable data class EntryHints(val access: String? = null, val alarmHint: String? = null, val materials: String? = null, val todo: String? = null, val parking: String? = null, val onSite: String? = null)
@Serializable data class EntryTask(val id: String = "", val title: String = "", val done: Int = 0, val total: Int = 0)
@Serializable data class EntryCrew(val name: String = "", val email: String = "", val avatarUrl: String? = null, val startTime: String? = null, val endTime: String? = null)
@Serializable data class EntryAbsence(val kind: String = "", val status: String = "")
@Serializable data class EntryAnswer(val ok: Boolean = false, val message: String? = null, val deleted: Boolean = false)

// ── Land und Region der Firma (/api/region, Liste aus /api/wissen) ──
@Serializable data class Land(val id: String = "", val name: String = "", val stateWord: String = "", val states: List<LandState> = emptyList())
@Serializable data class LandState(val id: String = "", val name: String = "")
@Serializable data class LandList(val countries: List<Land> = emptyList())
@Serializable data class RegionPick(val country: String = "", val state: String = "")
@Serializable data class RegionNow(val region: RegionPick? = null, val suggestion: RegionPick? = null, val chosen: Boolean = false, val canEdit: Boolean = false)

@Serializable data class CrewFace(val name: String = "", val email: String = "", val avatarUrl: String? = null)

/** GET /api/admin/calendar: Pläne und erledigte Schichten des ganzen Teams (nur Leitung). */
@Serializable data class TeamPlan(val members: List<TeamPlanMember> = emptyList())
@Serializable data class TeamPlanMember(val name: String = "", val email: String = "", val entries: List<ScheduleEntry> = emptyList(), val shifts: List<TeamPlanShift> = emptyList())
@Serializable data class TeamPlanShift(val date: String? = null, val status: String? = null)

@Serializable data class ScheduleResponse(val entries: List<ScheduleEntry> = emptyList())

// ── Firma (/api/company, /api/sites, /api/profile) ──────────────────────

@Serializable
data class JobSite(
    val id: String? = null,
    val name: String = "",
    val address: String? = null,
    val note: String? = null,
    val lat: Double? = null,
    val lng: Double? = null,
    val radiusM: Double? = null,
)

/** Aussehen eines Objekts (GET /api/sites): Farbe, Zeichen, Bild. */
@Serializable data class SiteRecord(val name: String = "", val icon: String? = null, val color: String? = null, val imageUrl: String? = null)
@Serializable data class SiteResponse(val site: SiteRecord = SiteRecord())
@Serializable data class SitesResponse(val sites: List<SiteRecord> = emptyList())

@Serializable
data class CompanyInfo(
    val id: String = "",
    val name: String = "",
    val ownerEmail: String? = null,
    val meinTarif: String? = null,
    /** Tarif der Firma selbst: "free" | "team" | "ultra". */
    val tarif: String? = null,
    /** "firma" = der Tarif kommt von der Firma, man zahlt nichts. */
    val tarifVon: String? = null,
    val sites: List<JobSite>? = null,
    /** Die Firma verlangt den Standort beim Schichtstart, und das gilt für mich (nicht für die Leitung, nicht in der Beispiel-Firma). */
    val mustLocate: Boolean = false,
    /** Regel der Firma (für den Schalter der Leitung). Fehlt der Wert, gilt die Pflicht. */
    val locationRequired: Boolean = true,
    /** Wo eine Schicht starten darf: "objekt", "km" (bis 1 km) oder "frei". Fehlt bei älteren Servern. */
    val startRule: String? = null,
    /** Gekündigt: bis zu diesem Zeitpunkt gilt der bezahlte Tarif noch. Kennt nur die Inhaberin. */
    val planEndsAt: String? = null,
    /** Ältere Kündigung über die Firma (zum Monatsende). */
    val cancelEffectiveAt: String? = null,
) {
    /** Ende des Tarifs, wenn eine Kündigung offen ist. */
    val planEnds: String? get() = planEndsAt ?: cancelEffectiveAt
}

/** GET /api/location-visibility: wer meinen Ort sieht ("team" | "admin" | "none"), für die Leitung dazu Vorgabe und Wahl des Teams. */
@Serializable
data class LocationWho(
    val visibility: String = "admin",
    val companyDefault: String? = null,
    val solo: Boolean = false,
    val isAdmin: Boolean = false,
    val members: List<LocationMember> = emptyList(),
)
@Serializable data class LocationMember(val name: String = "", val email: String = "", val visibility: String = "admin")

@Serializable
data class Member(
    val name: String = "",
    val email: String = "",
    /** "solo" | "lead" */
    val role: String? = null,
    /** "worker" | "client" | "admin" */
    val memberRole: String? = null,
    val avatarUrl: String? = null,
)

@Serializable
data class CompanyResponse(
    val company: CompanyInfo? = null,
    val isOwner: Boolean = false,
    val myMemberRole: String? = null,
    val members: List<Member> = emptyList(),
    /** Schalter auf dem Server (lib/market-switch.ts). Nur ein klares Nein blendet ihn aus. */
    val market: Boolean = true,
)

@Serializable
data class Me(
    val name: String = "",
    val email: String = "",
    val role: String? = null,
    val memberRole: String? = null,
    val avatarUrl: String? = null,
    /** Ein Satz über sich, steht auf der Profilkarte. */
    val about: String = "",
    val phone: String = "",
) {
    /** Leitung = Rolle „lead" (wie `user.role === "lead"` in den Routen). */
    val isLead: Boolean get() = role == "lead"

    /** Auftraggeber: sieht nur seine Objekte. */
    val isClient: Boolean get() = !isLead && memberRole == "client"
}

@Serializable data class GreetingResponse(val text: String? = null)
@Serializable data class CompanyRef(val id: String = "", val name: String = "")
@Serializable
data class ProfileCardData(
    val email: String = "", val name: String = "", val avatarUrl: String? = null, val role: String = "worker", val company: String = "",
    val since: String? = null, val monthMinutes: Int = 0, val shifts: Int = 0, val working: Boolean = false, val phone: String? = null,
    /** Gestalteter Avatar: seine Hintergrundfarbe, das Gesicht steht dann frei über dem Namen. */
    val tone: String? = null,
    val about: String? = null, val stars: Double? = null,
)
@Serializable data class ProfileCardResponse(val card: ProfileCardData? = null)

// ── Datenschutz (/api/privacy) ──────────────────────────────────────────

@Serializable data class PrivacyCounts(val shifts: Int = 0, val tasks: Int = 0, val notifications: Int = 0, val pushDevices: Int = 0)
@Serializable data class PrivacyAccount(val name: String = "", val email: String = "", val createdAt: String? = null)

/** Was über mich gespeichert ist, und ob ein Lösch-Antrag läuft (nur wer eine Firma führt, bis zu 30 Tage). */
@Serializable
data class PrivacyOverview(
    val account: PrivacyAccount = PrivacyAccount(),
    val counts: PrivacyCounts = PrivacyCounts(),
    val isCompanyOwner: Boolean = false,
    val deletionDueBy: String? = null,
)

/** Antwort auf „Konto löschen": sofort gelöscht oder (Firma) nur beantragt, dann mit Frist. */
@Serializable data class DeleteAnswer(val ok: Boolean = false, val pending: Boolean = false, val dueBy: String? = null)

/** Fertige Schicht aus `GET /api/admin/times`, für die Protokolle des Teams. */
@Serializable
data class TeamTime(
    val id: String = "", val userEmail: String = "", val userName: String = "", val startAt: String = "", val endAt: String? = null, val label: String? = null,
)
@Serializable data class TeamTimes(val times: List<TeamTime> = emptyList())
@Serializable data class ProfileResponse(val me: Me? = null, val company: CompanyRef? = null)

// ── Chat (/api/chat) ────────────────────────────────────────────────────

@Serializable
data class Person(val name: String = "", val email: String = "", val role: String? = null, val avatarUrl: String? = null)

@Serializable
data class LastMessage(val body: String = "", val createdAt: String? = null, val fromEmail: String? = null)

@Serializable
data class Conversation(val person: Person = Person(), val lastMessage: LastMessage? = null, val unread: Int = 0, val blocked: Boolean = false)

@Serializable
data class ChatOverview(
    val company: CompanyRef? = null,
    val conversations: List<Conversation> = emptyList(),
    val totalUnread: Int = 0,
    /** Chat-Regeln bestätigt. Ohne Antwort des Servers gilt ja, damit nichts aufblitzt. */
    val rules: Boolean = true,
)

@Serializable
data class ChatFile(
    val id: String = "",
    val name: String = "",
    val type: String = "",
    val size: Long = 0,
    /** Dauer einer Sprachnachricht in Sekunden. */
    val secs: Int? = null,
) {
    val isImage: Boolean get() = type.startsWith("image/")
    val isAudio: Boolean get() = type.startsWith("audio/")
}

/** Zitat in einer Antwort: der Ausschnitt wurde beim Senden festgehalten. */
@Serializable
data class ChatReply(val id: String = "", val fromName: String = "", val text: String = "")

@Serializable data class ChatFileResponse(val file: ChatFile? = null)

@Serializable
data class ChatMessage(
    val id: String = "",
    val fromEmail: String = "",
    val fromName: String? = null,
    val toEmail: String = "",
    val body: String = "",
    val createdAt: String = "",
    val readAt: String? = null,
    val files: List<ChatFile> = emptyList(),
    val place: GeoPoint? = null,
    /** Nach einer Meldung von der Leitung entfernt. */
    val removedAt: String? = null,
    /** Antwort auf eine Nachricht desselben Gesprächs. */
    val replyTo: ChatReply? = null,
)

/** Ansage der Leitung an das ganze Team, mit Lesebestätigung (GET /api/chat/ansagen). */
@Serializable
data class AnnReader(val name: String = "", val at: String? = null, val choice: Int? = null)

@Serializable
data class AnnItem(
    val id: String = "",
    val body: String = "",
    val fromName: String = "",
    val createdAt: String = "",
    val mine: Boolean = false,
    val readAt: String? = null,
    val needsMe: Boolean = false,
    /** Nur für die Leitung: wie viele sie bekommen haben, wer bestätigt hat, wer noch fehlt. */
    val total: Int? = null,
    val read: List<AnnReader> = emptyList(),
    val open: List<AnnReader> = emptyList(),
    val title: String? = null,
    val important: Boolean = false,
    /** Frage mit Antworten zum Antippen, dazu meine Antwort. */
    val options: List<String>? = null,
    val myChoice: Int? = null,
    /** Noch geplant (nur Leitung). */
    val publishAt: String? = null,
) {
    /** Wartet auf meine Bestätigung. */
    val isNew: Boolean get() = needsMe && readAt == null
}

@Serializable
data class AnnSite(val name: String = "", val count: Int = 0)

@Serializable
data class AnnMate(val name: String = "", val email: String = "")

@Serializable
data class AvatarMakeResponse(val me: Me? = null) {
    @Serializable
    data class Me(val avatarMake: Map<String, String>? = null)
}

/** Neue Ansage, von Hand oder von Nello ausgefüllt (POST /api/ai/announce). */
@Serializable
data class AnnDraft(
    val title: String = "",
    val body: String = "",
    val sites: List<String> = emptyList(),
    val people: List<String> = emptyList(),
    val important: Boolean = false,
    val options: List<String> = emptyList(),
    val publishAt: String? = null,
    val until: String? = null,
)

@Serializable
data class AnnDraftReply(val draft: AnnDraft? = null)

@Serializable
data class Announcements(
    val lead: Boolean = false,
    val items: List<AnnItem> = emptyList(),
    /** Wen die Leitung auswählen kann. */
    val sites: List<AnnSite> = emptyList(),
    val people: List<AnnMate> = emptyList(),
) {
    val unread: Int get() = items.count { it.isNew }

    /** Die Leitung sieht die Zeile immer, alle anderen erst, wenn es eine Ansage gibt. */
    val shown: Boolean get() = lead || items.isNotEmpty()
}

@Serializable
data class ChatThread(
    val me: Person? = null,
    val partner: Person? = null,
    val messages: List<ChatMessage> = emptyList(),
    val blocked: Boolean = false,
)

/** Gemeldete Nachricht (GET /api/chat/safety, nur Leitung). */
@Serializable
data class ChatReport(
    val id: String = "",
    val fromName: String = "",
    val text: String = "",
    val reason: String = "",
    val note: String? = null,
    val byName: String = "",
    val status: String = "",
)

@Serializable
data class ChatSafety(val rules: Boolean = true, val reports: List<ChatReport> = emptyList())

@Serializable data class ReportDone(val support: Boolean = false)

@Serializable data class ChatSendResponse(val message: ChatMessage? = null)

// ── Eingang (/api/notifications) ────────────────────────────────────────

@Serializable
data class AppNotification(
    val id: String = "",
    val kind: String? = null,
    val title: String = "",
    val body: String = "",
    val createdAt: String = "",
    val readAt: String? = null,
    val archivedAt: String? = null,
    val deletedAt: String? = null,
    /** „dringend" oder „wichtig", vom Server (lib/notify-level). */
    val level: String? = null,
    /** An wen eine Antwort geht; fehlt, wenn es kein Gegenüber gibt. */
    val replyTo: String? = null,
    val repliedAt: String? = null,
    /** Worum es geht: Schicht, Vertrag, Zeit … und die Person dazu. */
    val ref: NoteRef? = null,
)

@Serializable data class NoteRef(val type: String? = null, val id: String? = null, val email: String? = null)

@Serializable
data class NotificationsResponse(val notifications: List<AppNotification> = emptyList(), val unread: Int = 0)

// ── Leitung: Übersicht (/api/admin/overview) ────────────────────────────

@Serializable
data class OverviewSite(val name: String? = null, val address: String? = null, val within: Boolean? = null)

@Serializable
data class OverviewActive(
    val status: String = "running",
    val startAt: String = "",
    val label: String? = null,
    val site: OverviewSite? = null,
    val breakMinutes: Int? = null,
    val breakStartedAt: String? = null,
)

@Serializable
data class OverviewPlan(val startTime: String = "", val endTime: String? = null, val title: String = "", val label: String? = null)

@Serializable
data class OverviewShift(val startAt: String = "", val endAt: String? = null, val status: String? = null, val label: String? = null)

@Serializable
data class OverviewMember(
    val name: String = "",
    val email: String = "",
    val memberRole: String? = null,
    val avatarUrl: String? = null,
    val active: OverviewActive? = null,
    val todayShifts: List<OverviewShift> = emptyList(),
    val todayPlan: List<OverviewPlan> = emptyList(),
)

@Serializable
data class OverviewSummary(val total: Int = 0, val present: Int = 0, val plannedToday: Int = 0, val openTasks: Int = 0)

@Serializable
data class AdminOverview(
    val members: List<OverviewMember> = emptyList(),
    val summary: OverviewSummary? = null,
    val company: JsonElement? = null,
)

/** GET /api/timesheet?day=…: wer an einem Tag gearbeitet hat, wie lange und was es kostet (nur Leitung). */
@Serializable data class DayGoodwill(val minutes: Int = 0)
@Serializable
data class DayRow(
    val id: String = "", val email: String = "", val name: String = "", val label: String? = null, val status: String? = null,
    val startAt: String = "", val endAt: String? = null, val minutes: Int = 0, val goodwill: DayGoodwill? = null, val wage: Double? = null,
) { val all: Int get() = minutes + (goodwill?.minutes ?: 0) }
@Serializable data class DayRows(val rows: List<DayRow> = emptyList(), val total: Double? = null)

/** GET/POST /api/archiv: das eigene Archiv hinter der Profilkarte, mit Kontonummer und Code. */
@Serializable data class ArchiveState(val number: String = "", val on: Boolean = false, val code: String? = null, val url: String? = null)

// ── Hüllen ──────────────────────────────────────────────────────────────

@Serializable data class ProvidersResponse(val google: Boolean = false, val apple: Boolean = false)
@Serializable data class InviteAnswer(val mailSent: Boolean? = null, val invitePath: String? = null, val path: String? = null)
@Serializable data class OkResponse(val ok: Boolean? = null, val created: Boolean? = null, val message: String? = null)

// ── Aven (/api/ai/ask) ──────────────────────────────────────────────

@Serializable data class AiPlanInfo(val tarif: String? = null, val name: String? = null, val dailyLimit: Int? = null)
@Serializable data class AiStatus(val plan: AiPlanInfo? = null, val usedToday: Int? = null, val model: Boolean = false, val askConsent: Boolean = false)
@Serializable data class AiStep(val label: String = "", val warnings: List<String> = emptyList(), val tool: String? = null)
@Serializable data class AiReply(
    val reply: String? = null, val pendingId: String? = null, val pending: List<AiStep> = emptyList(),
    val mode: String? = null, val intro: String? = null, val show: NelloShow? = null, val actions: List<String> = emptyList(),
    /** Der Tarif reicht nicht: ab welchem es geht („team" oder „ultra"). Darunter stehen die Karten. */
    val upgrade: String? = null,
    val failed: List<String> = emptyList(),
)

/** Karte in Nellos Antwort (`lib/ai/show.ts`): Aufgaben, Menschen, eine Schicht oder der Monat. */
@Serializable data class NelloRoom(val index: Int = 0)
@Serializable data class NelloItem(
    val id: String = "", val title: String = "", val site: String = "", val day: String = "", val late: Boolean = false, val done: Int = 0, val total: Int = 0, val room: NelloRoom? = null,
    val name: String = "", val email: String = "", val text: String = "", val value: String = "",
)
@Serializable data class NelloShow(
    val kind: String = "", val items: List<NelloItem> = emptyList(), val more: Int = 0,
    val site: String = "", val day: String = "", val time: String = "", val month: String = "", val days: Map<String, Float> = emptyMap(),
)

/**
 * Eine Zeile im Gespräch mit Aven. [retry]: Frage, die nicht durchging. [plan]: der Tarif reicht nicht, ab welchem es geht.
 * [shift]: Karte zur eigenen Schicht. [via]: ging an die eigene KI. [done]: was sie in Stundello eingetragen hat.
 */
@Serializable data class AvenLine(
    val mine: Boolean, val text: String, val files: Int = 0, val retry: String? = null, val reported: Boolean = false, val show: NelloShow? = null, val intro: String? = null,
    val saw: List<String> = emptyList(), val plan: String? = null, val shift: ShiftWish? = null, val via: String? = null, val done: AiActivity? = null,
)

// ── KI verbinden (/api/connectors) ──────────────────────────────────

@Serializable data class AiToken(val id: String, val label: String = "", val lastUsedAt: String? = null, val active: Boolean = true, val client: String? = null)
@Serializable data class AiKeyInfo(val set: Boolean = false, val hint: String? = null)
@Serializable data class Connectors(val mcpUrl: String? = null, val tokens: List<AiToken> = emptyList(), val byok: AiKeyInfo? = null, val masterPrompt: String? = null, val aiMode: String? = null)
@Serializable data class AiTokenMade(val token: String? = null)
@Serializable data class AiActivity(
    val id: String, val client: String? = null, val title: String = "", val text: String? = null, val status: String? = null, val updatedAt: String? = null,
    val kind: String? = null, val clientKey: String? = null, val tool: String? = null, val actorEmail: String? = null, val createdAt: String? = null,
    val ref: AiRef? = null, val proof: AiProof? = null,
) {
    val at: String? get() = createdAt ?: updatedAt
    val failed: Boolean get() = status == "fehler"
}
@Serializable data class AiActivities(val items: List<AiActivity> = emptyList(), val connections: List<AiLink> = emptyList())

/** „Zuerst dran": die wichtigsten Räume eines Objekts für heute (GET /api/rooms?today=1&only=…), wie RoomChips auf dem iPhone. */
@Serializable
data class RoomToday(val id: String = "", val name: String = "", val index: Int = 0, val done: Boolean = false)

@Serializable
data class RoomsTodaySite(val site: String = "", val total: Int = 0, val rooms: List<RoomToday> = emptyList())

@Serializable
data class RoomsToday(val sites: List<RoomsTodaySite> = emptyList())

/** Standort im Einsatz für die Leitung (GET /api/admin/live), wie LiveWhere auf Web und iPhone. */
@Serializable
data class LiveSite(val name: String = "", val distanceM: Double = 0.0, val within: Boolean = true)

@Serializable
data class LivePos(val at: String = "", val distanceM: Double? = null, val within: Boolean? = null, val awaySince: String? = null)

@Serializable
data class LiveRow(val email: String = "", val name: String = "", val status: String = "", val site: LiveSite? = null, val livePos: LivePos? = null, val liveWhy: String? = null)

@Serializable
data class AdminLive(val live: List<LiveRow> = emptyList())
