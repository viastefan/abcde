package de.schifta.app.ui.tasks

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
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
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material.icons.filled.KeyboardArrowUp
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import de.schifta.app.R
import de.schifta.app.core.Fmt
import de.schifta.app.core.Task
import de.schifta.app.core.TaskArea
import de.schifta.app.ui.MainViewModel
import de.schifta.app.ui.components.CardShape
import de.schifta.app.ui.components.EmptyState
import de.schifta.app.ui.components.ResourceList
import de.schifta.app.ui.components.SectionTitle
import de.schifta.app.ui.home.SiteThumb
import de.schifta.app.ui.home.appLocale
import de.schifta.app.ui.theme.Schifta

/** Aufgaben: heute, offen von früher, kommende. Bereiche lassen sich direkt abhaken. */
@Composable
fun TasksScreen(vm: MainViewModel, isLead: Boolean, page: Boolean = false) {
    val company by vm.company.data.collectAsStateWithLifecycle()
    val names = company?.members.orEmpty().associate { it.email.lowercase() to it.name }
    val locale = appLocale()
    val todayKey = Fmt.dayKey(Fmt.today())
    val horizon = Fmt.dayKey(Fmt.today().plusDays(14))

    ResourceList(vm.tasks, title = if (page) null else stringResource(R.string.tab_tasks), statusBarInset = !page) { all ->
        val today = all.filter { it.date == todayKey }.sortedBy { it.dueTime ?: "99" }
        val earlier = all.filter { it.date < todayKey && !it.isComplete && it.completedAt == null }.sortedBy { it.date }
        val upcoming = all.filter { it.date > todayKey && it.date <= horizon }.sortedWith(compareBy({ it.date }, { it.dueTime ?: "99" }))

        if (today.isEmpty() && earlier.isEmpty() && upcoming.isEmpty()) {
            item(key = "empty") {
                EmptyState(stringResource(R.string.tasks_empty_title), text = stringResource(R.string.tasks_empty_text), icon = R.drawable.i3d_aufgaben)
            }
        }
        if (today.isNotEmpty()) {
            item(key = "h-today") { SectionTitle(stringResource(R.string.today), Modifier.padding(top = 8.dp, bottom = 2.dp)) }
            items(today.size, key = { "t-" + today[it].id }) { i ->
                TaskCard(today[i], startOpen = true, dayText = null, person = if (isLead) names[today[i].forEmail.lowercase()] else null) { area, done ->
                    vm.toggleArea(today[i], area.id, done)
                }
            }
        }
        if (earlier.isNotEmpty()) {
            item(key = "h-earlier") { SectionTitle(stringResource(R.string.tasks_earlier), Modifier.padding(top = 16.dp, bottom = 2.dp)) }
            items(earlier.size, key = { "e-" + earlier[it].id }) { i ->
                val t = earlier[i]
                TaskCard(t, startOpen = false, dayText = Fmt.parseDay(t.date)?.let { Fmt.dayShort(it, locale) }, person = if (isLead) names[t.forEmail.lowercase()] else null) { area, done ->
                    vm.toggleArea(t, area.id, done)
                }
            }
        }
        if (upcoming.isNotEmpty()) {
            item(key = "h-upcoming") { SectionTitle(stringResource(R.string.tasks_upcoming), Modifier.padding(top = 16.dp, bottom = 2.dp)) }
            items(upcoming.size, key = { "u-" + upcoming[it].id }) { i ->
                val t = upcoming[i]
                TaskCard(t, startOpen = false, dayText = Fmt.parseDay(t.date)?.let { Fmt.dayShort(it, locale) }, person = if (isLead) names[t.forEmail.lowercase()] else null) { area, done ->
                    vm.toggleArea(t, area.id, done)
                }
            }
        }
    }
}

@Composable
private fun TaskCard(
    task: Task,
    startOpen: Boolean,
    dayText: String?,
    person: String?,
    onToggle: (TaskArea, Boolean) -> Unit,
) {
    val c = Schifta.colors
    var open by rememberSaveable(task.id) { mutableStateOf(startOpen) }
    val total = task.areas.size
    val done = task.doneCount
    Column(Modifier.fillMaxWidth().clip(CardShape).background(c.card)) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clickable(role = Role.Button, onClick = { open = !open })
                .padding(start = 20.dp, end = 16.dp, top = 18.dp, bottom = 14.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            task.siteName?.takeIf { it.isNotBlank() }?.let {
                SiteThumb(it, size = 42.dp)
                Spacer(Modifier.width(12.dp))
            }
            Column(Modifier.weight(1f)) {
                Text(task.title, style = MaterialTheme.typography.titleMedium, color = c.ink, maxLines = 2, overflow = TextOverflow.Ellipsis)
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
                    stringResource(R.string.tasks_progress, done, total),
                    style = MaterialTheme.typography.bodyMedium,
                    color = if (total > 0 && done == total) c.live else c.soft,
                )
            }
            Spacer(Modifier.width(8.dp))
            Icon(
                if (open) Icons.Filled.KeyboardArrowUp else Icons.Filled.KeyboardArrowDown,
                contentDescription = stringResource(if (open) R.string.collapse else R.string.expand),
                tint = c.faint,
                modifier = Modifier.size(26.dp),
            )
        }
        // Fortschritt als schmale Fläche.
        if (total > 0) {
            Box(Modifier.padding(horizontal = 20.dp).fillMaxWidth().height(6.dp).clip(CircleShape).background(c.fill)) {
                Box(Modifier.fillMaxWidth(done / total.toFloat()).height(6.dp).clip(CircleShape).background(c.live))
            }
        }
        AnimatedVisibility(visible = open) {
            Column(Modifier.padding(top = 8.dp, bottom = 10.dp)) {
                task.note?.takeIf { it.isNotBlank() }?.let {
                    Text(it, style = MaterialTheme.typography.bodyMedium, color = c.soft, modifier = Modifier.padding(horizontal = 20.dp, vertical = 6.dp))
                }
                task.areas.forEach { area -> AreaRow(area) { onToggle(area, !area.done) } }
            }
        }
        if (!open) Spacer(Modifier.height(16.dp))
    }
}

@Composable
private fun AreaRow(area: TaskArea, onToggle: () -> Unit) {
    val c = Schifta.colors
    val state = stringResource(if (area.done) R.string.done else R.string.open_state)
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(role = Role.Checkbox, onClick = onToggle)
            .semantics { stateDescription = state }
            .defaultMinSize(minHeight = 50.dp)
            .padding(horizontal = 20.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(
            modifier = Modifier.size(26.dp).clip(RoundedCornerShape(9.dp)).background(if (area.done) c.buttonBg else c.fill),
            contentAlignment = Alignment.Center,
        ) {
            if (area.done) Icon(Icons.Filled.Check, contentDescription = null, tint = Color.White, modifier = Modifier.size(18.dp))
        }
        Spacer(Modifier.width(14.dp))
        Column(Modifier.weight(1f)) {
            Text(
                area.label,
                style = MaterialTheme.typography.titleSmall,
                color = if (area.done) c.soft else c.ink,
                textDecoration = if (area.done) TextDecoration.LineThrough else null,
            )
            area.note?.takeIf { it.isNotBlank() }?.let {
                Text(it, style = MaterialTheme.typography.bodyMedium, color = c.soft)
            }
        }
    }
}
