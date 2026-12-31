package de.schifta.app.ui.plan

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.LocationOn
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import de.schifta.app.R
import de.schifta.app.core.EntryDetail
import de.schifta.app.core.EntryRequest
import de.schifta.app.core.Fmt
import de.schifta.app.core.ScheduleEntry
import de.schifta.app.ui.Intents
import de.schifta.app.ui.MainViewModel
import de.schifta.app.ui.UiText
import de.schifta.app.ui.admin.TaskRing
import de.schifta.app.ui.components.ApproveSheet
import de.schifta.app.ui.components.Avatar
import de.schifta.app.ui.components.BigWheel
import de.schifta.app.ui.components.ErrorNote
import de.schifta.app.ui.components.LoadingBox
import de.schifta.app.ui.components.NameLine
import de.schifta.app.ui.components.NavRow
import de.schifta.app.ui.components.PrimaryButton
import de.schifta.app.ui.components.QuietButton
import de.schifta.app.ui.components.RowGroup
import de.schifta.app.ui.components.SchiftaField
import de.schifta.app.ui.components.SchiftaSheet
import de.schifta.app.ui.components.SectionTitle
import de.schifta.app.ui.components.VSpace
import de.schifta.app.ui.components.text
import de.schifta.app.ui.home.SiteThumb
import de.schifta.app.ui.home.appLocale
import de.schifta.app.ui.home.briefSpan
import de.schifta.app.ui.home.minutesBetween
import de.schifta.app.ui.theme.Schifta
import de.schifta.app.ui.toUiText
import kotlinx.coroutines.launch
import java.time.LocalDate
import java.util.Locale

/** Was die Person mit ihrem Einsatz tun kann (POST /api/schedule/request), wie am iPhone. */
private enum class Ask(val kind: String, val title: Int) {
    QUESTION("frage", R.string.es_ask),
    MOVE("verschieben", R.string.es_move),
    SICK("krank", R.string.es_sick),
    CANCEL("absage", R.string.es_cancel),
}

/**
 * Ein Einsatz im Detail, wie `ShiftDetailSheet` am iPhone: Objekt, Zeit, Adresse mit Route, Hinweise, wer mit dabei ist und die Aufgaben.
 * Die Person fragt nach, verschiebt, meldet sich krank oder sagt ab; die Leitung entscheidet über eine offene Anfrage.
 * [email] und [who] nur, wenn die Leitung den Einsatz einer anderen Person öffnet.
 */
@Composable
fun EntrySheet(vm: MainViewModel, entry: ScheduleEntry, email: String?, who: String?, photo: String?, onPlanning: (() -> Unit)?, onChanged: () -> Unit, onDismiss: () -> Unit) {
    val locale = appLocale()
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var run by remember { mutableIntStateOf(0) }
    var detail by remember { mutableStateOf<EntryDetail?>(null) }
    var failed by remember { mutableStateOf<UiText?>(null) }
    var ask by rememberSaveable { mutableStateOf<Ask?>(null) }
    var approving by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<UiText?>(null) }
    LaunchedEffect(run) {
        failed = null
        vm.entryDetail(entry.id, email).onSuccess { detail = it }.onFailure { failed = it.toUiText() }
    }
    // Schon Geladenes steht sofort da, der Rest kommt vom Server nach.
    val now = detail?.entry ?: entry
    val date = Fmt.parseDay(now.date)
    val day = date?.let { if (it == Fmt.today()) stringResource(R.string.today) + ", " + Fmt.dayShort(it, locale) else Fmt.dayLong(it, locale) } ?: now.date
    val own = detail?.planned == false && detail != null
    val request = now.request
    val cancelled = stringResource(R.string.es_gone)

    val close: () -> Unit = { if (!busy) onDismiss() }
    val act = ask
    if (act != null) {
        AskSheet(
            act, now, own, busy, error, onBack = { if (!busy) { ask = null; error = null } }, onDismiss = close,
        ) { fields ->
            if (!busy) {
                busy = true
                error = null
                scope.launch {
                    vm.entryRequest(entry.id, act.kind, fields).onSuccess { answer ->
                        busy = false
                        ask = null
                        onChanged()
                        // Absage und neue Zeit stehen danach im Blatt. Alles andere ist erledigt: Blatt zu, die Antwort steht unten.
                        if (answer.deleted || act == Ask.QUESTION || act == Ask.SICK) {
                            vm.say(answer.message?.let { UiText.Plain(it) } ?: UiText.Res(R.string.es_sent))
                            onDismiss()
                        } else run++
                    }.onFailure {
                        busy = false
                        error = it.toUiText()
                    }
                }
            }
        }
        return
    }

    val decide: (Boolean) -> Unit = { yes ->
        if (!busy && email != null) {
            busy = true
            error = null
            scope.launch {
                val e = vm.decideEntry(entry.id, email, yes)
                busy = false
                if (e == null) {
                    approving = false
                    if (yes && request?.kind == "absage") vm.say(UiText.Plain(cancelled))
                    onChanged()
                    // Eine bestätigte Absage nimmt den Einsatz aus dem Plan: hier gibt es dann nichts mehr zu zeigen.
                    if (yes && request?.kind == "absage") onDismiss() else run++
                } else error = e
            }
        }
    }
    val open = detail?.canDecide == true && request != null

    SchiftaSheet(onDismiss = close, title = day, foot = {
        if (open) Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            QuietButton(stringResource(R.string.au_reject), { decide(false) }, Modifier.weight(1f).heightIn(min = 50.dp), enabled = !busy)
            PrimaryButton(stringResource(R.string.es_agree), { error = null; approving = true }, Modifier.weight(1f), loading = busy && !approving)
        }
    }) {
        val c = Schifta.colors
        Row(verticalAlignment = Alignment.CenterVertically) {
            SiteThumb(now.place, size = 64.dp)
            Spacer(Modifier.width(14.dp))
            Column(Modifier.weight(1f)) {
                NameLine(now.place, MaterialTheme.typography.titleLarge, c.ink)
                Text(timeLine(now), style = MaterialTheme.typography.bodyLarge.copy(fontFeatureSettings = "tnum"), color = c.soft, maxLines = 1, overflow = TextOverflow.Ellipsis)
                now.title.trim().takeIf { it.isNotBlank() && it != now.place }?.let { Text(it, style = MaterialTheme.typography.bodyMedium, color = c.soft, maxLines = 2, overflow = TextOverflow.Ellipsis) }
            }
        }
        if (who != null) Row(Modifier.padding(top = 16.dp), verticalAlignment = Alignment.CenterVertically) {
            Avatar(who, size = 40.dp, photo = photo, email = email)
            Spacer(Modifier.width(12.dp))
            Text(who, style = MaterialTheme.typography.titleMedium, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
        }
        if (detail?.absence != null) Text(stringResource(R.string.au_away), style = MaterialTheme.typography.titleSmall, color = c.ink, modifier = Modifier.padding(top = 14.dp).clip(CircleShape).background(c.fill).padding(horizontal = 14.dp, vertical = 8.dp))
        if (request != null) Column(Modifier.padding(top = 16.dp).fillMaxWidth().clip(RoundedCornerShape(20.dp)).background(c.accentSoft).padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(requestLine(request, who?.substringBefore(' '), locale), style = MaterialTheme.typography.titleSmall, color = c.ink)
            (request.answer ?: request.note)?.takeIf { it.isNotBlank() }?.let { Text("„$it“", style = MaterialTheme.typography.bodyMedium, color = c.soft) }
            if (request.status == "offen" && email == null) Box(
                Modifier.padding(top = 8.dp).clip(CircleShape).background(c.card).clickable(enabled = !busy, role = Role.Button) {
                    busy = true
                    error = null
                    scope.launch {
                        vm.entryRequest(entry.id, "zurueckziehen").onSuccess { onChanged(); run++ }.onFailure { error = it.toUiText() }
                        busy = false
                    }
                }.heightIn(min = 40.dp).padding(horizontal = 16.dp),
                contentAlignment = Alignment.Center,
            ) { Text(stringResource(R.string.es_withdraw), style = MaterialTheme.typography.titleSmall, color = c.ink) }
        }
        if (!approving) error?.let { ErrorNote(it.text(), Modifier.padding(top = 12.dp)) }
        now.note?.takeIf { it.isNotBlank() }?.let {
            Text(it, style = MaterialTheme.typography.bodyLarge, color = c.ink, modifier = Modifier.padding(top = 16.dp).fillMaxWidth().clip(RoundedCornerShape(20.dp)).background(c.fill).padding(horizontal = 16.dp, vertical = 13.dp))
        }
        val d = detail
        if (d == null) {
            if (failed == null) LoadingBox() else {
                ErrorNote(failed?.text().orEmpty(), Modifier.padding(top = 16.dp))
                VSpace(12.dp)
                QuietButton(stringResource(R.string.retry), { run++ }, Modifier.fillMaxWidth())
            }
        } else {
            Place(d) { goal -> Intents.route(context, goal) }
            Hints(d)
            if (d.crew.isNotEmpty()) {
                SectionTitle(stringResource(R.string.es_with), Modifier.padding(top = 20.dp, bottom = 10.dp))
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    d.crew.forEach { p ->
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Avatar(p.name.ifBlank { p.email }, size = 40.dp, photo = p.avatarUrl, email = p.email)
                            Spacer(Modifier.width(12.dp))
                            Text(p.name.ifBlank { p.email }, style = MaterialTheme.typography.titleSmall, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                            Text(listOfNotNull(p.startTime, p.endTime).joinToString(" – "), style = MaterialTheme.typography.bodyMedium.copy(fontFeatureSettings = "tnum"), color = c.soft, maxLines = 1)
                        }
                    }
                }
            }
            if (d.tasks.isNotEmpty()) {
                SectionTitle(stringResource(R.string.tab_tasks), Modifier.padding(top = 20.dp, bottom = 10.dp))
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    d.tasks.forEach { t ->
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            TaskRing(if (t.total == 0) 0f else t.done / t.total.toFloat(), 22.dp)
                            Spacer(Modifier.width(12.dp))
                            Text(t.title, style = MaterialTheme.typography.titleSmall, color = c.ink, maxLines = 2, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                        }
                    }
                }
            }
            val coming = date != null && !date.isBefore(Fmt.today())
            val asks = if (email != null) emptyList() else Ask.entries.filter { a ->
                // Nachfragen und krank melden braucht eine Leitung über einem; ändern geht nur, solange nichts offen ist.
                when (a) {
                    Ask.QUESTION -> d.employer != null && !d.employer.own
                    Ask.SICK -> coming && d.employer != null && !d.employer.own && d.absence == null
                    else -> coming && request?.status != "offen"
                }
            }
            if (asks.isNotEmpty()) RowGroup(Modifier.padding(top = 22.dp)) {
                asks.forEach { a -> NavRow(askTitle(a, own), { error = null; ask = a }) }
            }
            if (email != null && onPlanning != null) RowGroup(Modifier.padding(top = 22.dp)) { NavRow(stringResource(R.string.es_planning), { onDismiss(); onPlanning() }) }
        }
    }

    if (approving && request != null) {
        val name = who ?: email.orEmpty()
        val cancel = request.kind == "absage"
        ApproveSheet(
            title = stringResource(if (cancel) R.string.es_ok_cancel else R.string.es_ok_move), yes = stringResource(R.string.es_agree), name = name, email = email, photo = photo,
            rows = buildList {
                add(stringResource(R.string.es_shift) to now.place)
                add(stringResource(R.string.es_when) to day + "\n" + timeLine(now))
                if (!cancel) add(stringResource(R.string.es_new_time) to wish(request, locale))
                request.note?.takeIf { it.isNotBlank() }?.let { add(stringResource(R.string.es_note) to it) }
            },
            effects = listOf(stringResource(if (cancel) R.string.es_then_cancel else R.string.es_then_move), stringResource(R.string.es_then_note, name.substringBefore(' '))),
            busy = busy, error = error?.text(), onDismiss = { approving = false; error = null }, onYes = { decide(true) },
        )
    }
}

@Composable
private fun askTitle(a: Ask, own: Boolean): String = stringResource(if (a == Ask.CANCEL && own) R.string.es_delete else a.title)

@Composable
private fun timeLine(e: ScheduleEntry): String {
    val span = listOfNotNull(e.startTime.takeIf { it.isNotBlank() }, e.endTime?.takeIf { it.isNotBlank() }).joinToString(" – ")
    val total = minutesBetween(e.startTime, e.endTime)
    return listOfNotNull(span.takeIf { it.isNotBlank() }, total?.let { briefSpan(it) }).joinToString(", ")
}

private fun wish(r: EntryRequest, locale: Locale): String =
    listOfNotNull(Fmt.parseDay(r.date)?.let { Fmt.dayShort(it, locale) }, listOfNotNull(r.startTime, r.endTime).joinToString(" – ").takeIf { it.isNotBlank() }).joinToString(", ")

@Composable
private fun requestLine(r: EntryRequest, who: String?, locale: Locale): String = when {
    r.status == "abgelehnt" -> stringResource(R.string.es_refused)
    r.status == "genehmigt" -> stringResource(R.string.es_approved)
    r.kind == "absage" -> if (who != null) stringResource(R.string.es_wants_cancel, who) else stringResource(R.string.es_asked_cancel)
    else -> if (who != null) stringResource(R.string.es_wants_move, who, wish(r, locale)) else stringResource(R.string.es_asked_move, wish(r, locale))
}

@Composable
private fun Place(d: EntryDetail, onRoute: (String) -> Unit) {
    val c = Schifta.colors
    val site = d.site ?: return
    val line = site.address?.takeIf { it.isNotBlank() }
    val goal = line ?: if (site.lat != null && site.lng != null) "${site.lat},${site.lng}" else return
    Row(Modifier.padding(top = 18.dp).fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        // Straße und Ort untereinander, nie abgeschnitten.
        Text(line?.replaceFirst(", ", "\n").orEmpty(), style = MaterialTheme.typography.bodyLarge, color = c.ink, modifier = Modifier.weight(1f))
        Spacer(Modifier.width(12.dp))
        Row(Modifier.clip(CircleShape).background(c.fill).clickable(role = Role.Button) { onRoute(goal) }.heightIn(min = 44.dp).padding(horizontal = 16.dp), verticalAlignment = Alignment.CenterVertically) {
            Icon(Icons.Filled.LocationOn, contentDescription = null, tint = c.ink, modifier = Modifier.size(17.dp))
            Spacer(Modifier.width(6.dp))
            Text(stringResource(R.string.route), style = MaterialTheme.typography.titleSmall, color = c.ink, maxLines = 1)
        }
    }
}

@Composable
private fun Hints(d: EntryDetail) {
    val c = Schifta.colors
    val h = d.hints ?: return
    val rows = listOf(R.string.es_todo to h.todo, R.string.es_access to h.access, R.string.es_alarm to h.alarmHint, R.string.es_parking to h.parking, R.string.area_materials to h.materials, R.string.es_onsite to h.onSite)
        .mapNotNull { (label, text) -> text?.takeIf { it.isNotBlank() }?.let { label to it } }
    if (rows.isEmpty()) return
    SectionTitle(stringResource(R.string.es_good), Modifier.padding(top = 20.dp, bottom = 10.dp))
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(22.dp)).background(c.card).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        rows.forEach { (label, text) ->
            Column {
                Text(stringResource(label), style = MaterialTheme.typography.bodySmall, color = c.soft)
                Text(text, style = MaterialTheme.typography.bodyLarge, color = c.ink)
            }
        }
    }
}

/** Eine Anfrage stellen: höchstens ein Satz, dann Tag und Zeit zum Drehen oder ein kurzer Text. */
@Composable
private fun AskSheet(act: Ask, entry: ScheduleEntry, own: Boolean, busy: Boolean, error: UiText?, onBack: () -> Unit, onDismiss: () -> Unit, onSend: (Map<String, String>) -> Unit) {
    val locale = appLocale()
    val today = Fmt.today()
    val from = Fmt.parseDay(entry.date)?.takeIf { !it.isBefore(today) } ?: today
    var note by rememberSaveable { mutableStateOf("") }
    // Verschieben ab heute, krank ab dem Tag des Einsatzes.
    val days = remember(act) { (0L..60L).map { (if (act == Ask.SICK) from else today).plusDays(it) } }
    var day by rememberSaveable { mutableStateOf(Fmt.dayKey(from)) }
    val times = remember(entry.startTime) { ((0 until 96).map { clock(it * 15) } + entry.startTime).filter { it.length == 5 }.distinct().sorted() }
    var start by rememberSaveable { mutableStateOf(entry.startTime.takeIf { it in times } ?: "08:00") }
    // Die Dauer bleibt, wie sie war.
    val length = minutesBetween(entry.startTime, entry.endTime)
    val end = length?.let { clock((minutes(start) + it) % 1440) }
    val ready = when (act) {
        Ask.QUESTION -> note.isNotBlank()
        Ask.MOVE -> day != entry.date || start != entry.startTime
        else -> true
    }
    SchiftaSheet(onDismiss = onDismiss, title = askTitle(act, own), onBack = onBack, foot = {
        PrimaryButton(
            stringResource(
                when {
                    act == Ask.QUESTION -> R.string.es_send
                    act == Ask.SICK -> R.string.es_sick
                    act == Ask.CANCEL && own -> R.string.es_delete
                    act == Ask.MOVE && own -> R.string.es_move
                    else -> R.string.es_request
                },
            ),
            {
                onSend(buildMap {
                    if (note.isNotBlank()) put("note", note.trim())
                    if (act == Ask.SICK) put("to", day)
                    if (act == Ask.MOVE) {
                        put("date", day)
                        put("startTime", start)
                        if (end != null) put("endTime", end)
                    }
                })
            },
            enabled = ready, loading = busy, danger = act == Ask.CANCEL && own,
        )
    }) {
        val c = Schifta.colors
        Text(
            stringResource(
                when (act) {
                    Ask.QUESTION -> R.string.es_ask_text
                    Ask.SICK -> R.string.es_sick_text
                    Ask.CANCEL -> if (own) R.string.es_delete_text else R.string.es_cancel_text
                    Ask.MOVE -> if (own) R.string.es_move_own else R.string.es_move_text
                },
            ),
            style = MaterialTheme.typography.bodyLarge, color = c.soft,
        )
        if (act == Ask.SICK) SectionTitle(stringResource(R.string.es_sick_until), Modifier.padding(top = 16.dp))
        if (act == Ask.SICK || act == Ask.MOVE) {
            val big = MaterialTheme.typography.headlineLarge
            Row(Modifier.fillMaxWidth().padding(top = 6.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                BigWheel(
                    days, Fmt.parseDay(day) ?: from, { d: LocalDate -> day = Fmt.dayKey(d) }, name = stringResource(R.string.wheel_day), say = { Fmt.dayLong(it, locale) },
                    modifier = Modifier.weight(1f), rowHeight = 50.dp, height = 250.dp, lead = 4.dp,
                ) { Text(Fmt.dayShort(it, locale), style = big, color = c.ink, maxLines = 1, softWrap = false, overflow = TextOverflow.Ellipsis) }
                if (act == Ask.MOVE) BigWheel(
                    times, start, { start = it }, name = stringResource(R.string.es_start), say = { it },
                    modifier = Modifier.width(112.dp), rowHeight = 50.dp, height = 250.dp, lead = 4.dp,
                ) { Text(it, style = big.copy(fontFeatureSettings = "tnum"), color = c.accent, maxLines = 1, softWrap = false) }
            }
            if (act == Ask.MOVE) Text(
                listOfNotNull(Fmt.parseDay(day)?.let { Fmt.dayLong(it, locale) }, listOfNotNull(start, end).joinToString(" – ")).joinToString(", "),
                style = MaterialTheme.typography.titleSmall, color = c.ink, modifier = Modifier.padding(top = 4.dp, bottom = 12.dp),
            )
        }
        if (!(act == Ask.CANCEL && own) && !(act == Ask.MOVE && own)) {
            VSpace(14.dp)
            SchiftaField(
                note, { note = it.take(500) }, stringResource(if (act == Ask.QUESTION) R.string.es_ask_hint else R.string.es_reason),
                keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences), singleLine = false, enabled = !busy,
            )
        }
        error?.let { ErrorNote(it.text(), Modifier.padding(top = 14.dp)) }
    }
}

private fun clock(min: Int): String = String.format(Locale.ROOT, "%02d:%02d", min / 60, min % 60)
private fun minutes(hm: String): Int = hm.split(":").mapNotNull { it.toIntOrNull() }.let { if (it.size == 2) it[0] * 60 + it[1] else 0 }
