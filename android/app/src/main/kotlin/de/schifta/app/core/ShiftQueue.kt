package de.schifta.app.core

import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Context
import de.schifta.app.SchiftaApp
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.Serializable
import java.io.File
import java.time.Instant

/**
 * Ein Tipp auf Start, Pause, Weiter oder Ende mit der Uhrzeit des Handys in genau diesem Moment.
 * Welche Schicht: [shiftId] vom Server oder [startId], die Kennung des gemerkten Starts.
 */
@Serializable
data class Stamp(
    val id: String = "",
    /** start | pause | resume | stop */
    val kind: String = "",
    val at: String = "",
    val label: String? = null,
    val shiftId: String? = null,
    val startId: String? = null,
    val geo: GeoPoint? = null,
    val earlyReason: String? = null,
    val condition: String? = null,
    val note: String? = null,
)

@Serializable data class StampResult(val id: String = "", val status: String = "", val shiftId: String? = null, val reason: String? = null, val error: String? = null)
@Serializable data class StampReply(val results: List<StampResult> = emptyList(), val shifts: List<Shift>? = null)

/** Die reine Rechnung der Merkliste, ohne Gerät und Netz. */
object Stamps {
    private const val LOCAL = "gemerkt-"

    fun localId(stampId: String): String = LOCAL + stampId
    /** Kennung des gemerkten Starts, wenn der Server diese Schicht noch nicht kennt. */
    fun startOf(shiftId: String): String? = shiftId.takeIf { it.startsWith(LOCAL) }?.removePrefix(LOCAL)

    /**
     * Die Liste vom Server, darauf die Tipps, die er noch nicht kennt, in ihrer Reihenfolge.
     * [offset]: Uhr des Servers minus Uhr des Handys, damit die laufende Zeit auch bei falsch gestellter Uhr stimmt.
     */
    fun over(shifts: List<Shift>, stamps: List<Stamp>, offset: Long = 0L): List<Shift> = stamps.fold(shifts) { list, s ->
        val at = Fmt.millis(s.at)?.let { Instant.ofEpochMilli(it + offset).toString() } ?: s.at
        if (s.kind == "start") {
            val id = localId(s.id)
            // Läuft auf dem Server schon etwas, war die Antwort nur verloren gegangen: nie zwei laufende Schichten zeigen.
            if (list.any { it.id == id || it.isActive }) list
            else listOf(Shift(id = id, status = "running", startAt = at, label = s.label, offline = true, createdAt = at)) + list
        } else {
            val target = s.shiftId ?: s.startId?.let(::localId)
            // Kennt der Server den Start inzwischen, trägt die laufende Schicht seine Kennung statt der gemerkten.
            val hit = list.firstOrNull { it.id == target } ?: list.firstOrNull { it.isActive }.takeIf { s.startId != null }
            if (hit == null) list else list.map { if (it.id == hit.id) step(it, s, at) else it }
        }
    }

    private fun step(shift: Shift, s: Stamp, at: String): Shift {
        val closed = shift.breaks?.map { if (it.endAt == null) it.copy(endAt = at) else it }
        return when {
            s.kind == "pause" && shift.status == "running" -> shift.copy(status = "paused", breaks = shift.breaks.orEmpty() + Period(id = s.id, startAt = at), offline = true)
            s.kind == "resume" && shift.isPaused -> shift.copy(status = "running", breaks = closed, offline = true)
            s.kind == "stop" && shift.isActive -> shift.copy(status = "done", endAt = at, breaks = closed, drives = shift.drives?.map { if (it.endAt == null) it.copy(endAt = at) else it }, note = s.note ?: shift.note, offline = true)
            else -> shift
        }
    }

    /** Was nach einer Antwort noch wartet. Ein inzwischen bekannter Start gibt seine Server-Kennung an die Tipps danach weiter. */
    fun rest(stamps: List<Stamp>, results: List<StampResult>): List<Stamp> {
        val done = results.associateBy { it.id }
        return stamps.filter { it.id !in done }.map { s ->
            val known = s.startId?.let { done[it] }?.shiftId
            if (known != null) s.copy(shiftId = known, startId = null) else s
        }
    }
}

/**
 * Start, Pause, Weiter und Ende ohne Netz (Prüfung 31.12.2026, 15.12 und 3.8: „geht verloren"). Jeder Tipp liegt zuerst hier, je Konto in
 * einer eigenen Datei im privaten Ordner der App, und verschwindet erst, wenn der Server ihn hat. Er bleibt auch nach dem Abmelden liegen und geht
 * mit der nächsten Anmeldung desselben Kontos raus. Schnittstelle: POST /api/shifts/offline.
 */
class ShiftQueue(private val context: Context, private val api: ApiClient, private val account: () -> String?) {
    @Serializable
    private data class Kept(val stamps: List<Stamp> = emptyList(), val notes: List<String> = emptyList())

    /** Immer nur einer schickt: der normale Weg, das Nachreichen beim Öffnen oder der Auftrag im Hintergrund. */
    val lane = Mutex()
    private var mail: String? = null
    private val _stamps = MutableStateFlow<List<Stamp>>(emptyList())
    /** Was für das angemeldete Konto noch wartet, ältestes zuerst. */
    val stamps: StateFlow<List<Stamp>> = _stamps.asStateFlow()
    private val _notes = MutableStateFlow<List<String>>(emptyList())
    /** Was der Server abgelehnt hat, im Wortlaut für die Person. Steht da, bis es jemand gelesen hat. */
    val notes: StateFlow<List<String>> = _notes.asStateFlow()

    private val _delivered = MutableSharedFlow<Unit>(extraBufferCapacity = 1)
    /** Der Auftrag im Hintergrund war dran, während die App offen ist: sie lädt dann neu. */
    val delivered: SharedFlow<Unit> = _delivered.asSharedFlow()

    private fun file(mail: String) = File(File(context.filesDir, "schicht-wartet"), mail.trim().lowercase().hashCode().toUInt().toString(16) + ".json")
    private fun read(mail: String): Kept = runCatching { ApiClient.json.decodeFromString(Kept.serializer(), file(mail).readText()) }.getOrDefault(Kept())

    /** Merkliste dieses Kontos aufschlagen; null beim Abmelden. Gelöscht wird dabei nichts. */
    @Synchronized fun open(email: String?) {
        mail = email?.trim()?.lowercase()?.takeIf { it.isNotEmpty() }
        val kept = mail?.let(::read) ?: Kept()
        _stamps.value = kept.stamps
        _notes.value = kept.notes
    }

    @Synchronized private fun change(mail: String, block: (Kept) -> Kept) {
        val next = block(read(mail))
        runCatching {
            val file = file(mail)
            if (next == Kept()) file.delete()
            else {
                // Erst ganz schreiben, dann umbenennen: ein Absturz lässt nie eine halbe Liste zurück.
                file.parentFile?.mkdirs()
                val part = File(file.path + ".teil")
                part.writeText(ApiClient.json.encodeToString(Kept.serializer(), next))
                part.renameTo(file)
            }
        }
        if (mail == this.mail) {
            _stamps.value = next.stamps
            _notes.value = next.notes
        }
    }

    /** Dieser Tipp geht gerade den normalen Weg. Solange reicht ihn niemand nach, sonst käme er am Server doppelt oder ohne Standort an. */
    @Volatile var held: String? = null

    fun add(stamp: Stamp) { mail?.let { m -> change(m) { k -> k.copy(stamps = k.stamps + stamp) } } }
    fun replace(stamp: Stamp) { mail?.let { m -> change(m) { k -> k.copy(stamps = k.stamps.map { if (it.id == stamp.id) stamp else it }) } } }
    /** Der Server hat ihn (oder will ihn nicht). [shiftId]: die Kennung, die ein Start dort bekommen hat. */
    fun settle(id: String, shiftId: String? = null) { mail?.let { m -> change(m) { k -> k.copy(stamps = Stamps.rest(k.stamps, listOf(StampResult(id = id, shiftId = shiftId)))) } } }
    fun clearNotes() { mail?.let { m -> change(m) { k -> k.copy(notes = emptyList()) } } }
    /** Konto gelöscht: dann bleibt auch hier nichts. */
    fun forget(email: String) = change(email.trim().lowercase()) { Kept() }

    /** Nur von einem Aufrufer, der [lane] hält. Schickt alles Wartende; der neue Stand vom Server oder null, wenn nichts zu tun war. */
    suspend fun send(): List<Shift>? {
        val mine = mail ?: return null
        var fresh: List<Shift>? = null
        // Höchstens 50 je Anfrage; mehr als ein paar Runden braucht niemand.
        repeat(4) {
            val waiting = read(mine).stamps.takeWhile { it.id != held }.take(50)
            if (waiting.isEmpty()) return fresh
            val reply = try {
                api.sendStamps(waiting)
            } catch (e: ApiException) {
                // Der Server kennt den neuen Weg noch nicht: einzeln über den alten, der trägt dieselbe Uhrzeit ein.
                if (e.status == 404 || e.status == 405) api.sendStampsOneByOne(waiting) else throw e
            }
            if (reply.results.isEmpty()) return reply.shifts
            val open = addNotes(waiting, reply)
            change(mine) { k ->
                val ids = waiting.map { it.id }.toSet()
                val no = reply.results.filter { it.status == "refused" && it.id in ids }.mapNotNull { it.error?.takeIf { t -> t.isNotBlank() } }
                k.copy(stamps = Stamps.rest(k.stamps, reply.results.filter { it.id !in open }), notes = (k.notes + no).distinct().takeLast(5))
            }
            fresh = reply.shifts ?: fresh
            if (open.isNotEmpty()) return fresh
        }
        return fresh
    }

    /**
     * Zustand und Notiz vom Beenden gehen nie verloren: trägt die Antwort sie nicht, werden sie an der fertigen Schicht nachgetragen.
     * Zurück kommt, was dabei noch einmal am Netz gescheitert ist und darum liegen bleibt.
     */
    private suspend fun addNotes(sent: List<Stamp>, reply: StampReply): Set<String> {
        val open = mutableSetOf<String>()
        sent.filter { it.kind == "stop" && (it.condition != null || !it.note.isNullOrBlank()) }.forEach { s ->
            val id = reply.results.firstOrNull { it.id == s.id && it.status != "refused" }?.shiftId ?: return@forEach
            val shift = reply.shifts?.firstOrNull { it.id == id } ?: return@forEach
            if (shift.isActive || (if (s.condition != null) shift.closeout != null else !shift.note.isNullOrBlank())) return@forEach
            try {
                api.closeShift(id, s.condition, s.note)
            } catch (e: ApiException) {
                if (e.later) open += s.id
            }
        }
        return open
    }

    /** Für den Auftrag im Hintergrund: Konto aufschlagen, falls die App gerade erst dafür geweckt wurde, und alles schicken. */
    suspend fun deliver(): Boolean {
        if (mail == null) open(account())
        if (mail == null) return true
        lane.withLock { send() }
        _delivered.tryEmit(Unit)
        return _stamps.value.isEmpty()
    }

    /** Sobald das Handy Netz hat, schickt Android die Liste, auch wenn die App dann zu ist. Einmal gestellt genügt. */
    fun schedule() {
        val jobs = context.getSystemService(JobScheduler::class.java) ?: return
        val job = JobInfo.Builder(JOB, ComponentName(context, ShiftQueueJob::class.java)).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).build()
        runCatching { jobs.schedule(job) }
    }

    private companion object { const val JOB = 14 }
}

/** Reicht gemerkte Tipps nach, wenn das Netz wieder da ist. Trägt nur ein, was ein Mensch getippt hat. */
class ShiftQueueJob : JobService() {
    private var work: Job? = null

    override fun onStartJob(params: JobParameters): Boolean {
        val queue = (application as SchiftaApp).queue
        work = CoroutineScope(SupervisorJob() + Dispatchers.Main).launch {
            val done = runCatching { queue.deliver() }.getOrDefault(false)
            jobFinished(params, !done)
        }
        return true
    }

    override fun onStopJob(params: JobParameters): Boolean {
        work?.cancel()
        return true
    }
}
