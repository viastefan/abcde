package de.schifta.app.ui.home

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.core.os.ConfigurationCompat
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import de.schifta.app.R
import de.schifta.app.core.Fmt
import de.schifta.app.core.ProfileResponse
import de.schifta.app.core.ScheduleEntry
import de.schifta.app.core.ServerClock
import de.schifta.app.core.Shift
import de.schifta.app.ui.MainViewModel
import de.schifta.app.ui.components.Avatar
import de.schifta.app.ui.components.PauseGlyph
import de.schifta.app.ui.components.NavRow
import de.schifta.app.ui.components.Pill
import de.schifta.app.ui.components.PrimaryButton
import de.schifta.app.ui.components.QuietButton
import de.schifta.app.ui.components.RowGroup
import de.schifta.app.ui.components.SchiftaField
import de.schifta.app.ui.components.SchiftaSheet
import de.schifta.app.ui.components.ScreenPadding
import de.schifta.app.ui.components.SectionTitle
import de.schifta.app.ui.components.SoftCard
import de.schifta.app.ui.components.StatusDot
import de.schifta.app.ui.components.VSpace
import de.schifta.app.ui.theme.Schifta
import de.schifta.app.ui.web.Area
import de.schifta.app.ui.web.AreaRow
import kotlinx.coroutines.delay
import java.util.Locale

@Composable
fun appLocale(): Locale =
    ConfigurationCompat.getLocales(LocalConfiguration.current).get(0) ?: Locale.GERMANY

/** Kopf einer Start-Ansicht: Begrüßung, Datum, rundes Profil-Zeichen (öffnet „Mehr"). */
@Composable
fun HomeHeader(name: String, onSettings: () -> Unit) {
    val c = Schifta.colors
    val locale = appLocale()
    val first = name.trim().substringBefore(' ').ifBlank { name }
    val settingsLabel = stringResource(R.string.settings_title)
    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
        Column(Modifier.weight(1f)) {
            Text(
                stringResource(R.string.hello_name, first),
                style = MaterialTheme.typography.headlineLarge,
                color = c.ink,
                modifier = Modifier.semantics { heading() },
            )
            Text(Fmt.dayLong(Fmt.today(), locale), style = MaterialTheme.typography.bodyLarge, color = c.soft)
        }
        Spacer(Modifier.width(12.dp))
        Box(
            Modifier
                .clip(CircleShape)
                .clickable(role = Role.Button, onClickLabel = settingsLabel, onClick = onSettings)
                // Für TalkBack: die Taste heißt „Mehr", nicht nach den Anfangsbuchstaben.
                .clearAndSetSemantics {
                    contentDescription = settingsLabel
                    role = Role.Button
                    onClick(settingsLabel) {
                        onSettings()
                        true
                    }
                },
        ) {
            Avatar(name)
        }
    }
}

/** „Heute" für Mitarbeitende: Schicht-Karte, heutige Schichten, heutiger Plan. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TodayScreen(vm: MainViewModel, profile: ProfileResponse, onSettings: () -> Unit, onHub: () -> Unit, onArea: (Area) -> Unit) {
    val loading by vm.shifts.loading.collectAsStateWithLifecycle()
    var pulled by remember { mutableStateOf(false) }
    if (!loading) pulled = false

    LifecycleResumeEffect(Unit) {
        vm.refreshHome(isLead = false)
        onPauseOrDispose { }
    }

    PullToRefreshBox(
        isRefreshing = pulled && loading,
        onRefresh = {
            pulled = true
            vm.refreshHome(isLead = false)
        },
        modifier = Modifier.fillMaxSize().windowInsetsPadding(WindowInsets.statusBars),
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = ScreenPadding)
                .padding(top = 16.dp, bottom = 32.dp),
        ) {
            HomeHeader(profile.me?.name.orEmpty(), onSettings)
            VSpace(20.dp)
            ShiftSection(vm)
            VSpace(28.dp)
            RowGroup {
                listOf(Area.OBJECTS, Area.EARNINGS, Area.ABSENCES, Area.MATERIALS).forEach { area -> AreaRow(area) { onArea(area) } }
                NavRow(stringResource(R.string.hub_title), onHub)
            }
        }
    }
}

/**
 * Die Schicht: runde Start-Taste, laufende Uhr, Pause/Weiter, Beenden —
 * darunter die Schichten und der Plan von heute. Wird auch von der Leitung
 * genutzt („Meine Schicht").
 */
@Composable
fun ShiftSection(vm: MainViewModel) {
    val c = Schifta.colors
    val shifts by vm.shifts.data.collectAsStateWithLifecycle()
    val company by vm.company.data.collectAsStateWithLifecycle()
    val schedule by vm.schedule.data.collectAsStateWithLifecycle()
    val busy by vm.shiftBusy.collectAsStateWithLifecycle()
    val error by vm.shifts.error.collectAsStateWithLifecycle()
    val gate = rememberLocationGate(vm)

    LaunchedEffect(Unit) {
        vm.shifts.refresh()
        vm.company.refresh()
        vm.schedule.refresh()
    }

    val active = shifts?.firstOrNull { it.isActive }
    val today = Fmt.today()
    val doneToday = shifts.orEmpty().filter { !it.isActive && Fmt.localDate(it.startAt) == today }
    val planToday = schedule.orEmpty().filter { it.date == Fmt.dayKey(today) }.sortedBy { it.startTime }
    // Jede beendete Schicht hakt genau einen Einsatz ab, den es da schon gab (wie Clock.tsx und TodayContainer.swift).
    val doneIds = buildSet {
        doneToday.sortedBy { it.startAt }.forEach { s ->
            planToday.firstOrNull { e ->
                e.id !in this && e.place.equals(s.label.orEmpty().trim(), ignoreCase = true) && (e.createdAt == null || e.createdAt <= (s.endAt ?: ""))
            }?.let { add(it.id) }
        }
    }
    val openToday = planToday.filter { it.id !in doneIds }
    val siteNames = company?.company?.sites.orEmpty().map { it.name }.filter { it.isNotBlank() }.distinct()

    var label by rememberSaveable { mutableStateOf(vm.settings.lastLabel) }
    val chosen = label?.takeIf { it in siteNames }
    var stopSheet by rememberSaveable { mutableStateOf(false) }

    when {
        shifts == null && error != null -> SoftCard {
            Text(error?.asText().orEmpty(), style = MaterialTheme.typography.bodyLarge, color = c.ink)
            VSpace(16.dp)
            QuietButton(stringResource(R.string.retry), { vm.shifts.refresh() })
        }
        shifts == null -> SoftCard {
            Box(Modifier.fillMaxWidth().padding(vertical = 56.dp), contentAlignment = Alignment.Center) {
                CircularProgressIndicator(color = c.faint, strokeWidth = 3.dp, modifier = Modifier.size(28.dp))
            }
        }
        active == null -> IdleCard(
            siteNames = siteNames,
            chosen = chosen,
            onChoose = { label = if (label == it) null else it },
            busy = busy,
            onStart = { gate.run { withLocation -> vm.startShift(chosen, withLocation) } },
        )
        else -> ActiveCard(
            shift = active,
            busy = busy,
            onPause = { vm.pauseShift(active.id) },
            onResume = { vm.resumeShift(active.id) },
            onStop = { stopSheet = true },
        )
    }

    if (doneToday.isNotEmpty()) {
        VSpace(28.dp)
        SectionTitle(stringResource(R.string.today_shifts))
        VSpace(12.dp)
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            doneToday.forEach { ShiftCard(it) }
        }
    }

    if (openToday.isNotEmpty()) {
        VSpace(28.dp)
        SectionTitle(stringResource(R.string.today_plan))
        VSpace(12.dp)
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            openToday.forEach { e ->
                PlanCard(e, onStart = if (active == null && !busy) ({ gate.run { withLocation -> vm.startShift(e.place, withLocation) } }) else null)
            }
        }
    }

    if (stopSheet && active != null) {
        StopSheet(
            shift = active,
            onDismiss = { stopSheet = false },
            onConfirm = { condition, note ->
                stopSheet = false
                gate.run { withLocation -> vm.stopShift(active.id, withLocation, condition, note) }
            },
        )
    }
}

@Composable
private fun de.schifta.app.ui.UiText.asText(): String = when (this) {
    is de.schifta.app.ui.UiText.Plain -> text
    is de.schifta.app.ui.UiText.Res -> stringResource(id)
}

@Composable
private fun IdleCard(
    siteNames: List<String>,
    chosen: String?,
    onChoose: (String) -> Unit,
    busy: Boolean,
    onStart: () -> Unit,
) {
    val c = Schifta.colors
    val startLabel = stringResource(R.string.start_shift)
    SoftCard(padding = androidx.compose.foundation.layout.PaddingValues(vertical = 24.dp)) {
        if (siteNames.isNotEmpty()) {
            Text(
                stringResource(R.string.where_today),
                style = MaterialTheme.typography.titleLarge,
                color = c.ink,
                modifier = Modifier.padding(horizontal = 20.dp),
            )
            VSpace(12.dp)
            Row(
                modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(horizontal = 20.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                siteNames.forEach { name -> Pill(name, selected = name == chosen, onClick = { onChoose(name) }) }
            }
            VSpace(28.dp)
        }
        Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
            // Start-Taste: Blau wie in der iPhone-App.
            Box(
                modifier = Modifier
                    .size(136.dp)
                    .clip(CircleShape)
                    .background(c.startBg)
                    .clickable(enabled = !busy, role = Role.Button, onClickLabel = startLabel, onClick = onStart),
                contentAlignment = Alignment.Center,
            ) {
                if (busy) {
                    CircularProgressIndicator(color = c.startFg, strokeWidth = 3.dp, modifier = Modifier.size(36.dp))
                } else {
                    Icon(Icons.Filled.PlayArrow, contentDescription = startLabel, tint = c.startFg, modifier = Modifier.size(68.dp))
                }
            }
            VSpace(16.dp)
            Text(startLabel, style = MaterialTheme.typography.titleLarge, color = c.ink, textAlign = TextAlign.Center)
            Text(
                if (chosen != null) chosen else stringResource(R.string.start_hint),
                style = MaterialTheme.typography.bodyMedium,
                color = c.soft,
                textAlign = TextAlign.Center,
                modifier = Modifier.padding(horizontal = 20.dp).padding(top = 2.dp),
            )
        }
    }
}

@Composable
private fun ActiveCard(shift: Shift, busy: Boolean, onPause: () -> Unit, onResume: () -> Unit, onStop: () -> Unit) {
    val c = Schifta.colors
    var now by remember { mutableLongStateOf(ServerClock.now()) }
    LaunchedEffect(shift.id, shift.status) {
        while (true) {
            now = ServerClock.now()
            delay(1000)
        }
    }
    val paused = shift.isPaused
    SoftCard {
        Row(verticalAlignment = Alignment.CenterVertically) {
            StatusDot(if (paused) c.pause else c.live, size = 12.dp)
            Spacer(Modifier.width(10.dp))
            Text(
                if (paused) {
                    stringResource(R.string.paused_since, Fmt.time(shift.openBreakStart))
                } else {
                    stringResource(R.string.running_since, Fmt.time(shift.startAt))
                },
                style = MaterialTheme.typography.titleMedium,
                color = c.ink,
            )
        }
        VSpace(8.dp)
        Text(
            Fmt.clock(shift.netMs(now)),
            style = MaterialTheme.typography.displayLarge.copy(fontFeatureSettings = "tnum"),
            color = c.ink,
            maxLines = 1,
        )
        val detail = listOfNotNull(
            shift.label?.takeIf { it.isNotBlank() },
            shift.breakMs(now).takeIf { it >= 60_000 }?.let { stringResource(R.string.break_total, Fmt.duration(it)) },
        )
        if (detail.isNotEmpty()) {
            Text(detail.joinToString(", "), style = MaterialTheme.typography.bodyLarge, color = c.soft)
        }
        VSpace(20.dp)
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
            QuietButton(
                text = stringResource(if (paused) R.string.resume else R.string.pause),
                onClick = if (paused) onResume else onPause,
                modifier = Modifier.weight(1f),
                enabled = !busy,
                leading = {
                    if (paused) {
                        Icon(Icons.Filled.PlayArrow, contentDescription = null, modifier = Modifier.size(22.dp))
                    } else {
                        PauseGlyph(if (busy) c.faint else c.ink)
                    }
                },
            )
            PrimaryButton(stringResource(R.string.end_shift), onStop, Modifier.weight(1f), enabled = !busy)
        }
    }
}

@Composable
private fun StopSheet(shift: Shift, onDismiss: () -> Unit, onConfirm: (String?, String?) -> Unit) {
    val c = Schifta.colors
    var condition by rememberSaveable { mutableStateOf<String?>(null) }
    var note by rememberSaveable { mutableStateOf("") }
    SchiftaSheet(onDismiss = onDismiss, title = stringResource(R.string.end_shift_title)) {
        Text(
            stringResource(R.string.worked_so_far, Fmt.duration(shift.netMs())),
            style = MaterialTheme.typography.bodyLarge,
            color = c.soft,
        )
        VSpace(20.dp)
        Text(stringResource(R.string.condition_question), style = MaterialTheme.typography.titleMedium, color = c.ink)
        VSpace(10.dp)
        // Werte wie im Web (`CONDITIONS`): leicht · normal · stark. Die Angabe ist freiwillig.
        Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf(
                "leicht" to R.string.condition_light,
                "normal" to R.string.condition_normal,
                "stark" to R.string.condition_heavy,
            ).forEach { (value, text) ->
                Pill(stringResource(text), selected = condition == value, onClick = { condition = if (condition == value) null else value })
            }
        }
        VSpace(16.dp)
        SchiftaField(note, { note = it.take(300) }, stringResource(R.string.note_optional), singleLine = false)
        VSpace(24.dp)
        PrimaryButton(stringResource(R.string.end_now), { onConfirm(condition, note.trim().ifBlank { null }) })
    }
}

@Composable
fun ShiftCard(shift: Shift, showDay: String? = null) {
    val c = Schifta.colors
    SoftCard(padding = androidx.compose.foundation.layout.PaddingValues(horizontal = 20.dp, vertical = 16.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                if (showDay != null) {
                    Text(showDay, style = MaterialTheme.typography.bodyMedium, color = c.soft)
                }
                Text(
                    stringResource(R.string.time_range, Fmt.time(shift.startAt), Fmt.time(shift.endAt)),
                    style = MaterialTheme.typography.titleMedium,
                    color = c.ink,
                )
                shift.label?.takeIf { it.isNotBlank() }?.let {
                    Text(it, style = MaterialTheme.typography.bodyMedium, color = c.soft, maxLines = 2, overflow = TextOverflow.Ellipsis)
                }
            }
            Spacer(Modifier.width(12.dp))
            Text(Fmt.duration(shift.netMs()), style = MaterialTheme.typography.titleMedium, color = c.ink)
        }
    }
}

/** [onStart]: startet genau diesen Einsatz, ohne erst ein Objekt zu wählen. */
@Composable
fun PlanCard(entry: ScheduleEntry, onStart: (() -> Unit)? = null) {
    val c = Schifta.colors
    SoftCard(padding = androidx.compose.foundation.layout.PaddingValues(horizontal = 20.dp, vertical = 16.dp)) {
        Text(
            if (entry.endTime.isNullOrBlank()) {
                stringResource(R.string.time_from, entry.startTime)
            } else {
                stringResource(R.string.time_range, entry.startTime, entry.endTime)
            },
            style = MaterialTheme.typography.titleMedium,
            color = c.ink,
        )
        Text(entry.title, style = MaterialTheme.typography.bodyLarge, color = c.ink)
        val extra = listOfNotNull(entry.label?.takeIf { it.isNotBlank() && it != entry.title }, entry.note?.takeIf { it.isNotBlank() })
        if (extra.isNotEmpty()) {
            Text(extra.joinToString("\n"), style = MaterialTheme.typography.bodyMedium, color = c.soft)
        }
        if (onStart != null) {
            VSpace(12.dp)
            QuietButton(
                text = stringResource(R.string.start_shift),
                onClick = onStart,
                leading = { Icon(Icons.Filled.PlayArrow, contentDescription = null, modifier = Modifier.size(22.dp)) },
            )
        }
    }
}
