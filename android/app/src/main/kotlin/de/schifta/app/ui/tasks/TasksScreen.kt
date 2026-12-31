package de.schifta.app.ui.tasks

import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material.icons.filled.KeyboardArrowUp
import androidx.compose.material.icons.filled.Star
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import de.schifta.app.R
import de.schifta.app.core.Fmt
import de.schifta.app.core.Task
import de.schifta.app.core.TaskArea
import de.schifta.app.ui.Intents
import de.schifta.app.ui.MainViewModel
import de.schifta.app.ui.SessionState
import de.schifta.app.ui.UiText
import de.schifta.app.ui.admin.TaskRing
import de.schifta.app.ui.components.LocalNello
import de.schifta.app.ui.components.NelloWay
import de.schifta.app.ui.components.CardShape
import de.schifta.app.ui.components.EmptyState
import de.schifta.app.ui.components.PrimaryButton
import de.schifta.app.ui.components.QuietButton
import de.schifta.app.ui.components.ResourceList
import de.schifta.app.ui.components.SchiftaField
import de.schifta.app.ui.components.SchiftaSheet
import de.schifta.app.ui.components.SectionTitle
import de.schifta.app.ui.components.TextKey
import de.schifta.app.ui.home.PrioTag
import de.schifta.app.ui.home.appLocale
import de.schifta.app.ui.theme.Schifta
import de.schifta.app.ui.theme.cardGround

/** Aufgaben: heute, offen von früher, kommende. Bereiche lassen sich direkt abhaken. */
@Composable
fun TasksScreen(vm: MainViewModel, isLead: Boolean, page: Boolean = false) {
    val company by vm.company.data.collectAsStateWithLifecycle()
    val session by vm.session.collectAsStateWithLifecycle()
    val myEmail = (session as? SessionState.SignedIn)?.profile?.me?.email.orEmpty().lowercase()
    val me = stringResource(R.string.you_word)
    val names = company?.members.orEmpty().associate { it.email.lowercase() to it.name }
    // Die Leitung sieht, für wen eine Aufgabe ist; sie selbst heißt „Ich".
    val person: (Task) -> String? = { t -> if (!isLead) null else if (t.forEmail.lowercase() == myEmail) me else names[t.forEmail.lowercase()] }
    // Nie zwei blaue Tasten auf einem Bildschirm (Stefan, 30.12.2026, 03:04): blau ist die Karte, die man zuletzt aufgeklappt hat, sonst die erste offene.
    var front by rememberSaveable { mutableStateOf<String?>(null) }
    val locale = appLocale()
    val todayKey = Fmt.dayKey(Fmt.today())
    val horizon = Fmt.dayKey(Fmt.today().plusDays(14))

    ResourceList(vm.tasks, title = if (page) null else stringResource(R.string.tab_tasks), statusBarInset = !page) { all ->
        val today = all.filter { it.date == todayKey }.sortedBy { it.dueTime ?: "99" }
        val earlier = all.filter { it.date < todayKey && (it.waiting || (!it.isComplete && it.completedAt == null)) }.sortedBy { it.date }
        val upcoming = all.filter { it.date > todayKey && it.date <= horizon }.sortedWith(compareBy({ it.date }, { it.dueTime ?: "99" }))
        val main = front?.takeIf { id -> all.any { it.id == id && !it.accepted } } ?: today.firstOrNull { !it.accepted && !it.waiting }?.id

        if (today.isEmpty() && earlier.isEmpty() && upcoming.isEmpty()) {
            item(key = "empty") {
                val nello = LocalNello.current
                val task = stringResource(R.string.say_task_1)
                val stock = stringResource(R.string.say_task_2)
                EmptyState(
                    stringResource(R.string.tasks_empty_title), text = if (isLead) null else stringResource(R.string.tasks_empty_text),
                    ways = nello?.let { open -> listOf(NelloWay(stringResource(R.string.way_task)) { open(task) }, NelloWay(stringResource(R.string.way_stock)) { open(stock) }) }.orEmpty(),
                )
            }
        }
        if (today.isNotEmpty()) {
            item(key = "h-today") { SectionTitle(stringResource(R.string.today), Modifier.padding(top = 8.dp, bottom = 2.dp)) }
            items(today.size, key = { "t-" + today[it].id }) { i ->
                TaskCard(vm, isLead, today[i], startOpen = true, dayText = null, person = person(today[i]), blue = main == today[i].id, onFront = { front = it }) { area, done ->
                    vm.toggleArea(today[i], area.id, done)
                }
            }
        }
        if (earlier.isNotEmpty()) {
            item(key = "h-earlier") { SectionTitle(stringResource(R.string.tasks_earlier), Modifier.padding(top = 16.dp, bottom = 2.dp)) }
            items(earlier.size, key = { "e-" + earlier[it].id }) { i ->
                val t = earlier[i]
                TaskCard(vm, isLead, t, startOpen = false, dayText = Fmt.parseDay(t.date)?.let { Fmt.dayShort(it, locale) }, person = person(t), blue = main == t.id, onFront = { front = it }) { area, done ->
                    vm.toggleArea(t, area.id, done)
                }
            }
        }
        if (upcoming.isNotEmpty()) {
            item(key = "h-upcoming") { SectionTitle(stringResource(R.string.tasks_upcoming), Modifier.padding(top = 16.dp, bottom = 2.dp)) }
            items(upcoming.size, key = { "u-" + upcoming[it].id }) { i ->
                val t = upcoming[i]
                TaskCard(vm, isLead, t, startOpen = false, dayText = Fmt.parseDay(t.date)?.let { Fmt.dayShort(it, locale) }, person = person(t), blue = main == t.id, onFront = { front = it }) { area, done ->
                    vm.toggleArea(t, area.id, done)
                }
            }
        }
    }
}

@Composable
private fun TaskCard(
    vm: MainViewModel,
    isLead: Boolean,
    task: Task,
    startOpen: Boolean,
    dayText: String?,
    person: String?,
    /** Trägt diese Karte die eine blaue Taste der Seite? */
    blue: Boolean,
    onFront: (String?) -> Unit,
    onToggle: (TaskArea, Boolean) -> Unit,
) {
    val c = Schifta.colors
    var open by rememberSaveable(task.id) { mutableStateOf(startOpen) }
    val total = task.areas.size
    val done = task.doneCount
    Column(Modifier.fillMaxWidth().cardGround(CardShape)) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clickable(role = Role.Button, onClick = { open = !open; onFront(if (open) task.id else null) })
                .padding(start = 20.dp, end = 16.dp, top = 18.dp, bottom = 14.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            // Der Kreis ist der Fortschritt der Aufgabe, wie auf dem iPhone.
            TaskRing(if (task.isComplete) 1f else if (total == 0) 0f else done / total.toFloat(), 28.dp)
            Spacer(Modifier.width(14.dp))
            Column(Modifier.weight(1f)) {
                Text(task.title, style = MaterialTheme.typography.titleMedium, color = c.ink, maxLines = 4, overflow = TextOverflow.Ellipsis)
                val meta = listOfNotNull(
                    dayText,
                    task.dueTime?.takeIf { it.isNotBlank() }?.let { stringResource(R.string.due_at, it) },
                    task.siteName?.takeIf { it.isNotBlank() && it != task.title },
                    person,
                )
                if (meta.isNotEmpty()) {
                    Text(meta.joinToString(", "), style = MaterialTheme.typography.bodyMedium, color = c.soft)
                }
                Text(
                    when {
                        task.accepted -> stringResource(R.string.task_accepted)
                        task.waiting -> stringResource(R.string.task_waiting)
                        task.returned -> stringResource(R.string.task_again)
                        else -> stringResource(R.string.tasks_progress, done, total)
                    },
                    style = MaterialTheme.typography.bodyMedium,
                    color = if (task.accepted || task.waiting || task.returned) c.accent else c.soft,
                )
            }
            task.room?.takeIf { !task.isComplete }?.let { Spacer(Modifier.width(8.dp)); PrioTag(it.index, name = it.name) }
            Spacer(Modifier.width(8.dp))
            Icon(
                if (open) Icons.Filled.KeyboardArrowUp else Icons.Filled.KeyboardArrowDown,
                contentDescription = stringResource(if (open) R.string.collapse else R.string.expand),
                tint = c.faint,
                modifier = Modifier.size(26.dp),
            )
        }
        AnimatedVisibility(visible = open) {
            Column(Modifier.padding(top = 8.dp, bottom = 10.dp)) {
                task.note?.takeIf { it.isNotBlank() }?.let {
                    Text(it, style = MaterialTheme.typography.bodyMedium, color = c.soft, modifier = Modifier.padding(horizontal = 20.dp, vertical = 6.dp))
                }
                task.areas.forEach { area -> AreaRow(area, enabled = isLead || !task.accepted) { onToggle(area, !area.done) } }
                Handover(vm, isLead, task, blue) { onFront(task.id) }
            }
        }
        if (!open) Spacer(Modifier.height(4.dp))
    }
}

@Composable
private fun AreaRow(area: TaskArea, enabled: Boolean, onToggle: () -> Unit) {
    val c = Schifta.colors
    val state = stringResource(if (area.done) R.string.done else R.string.open_state)
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(enabled = enabled, role = Role.Checkbox, onClick = onToggle)
            .semantics { stateDescription = state }
            .defaultMinSize(minHeight = 50.dp)
            .padding(horizontal = 20.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        TaskRing(if (area.done) 1f else 0f, 26.dp)
        Spacer(Modifier.width(14.dp))
        Column(Modifier.weight(1f)) {
            Text(
                area.label,
                style = MaterialTheme.typography.titleSmall,
                color = if (area.done) c.soft else c.ink,
            )
            area.note?.takeIf { it.isNotBlank() }?.let {
                Text(it, style = MaterialTheme.typography.bodyMedium, color = c.soft)
            }
        }
        area.room?.takeIf { !area.done }?.let { Spacer(Modifier.width(10.dp)); PrioTag(it.index, 22.dp, it.name) }
    }
}

/**
 * Abgabe und Abnahme wie auf dem iPhone: die Person gibt nach einer Rückfrage ab, die Leitung nimmt mit Sternen ab
 * oder gibt mit Grund zurück.
 */
@Composable
private fun Handover(vm: MainViewModel, isLead: Boolean, task: Task, blue: Boolean, onFront: () -> Unit) {
    val c = Schifta.colors
    var ask by rememberSaveable(task.id) { mutableStateOf("") }
    var stars by rememberSaveable(task.id) { mutableStateOf(0) }
    var text by rememberSaveable(task.id) { mutableStateOf("") }
    val review = task.review
    val context = LocalContext.current
    var shot by rememberSaveable(task.id) { mutableStateOf<String?>(null) }
    val camera = rememberLauncherForActivityResult(ActivityResultContracts.TakePicture()) { ok -> if (ok) shot?.let { vm.finishWithPhoto(task, Uri.parse(it)) } }

    // Die Person erfährt, dass ihre Abgabe gesehen wurde.
    LaunchedEffect(task.id, task.finishedAt) {
        if (isLead && task.waiting && task.seenAt == null) vm.taskAction(task, "seen")
    }

    Column(
        Modifier.fillMaxWidth().padding(start = 20.dp, end = 20.dp, top = 12.dp, bottom = 10.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        if (review != null && (task.accepted || task.returned)) {
            Text(
                listOfNotNull(review.by?.substringBefore(' '), Fmt.time(review.at)).joinToString(", "),
                style = MaterialTheme.typography.bodyMedium,
                color = c.soft,
            )
            if (task.accepted) review.stars?.let { StarRow(it, 22.dp, null) }
            review.points?.takeIf { task.accepted && it > 0 }?.let {
                Text(stringResource(R.string.task_points, it), style = MaterialTheme.typography.titleSmall, color = c.accent)
            }
            review.text?.takeIf { it.isNotBlank() }?.let {
                Text(
                    it,
                    style = MaterialTheme.typography.bodyLarge,
                    color = c.ink,
                    modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(c.fill).padding(14.dp),
                )
            }
        }
        when {
            task.accepted -> Unit
            task.waiting -> {
                Step(stringResource(R.string.task_sent_at, Fmt.time(task.finishedAt.orEmpty())))
                Step(
                    if (task.seenAt != null) {
                        stringResource(R.string.task_seen_by, task.seenBy.orEmpty().substringBefore(' '), Fmt.time(task.seenAt))
                    } else {
                        stringResource(R.string.task_arrived)
                    },
                )
                if (isLead) {
                    Text(stringResource(R.string.task_how), style = MaterialTheme.typography.titleMedium, color = c.ink, modifier = Modifier.padding(top = 8.dp))
                    StarRow(stars, 34.dp) { stars = it; onFront() }
                    if (stars > 0) {
                        SchiftaField(text, { text = it.take(400) }, stringResource(R.string.task_feedback), singleLine = false)
                        MainKey(stringResource(R.string.task_accept), blue) { vm.reviewTask(task, stars, text.trim()) }
                    }
                    QuietButton(stringResource(R.string.task_not_good), { ask = "back" }, Modifier.fillMaxWidth())
                } else {
                    QuietButton(stringResource(R.string.task_take_back), { ask = "withdraw" }, Modifier.fillMaxWidth())
                }
            }
            // Foto-Pflicht: der Knopf öffnet gleich die Kamera, mit dem Foto ist abgegeben (Stefan, 26.12.2026, 22:48).
            !isLead && task.photoMissing -> {
                Text(stringResource(R.string.task_need_photo), style = MaterialTheme.typography.bodyMedium, color = c.soft)
                MainKey(stringResource(R.string.task_shoot), blue) {
                    runCatching {
                        val uri = Intents.uriFor(context, vm.cameraFile())
                        shot = uri.toString()
                        Intents.askCamera(context) { camera.launch(uri) }
                    }.onFailure { vm.say(UiText.Res(R.string.error_generic)) }
                }
            }
            task.areas.isNotEmpty() -> MainKey(stringResource(if (task.isComplete) R.string.task_give else R.string.task_all_give), blue) { ask = "finish" }
        }
    }

    if (ask == "finish" || ask == "withdraw") {
        val give = ask == "finish"
        AlertDialog(
            onDismissRequest = { ask = "" },
            containerColor = c.card,
            title = { Text(stringResource(if (give) R.string.task_give_ask else R.string.task_take_ask), color = c.ink) },
            text = {
                Text(
                    stringResource(if (!give) R.string.task_take_text else if (isLead) R.string.task_give_lead else R.string.task_give_text),
                    color = c.soft,
                )
            },
            confirmButton = {
                TextKey(stringResource(if (give) R.string.task_give else R.string.task_take_back), {
                    vm.taskAction(task, if (give) "finish" else "withdraw")
                    ask = ""
                }, color = c.accent)
            },
            dismissButton = { TextKey(stringResource(R.string.cancel), { ask = "" }) },
        )
    }
    if (ask == "back") {
        SchiftaSheet(onDismiss = { ask = "" }, title = stringResource(R.string.task_missing)) {
            SchiftaField(text, { text = it.take(400) }, stringResource(R.string.task_missing_hint), singleLine = false)
            if (text.isNotBlank()) {
                Spacer(Modifier.height(16.dp))
                PrimaryButton(stringResource(R.string.task_back), {
                    vm.reviewTask(task, null, text.trim())
                    text = ""
                    ask = ""
                })
            }
        }
    }
}

/** Die Haupttaste einer Karte: blau nur auf der einen, die gerade dran ist, sonst grau. */
@Composable
private fun MainKey(text: String, blue: Boolean, onClick: () -> Unit) {
    if (blue) PrimaryButton(text, onClick) else QuietButton(text, onClick, Modifier.fillMaxWidth())
}

@Composable
private fun Step(text: String) {
    val c = Schifta.colors
    Row(verticalAlignment = Alignment.CenterVertically) {
        Box(Modifier.size(10.dp).clip(CircleShape).background(c.accent))
        Spacer(Modifier.width(12.dp))
        Text(text, style = MaterialTheme.typography.bodyMedium, color = c.ink)
    }
}

@Composable
private fun StarRow(value: Int, size: Dp, onPick: ((Int) -> Unit)?) {
    val c = Schifta.colors
    val label = stringResource(R.string.task_stars, value)
    Row(if (onPick == null) Modifier.semantics { contentDescription = label } else Modifier) {
        for (n in 1..5) {
            val name = stringResource(R.string.task_stars, n)
            val star = @Composable {
                Icon(Icons.Filled.Star, contentDescription = if (onPick == null) null else name, tint = if (n <= value) Color(0xFFE0AC4A) else c.faint.copy(alpha = 0.35f), modifier = Modifier.size(size))
            }
            if (onPick == null) {
                star()
            } else {
                Box(Modifier.size(48.dp).clip(CircleShape).clickable(role = Role.Button) { onPick(n) }, contentAlignment = Alignment.Center) { star() }
            }
        }
    }
}
