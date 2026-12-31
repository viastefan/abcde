package de.schifta.app.ui.inbox

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.clickable
import androidx.compose.ui.unit.sp
import de.schifta.app.ui.components.SectionTitle
import androidx.compose.material3.Icon
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.material3.AlertDialog
import androidx.compose.foundation.background
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.combinedClickable
import de.schifta.app.ui.UiText
import de.schifta.app.ui.components.CardShape
import de.schifta.app.ui.theme.cardGround
import de.schifta.app.R
import de.schifta.app.core.AppNotification
import de.schifta.app.core.Fmt
import de.schifta.app.ui.MainViewModel
import de.schifta.app.ui.components.EmptyState
import de.schifta.app.ui.components.PrimaryButton
import de.schifta.app.ui.components.QuietButton
import de.schifta.app.ui.components.ResourceList
import de.schifta.app.ui.components.SchiftaSheet
import de.schifta.app.ui.components.CountBadge
import de.schifta.app.ui.components.StatusDot
import de.schifta.app.ui.components.TextKey
import de.schifta.app.ui.components.VSpace
import de.schifta.app.ui.home.StateTag
import de.schifta.app.ui.home.TagTone
import de.schifta.app.ui.home.appLocale
import de.schifta.app.ui.theme.SunkGround
import de.schifta.app.ui.theme.SunkMark
import de.schifta.app.ui.theme.Schifta
import de.schifta.app.ui.theme.painterResource
import de.schifta.app.ui.web.Area
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.semantics.Role
import de.schifta.app.ui.components.SchiftaField
import kotlinx.coroutines.launch
import java.util.Locale

private fun stamp(iso: String, locale: Locale): String {
    val date = Fmt.localDate(iso) ?: return ""
    return if (date == Fmt.today()) Fmt.time(iso) else Fmt.dayShort(date, locale) + ", " + Fmt.time(iso)
}

/** Unter „Heute" und „Gestern" genügt die Uhrzeit, davor steht das Datum. */
private fun short(iso: String, locale: Locale): String {
    val date = Fmt.localDate(iso) ?: return ""
    return if (!date.isBefore(Fmt.today().minusDays(1))) Fmt.time(iso) else Fmt.dayShort(date, locale)
}

private fun dayWord(iso: String): Int = when (Fmt.localDate(iso)) {
    Fmt.today() -> R.string.today
    Fmt.today().minusDays(1) -> R.string.day_yesterday
    else -> R.string.day_earlier
}

/** Mehrere Nachrichten aus demselben Gespräch an einem Tag sind eine Zeile, wie `InboxPack` auf dem iPhone. Die neueste steht vorn. */
private fun packs(list: List<AppNotification>): List<List<AppNotification>> =
    list.groupBy { n -> if (n.kind == "chat.message") n.title + "|" + n.createdAt.let { Fmt.localDate(it) } else n.id }.values.toList()

/** Wohin eine Nachricht führt. */
sealed interface NoteGoal {
    /** Reiter der App: „TODAY", „TEAM", „PLAN" … */
    data class Tab(val name: String) : NoteGoal
    data class Chat(val email: String) : NoteGoal
    data class Web(val area: Area) : NoteGoal
    data object Chats : NoteGoal
    data object Tasks : NoteGoal
    data object Times : NoteGoal
    data object Connect : NoteGoal
}

/** Ein Tipp bringt dich genau dorthin, wo es etwas zu tun gibt (wie `NoteRouting.swift`). null: es gibt nichts zu öffnen, dann geht die Nachricht selbst auf. */
private fun goalOf(n: AppNotification, isLead: Boolean, isClient: Boolean): NoteGoal? {
    val k = n.kind.orEmpty()
    // Auftraggeber haben keinen Plan und keine Aufgaben, nur ihre Kontrollen, Bewertungen und Dokumente.
    if (isClient) return when {
        k == "inspection" -> NoteGoal.Web(Area.INSPECTIONS)
        k == "report" || k == "agreement" -> NoteGoal.Web(Area.DOCUMENTS)
        else -> null
    }
    return when {
        k.startsWith("chat") -> (n.replyTo ?: n.ref?.email)?.takeIf { it.isNotBlank() }?.let { NoteGoal.Chat(it) } ?: NoteGoal.Chats
        // Jemand fehlt: auf „Heute" steht die rote Karte zum Entscheiden ganz oben.
        k == "shift.start" && isLead -> NoteGoal.Tab("TODAY")
        k == "invite" -> NoteGoal.Tab(if (isLead) "TEAM" else "TODAY")
        k.startsWith("time") -> if (isLead) NoteGoal.Web(Area.APPROVALS) else NoteGoal.Times
        k.startsWith("correction") -> if (isLead) NoteGoal.Web(Area.APPROVALS) else NoteGoal.Times
        k == "assignment" || k.startsWith("plan") || k.startsWith("cover") || k.startsWith("swap") || k.startsWith("shift") -> NoteGoal.Tab("PLAN")
        k in setOf("task.new", "task.done", "task.review") -> NoteGoal.Tasks
        k.startsWith("ki.") -> NoteGoal.Connect
        else -> Area.forNotification(n.kind, isLead)?.let { NoteGoal.Web(it) }
    }
}

/**
 * Eingang: Hinweise der Firma (GET /api/notifications). Ein Tipp markiert als gelesen und führt gleich dorthin, worum es geht.
 * Halten oder „Antworten" öffnet die Nachricht selbst: ganzer Text, antworten, wichtig, archivieren.
 */
@Composable
fun InboxScreen(vm: MainViewModel, isLead: Boolean, isClient: Boolean = false, page: Boolean = false, onGo: (NoteGoal) -> Unit) {
    val locale = appLocale()
    val data by vm.inbox.data.collectAsStateWithLifecycle()
    var open by remember { mutableStateOf<List<AppNotification>?>(null) }
    val unread = data?.unread ?: 0
    var asking by remember { mutableStateOf(false) }

    ResourceList(
        vm.inbox,
        title = if (page) null else stringResource(R.string.tab_inbox),
        statusBarInset = !page,
    ) { inbox ->
        if (inbox.notifications.isNotEmpty()) item(key = "head") { InboxHead(unread, inbox.notifications.filter { it.readAt == null }.mapNotNull { markOf(it)?.second }) }
        // „Alle gelesen" erscheint nur, wenn es etwas zu tun gibt.
        if (unread > 0) item(key = "all") { TextKey(stringResource(R.string.mark_all_read), { asking = true }) }
        if (inbox.notifications.isEmpty()) {
            item(key = "empty") {
                Box(Modifier.fillParentMaxHeight(0.92f), contentAlignment = Alignment.Center) { EmptyState(stringResource(R.string.inbox_empty_title), text = stringResource(R.string.inbox_empty_text)) }
            }
        }
        val rows = packs(inbox.notifications)
        items(rows.size, key = { "n-" + rows[it].first().id }) { i ->
            val pack = rows[i]
            // „Heute", „Gestern", „Früher" über der ersten Nachricht des Tages.
            val day = dayWord(pack.first().createdAt)
            if (i == 0 || dayWord(rows[i - 1].first().createdAt) != day) SectionTitle(stringResource(day), Modifier.padding(top = if (i == 0) 0.dp else 16.dp, bottom = 12.dp))
            val show = {
                open = pack
                vm.markRead(pack)
            }
            NotificationRow(pack, locale, onOpen = show) {
                val goal = goalOf(pack.first(), isLead, isClient)
                if (goal == null) show() else {
                    vm.markRead(pack)
                    onGo(goal)
                }
            }
        }
    }

    if (asking) {
        val c = Schifta.colors
        AlertDialog(
            onDismissRequest = { asking = false },
            containerColor = c.card,
            title = { Text(stringResource(R.string.inbox_ask_all), color = c.ink) },
            text = { Text(pluralStringResource(R.plurals.inbox_ask_text, unread, unread), color = c.soft) },
            confirmButton = {
                TextKey(stringResource(R.string.mark_all_read), {
                    vm.markAllRead()
                    asking = false
                }, color = c.accent)
            },
            dismissButton = { TextKey(stringResource(R.string.cancel), { asking = false }) },
        )
    }

    open?.let { pack ->
        val n = pack.first()
        SchiftaSheet(onDismiss = { open = null }, title = n.title) {
            // Älteste zuerst, wie im Gespräch.
            pack.reversed().forEachIndexed { i, x ->
                if (i > 0) VSpace(16.dp)
                Text(stamp(x.createdAt, locale), style = MaterialTheme.typography.bodyMedium, color = Schifta.colors.soft)
                VSpace(if (pack.size > 1) 2.dp else 12.dp)
                Text(x.body, style = MaterialTheme.typography.bodyLarge, color = Schifta.colors.ink)
            }
            VSpace(24.dp)
            // Auf jede Nachricht mit Gegenüber lässt sich gleich hier antworten (Stefan, 26.12.2026, 22:52).
            if (n.replyTo != null) {
                NoteReply(vm, n) { open = null }
                VSpace(20.dp)
            }
            goalOf(n, isLead, isClient)?.let { goal ->
                val go = {
                    open = null
                    onGo(goal)
                }
                val word = stringResource(
                    when (goal) {
                        is NoteGoal.Chat, NoteGoal.Chats -> R.string.nr_open
                        is NoteGoal.Web -> goal.area.title
                        else -> R.string.open
                    },
                ).let { if (goal is NoteGoal.Web) stringResource(R.string.open_area, it) else it }
                // Lässt sich hier antworten, ist „Senden" die eine blaue Taste.
                if (n.replyTo == null) PrimaryButton(word, go) else QuietButton(word, go, Modifier.fillMaxWidth())
                VSpace(10.dp)
            }
            QuietButton(
                stringResource(if (n.level == null) R.string.mark_important else R.string.mark_normal),
                {
                    vm.markImportant(pack, n.level == null)
                    open = null
                },
                Modifier.fillMaxWidth(),
            )
            VSpace(10.dp)
            QuietButton(
                stringResource(R.string.archive),
                {
                    vm.archive(pack)
                    open = null
                },
                Modifier.fillMaxWidth(),
            )
        }
    }
}

/** Antworten: passende kurze Sätze, freies Feld und auf Wunsch eine Wirkung wie in Nachrichten. Gleich wie `NoteReplySheet` auf dem iPhone. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun NoteReply(vm: MainViewModel, n: AppNotification, onSent: () -> Unit) {
    val scope = rememberCoroutineScope()
    var text by rememberSaveable(n.id) { mutableStateOf("") }
    var effect by rememberSaveable(n.id) { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    val kind = n.kind.orEmpty()
    val quick = when {
        listOf("assignment", "plan.release", "cover").any(kind::startsWith) -> listOf(R.string.nr_fits, R.string.nr_cant)
        kind in setOf("task.done", "shift.done", "room.done") -> listOf(R.string.nr_great, R.string.nr_well)
        else -> listOf(R.string.nr_thanks, R.string.nr_okay, R.string.nr_soon)
    }
    if (text.isEmpty()) {
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            quick.forEach { q ->
                val s = stringResource(q)
                Pill(s, false) { text = s }
            }
        }
        VSpace(10.dp)
    }
    SchiftaField(text, { text = it.take(2000) }, stringResource(R.string.nr_answer), singleLine = false)
    if (text.isNotBlank()) {
        VSpace(10.dp)
        Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf("wumms" to R.string.nr_wumms, "laut" to R.string.nr_laut, "sanft" to R.string.nr_sanft, "konfetti" to R.string.nr_konfetti).forEach { (id, label) ->
                Pill(stringResource(label), effect == id) { effect = if (effect == id) "" else id }
            }
        }
        VSpace(14.dp)
        PrimaryButton(stringResource(R.string.nr_send), {
            if (!busy) {
                busy = true
                scope.launch {
                    if (vm.replyToNote(n, text.trim(), effect.ifEmpty { null })) {
                        vm.say(UiText.Res(R.string.nr_sent))
                        onSent()
                    }
                    busy = false
                }
            }
        }, loading = busy)
    }
}

@Composable
private fun Pill(text: String, on: Boolean, onClick: () -> Unit) {
    val c = Schifta.colors
    Box(
        Modifier.clip(CircleShape).background(if (on) c.buttonBg.copy(alpha = 0.16f) else c.fill).selectable(selected = on, role = Role.Button, onClick = onClick).heightIn(min = 44.dp).padding(horizontal = 16.dp),
        contentAlignment = Alignment.Center,
    ) { Text(text, style = MaterialTheme.typography.titleSmall, color = c.ink, maxLines = 1) }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun NotificationRow(pack: List<AppNotification>, locale: Locale, onOpen: () -> Unit, onClick: () -> Unit) {
    val c = Schifta.colors
    val n = pack.first()
    val fresh = pack.count { it.readAt == null }
    val unread = fresh > 0
    Column(
        Modifier.fillMaxWidth().cardGround(CardShape).combinedClickable(role = Role.Button, onLongClickLabel = stringResource(R.string.nm_more), onLongClick = onOpen, onClick = onClick).padding(16.dp),
    ) {
        Row(verticalAlignment = Alignment.Top) {
            val icon = face(n.kind)
            // Das Zeichen steht frei, ohne Kachel dahinter (Stefan, 26.12.2026, 23:03).
            Icon(painterResource(icon), contentDescription = null, tint = c.ink, modifier = Modifier.padding(top = 1.dp).size(24.dp).alpha(if (unread) 1f else 0.55f))
            Spacer(Modifier.width(14.dp))
            Column(Modifier.weight(1f)) {
                markOf(n)?.let { (text, tone) -> StateTag(stringResource(text), tone, Modifier.padding(bottom = 5.dp)) }
                Row {
                    Text(n.title, style = MaterialTheme.typography.titleMedium, color = c.ink, maxLines = 2, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                    Spacer(Modifier.width(10.dp))
                    Text(short(n.createdAt, locale), style = MaterialTheme.typography.bodyMedium.copy(fontSize = 14.sp), color = c.faint, maxLines = 1, modifier = Modifier.padding(top = 2.dp))
                    if (unread) {
                        Spacer(Modifier.width(7.dp))
                        // Mehrere ungelesene: die Anzahl statt des Punkts (Stefan, 26.12.2026, 21:43).
                        if (fresh > 1) CountBadge(fresh, Modifier.padding(top = 1.dp)) else StatusDot(c.accent, Modifier.padding(top = 7.dp), size = 9.dp)
                    }
                }
                if (n.body.isNotBlank()) Text(n.body, style = MaterialTheme.typography.bodyMedium, color = c.soft, maxLines = 3, overflow = TextOverflow.Ellipsis)
                // Antworten geht direkt von hier, an die Person, um die es geht (Stefan, 26.12.2026, 22:52).
                if (n.replyTo != null) Box(
                    Modifier.padding(top = 9.dp).clip(CircleShape).background(c.fill).clickable(role = Role.Button, onClick = onOpen).heightIn(min = 40.dp).padding(horizontal = 15.dp),
                    contentAlignment = Alignment.Center,
                ) { Text(stringResource(if (n.repliedAt == null) R.string.nr_answer else R.string.nr_answered), style = MaterialTheme.typography.titleSmall, color = if (n.repliedAt == null) c.ink else c.soft, maxLines = 1) }
            }
        }
    }
}

/** Das farbige Wort über der Nachricht, dieselben Regeln wie `NoteMark` auf dem iPhone (Stefan, 31.12.2026, 11:20). Gelesen werden Art und Titel, die deutsch vom Server kommen. */
private fun markOf(n: AppNotification): Pair<Int, TagTone>? {
    val k = n.kind.orEmpty()
    val head = n.title.lowercase()
    if (k == "time.decision") when {
        "freigegeben" in head -> return R.string.nm_released to TagTone.BLUE
        "zurück" in head -> return R.string.nm_returned to TagTone.YELLOW
        "korrigiert" in head -> return R.string.nm_corrected to TagTone.YELLOW
    }
    if (k in setOf("shift.done", "task.done", "room.done")) return R.string.nm_done to TagTone.GREEN
    if (k == "shift.decision" && "nicht angetreten" in head) return R.string.au_missing to TagTone.RED
    if (k.endsWith(".decision")) {
        if ("abgelehnt" in head) return R.string.nm_rejected to TagTone.RED
        if (listOf("genehmigt", "bestätigt", "verschoben", "freigegeben", "entschuldigt", "eingetragen", "angenommen").any { it in head }) return R.string.nm_approved to TagTone.BLUE
    }
    if (n.readAt != null && n.level == null) return null
    if (k == "shift.start" && "noch nicht begonnen" in head) return R.string.nm_missing to TagTone.RED
    if (k == "incident.new" || k == "note.damage" || "zahlung hat nicht geklappt" in (head + " " + n.body.lowercase())) return R.string.nm_risk to TagTone.RED
    return when (n.level) {
        "dringend" -> R.string.level_urgent to TagTone.YELLOW
        "wichtig" -> R.string.level_important to TagTone.YELLOW
        else -> null
    }
}

/** Zeichen je Art, damit man auf einen Blick sieht, worum es geht (wie InboxView.swift). */
private fun face(kind: String?): Int {
    val k = kind.orEmpty()
    return when {
        k.startsWith("chat") -> R.drawable.i3d_chat
        k == "invite" -> R.drawable.i3d_team
        k.startsWith("swap") || k.startsWith("plan") || k in setOf("assignment", "cover.assigned", "shift.request", "shift.decision") -> R.drawable.i3d_kalender
        k.startsWith("shift") || k.startsWith("time") || k.startsWith("correction") -> R.drawable.i3d_uhr
        k.startsWith("absence") -> R.drawable.i3d_sanduhr
        k.startsWith("material") -> R.drawable.i3d_objekte
        k == "task.new" || k == "task.done" || k == "task.review" -> R.drawable.i3d_aufgaben
        k == "wage.paid" -> R.drawable.i3d_geld
        k.startsWith("contract") || k == "agreement" -> R.drawable.i3d_vertrag
        else -> R.drawable.i3d_glocke
    }
}

/** Kopf, weiß in die Seite eingelassen: wie viele neue es gibt, daneben das Zeichen in seiner Farbe geprägt. */
@Composable
private fun InboxHead(unread: Int, marks: List<TagTone> = emptyList()) {
    val c = Schifta.colors
    Box(Modifier.fillMaxWidth().clip(RoundedCornerShape(26.dp))) {
        SunkGround(Modifier.matchParentSize())
        SunkMark(R.drawable.i3d_chat, 104.dp, Modifier.align(Alignment.TopEnd))
        Column(Modifier.padding(start = 20.dp, end = 84.dp, top = 20.dp, bottom = 20.dp)) {
            Text(
                if (unread == 0) stringResource(R.string.inbox_all_read) else pluralStringResource(R.plurals.inbox_new, unread, unread),
                style = MaterialTheme.typography.headlineMedium, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis,
            )
            // Was wichtig ist, steht leicht gefärbt gleich im Kopf (Stefan, 31.12.2026, 10:49).
            val red = marks.count { it == TagTone.RED }
            val yellow = marks.count { it == TagTone.YELLOW }
            if (red + yellow > 0) Row(Modifier.padding(top = 8.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                if (red > 0) StateTag(stringResource(R.string.inbox_red, red), TagTone.RED)
                if (yellow > 0) StateTag(stringResource(R.string.inbox_yellow, yellow), TagTone.YELLOW)
            } else Text(stringResource(if (unread == 0) R.string.inbox_up_to_date else R.string.inbox_tap_hint), style = MaterialTheme.typography.bodyLarge, color = c.soft)
        }
    }
}
