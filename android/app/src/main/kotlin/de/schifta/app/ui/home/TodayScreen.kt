package de.schifta.app.ui.home

import androidx.compose.foundation.Image
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.withStyle
import de.schifta.app.ui.components.LoadingBox
import de.schifta.app.ui.components.RoundKey
import de.schifta.app.ui.components.TextKey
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
import kotlinx.coroutines.delay
import java.util.Locale

@Composable
fun appLocale(): Locale =
    ConfigurationCompat.getLocales(LocalConfiguration.current).get(0) ?: Locale.GERMANY

/** Kopf wie auf dem iPhone: Profilbild links (öffnet „Mehr"), Firma, Glocke rechts, darunter der Satz des Tages. */
@Composable
fun HomeHeader(vm: MainViewModel, profile: ProfileResponse, onSettings: () -> Unit, onInbox: () -> Unit) {
    val c = Schifta.colors
    val locale = appLocale()
    val name = profile.me?.name.orEmpty()
    val first = name.trim().substringBefore(' ').ifBlank { name }
    val settingsLabel = stringResource(R.string.settings_title)
    val inbox by vm.inbox.data.collectAsStateWithLifecycle()
    val tasks by vm.tasks.data.collectAsStateWithLifecycle()
    val greeting by vm.greeting.collectAsStateWithLifecycle()
    LaunchedEffect(locale.language) { vm.loadGreeting(locale.language == "de") }

    Column(Modifier.fillMaxWidth()) {
        Row(verticalAlignment = Alignment.CenterVertically) {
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
            ) { Avatar(name, photo = profile.me?.avatarUrl) }
            Spacer(Modifier.width(12.dp))
            Text(
                profile.company?.name.orEmpty().ifBlank { Fmt.dayLong(Fmt.today(), locale) },
                style = MaterialTheme.typography.titleMedium,
                color = c.ink,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.weight(1f),
            )
            Box {
                RoundKey(Icons.Filled.Notifications, stringResource(R.string.tab_inbox), onInbox)
                if ((inbox?.unread ?: 0) > 0) StatusDot(c.accent, Modifier.align(Alignment.TopEnd).padding(2.dp), size = 11.dp)
            }
        }
        VSpace(22.dp)
        // Ein Satz, vorn kräftig, hinten grau: „Guten Abend Petra, volles Haus, guter Tag."
        val today = Fmt.dayKey(Fmt.today())
        val open = tasks.orEmpty().count { it.date <= today && it.completedAt == null && !it.isComplete }
        val line = greeting
        val strong = line?.substringBefore(',')?.plus(if (line.contains(',')) "," else "") ?: (stringResource(R.string.hello_name, first) + ".")
        val soft = if (line != null) line.substringAfter(',', "").trim() else if (profile.me?.isClient == true || tasks == null) "" else if (open > 0) stringResource(R.string.open_count, open) else stringResource(R.string.all_done)
        Text(
            buildAnnotatedString {
                append(strong)
                if (soft.isNotEmpty()) withStyle(SpanStyle(color = c.soft)) { append(" $soft") }
            },
            style = MaterialTheme.typography.headlineLarge,
            color = c.ink,
            modifier = Modifier.semantics { heading() },
        )
    }
}

/** Zeichen mit Namen darunter, vier in einer Reihe, wie der Schnellzugriff auf iPhone und Web. */
@Composable
fun QuickAccess(areas: List<Area>, onArea: (Area) -> Unit) {
    val c = Schifta.colors
    SectionTitle(stringResource(R.string.quick_access))
    VSpace(14.dp)
    val columns = if (LocalDensity.current.fontScale > 1.3f) 3 else 4
    Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
        areas.chunked(columns).forEach { row ->
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                row.forEach { area ->
                    Column(
                        Modifier.weight(1f).clip(RoundedCornerShape(22.dp)).clickable(role = Role.Button) { onArea(area) }.padding(vertical = 10.dp, horizontal = 2.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                    ) {
                        Image(painterResource(area.icon), contentDescription = null, modifier = Modifier.size(50.dp))
                        Text(
                            stringResource(area.title),
                            style = MaterialTheme.typography.labelMedium,
                            color = c.ink,
                            textAlign = TextAlign.Center,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.padding(top = 8.dp),
                        )
                    }
                }
                repeat(columns - row.size) { Spacer(Modifier.weight(1f)) }
            }
        }
    }
}

/** Die nächsten drei Aufgaben. Ein Tipp öffnet die Liste. */
@Composable
fun TasksPeek(vm: MainViewModel, isLead: Boolean, onTasks: () -> Unit) {
    val c = Schifta.colors
    val tasks by vm.tasks.data.collectAsStateWithLifecycle()
    val company by vm.company.data.collectAsStateWithLifecycle()
    val names = company?.members.orEmpty().associate { it.email.lowercase() to it.name.substringBefore(' ') }
    val today = Fmt.dayKey(Fmt.today())
    val open = tasks.orEmpty().filter { it.date <= today && it.completedAt == null && !it.isComplete }.sortedWith(compareBy({ it.date }, { it.dueTime ?: "99" }))
    if (open.isEmpty()) return
    SectionTitle(stringResource(R.string.tab_tasks))
    VSpace(6.dp)
    open.take(3).forEach { t ->
        Row(
            Modifier.fillMaxWidth().clip(RoundedCornerShape(20.dp)).clickable(role = Role.Button, onClick = onTasks).padding(vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Box(Modifier.size(26.dp).border(2.5.dp, c.faint, CircleShape))
            Spacer(Modifier.width(14.dp))
            Column(Modifier.weight(1f)) {
                Text(t.title, style = MaterialTheme.typography.titleMedium, color = c.ink, maxLines = 2, overflow = TextOverflow.Ellipsis)
                val meta = listOfNotNull(t.siteName?.takeIf { it.isNotBlank() }, if (isLead) names[t.forEmail.lowercase()] else null)
                if (meta.isNotEmpty()) Text(meta.joinToString(", "), style = MaterialTheme.typography.bodyMedium, color = c.soft)
            }
            if (t.areas.isNotEmpty()) {
                Text(
                    "${t.doneCount}/${t.areas.size}",
                    style = MaterialTheme.typography.labelMedium,
                    color = c.soft,
                    modifier = Modifier.padding(start = 10.dp).clip(CircleShape).background(c.card).padding(horizontal = 12.dp, vertical = 6.dp),
                )
            }
        }
    }
    if (open.size > 3) TextKey(stringResource(R.string.all_tasks), onTasks, color = c.soft)
}

/** „Heute" für Mitarbeitende, Reihenfolge wie auf dem iPhone: Schicht, Aufgaben, Schnellzugriff. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TodayScreen(vm: MainViewModel, profile: ProfileResponse, onSettings: () -> Unit, onInbox: () -> Unit, onTasks: () -> Unit, onArea: (Area) -> Unit) {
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
                .padding(top = 12.dp, bottom = 32.dp),
        ) {
            HomeHeader(vm, profile, onSettings, onInbox)
            VSpace(22.dp)
            ShiftSection(vm)
            VSpace(34.dp)
            TasksPeek(vm, isLead = false, onTasks)
            VSpace(34.dp)
            QuickAccess(listOf(Area.OBJECTS, Area.EARNINGS, Area.ABSENCES, Area.MATERIALS, Area.DOCUMENTS, Area.FORMS, Area.KEYS, Area.PROGRESS), onArea)
        }
    }
}

/**
 * Die Schicht: erst das Objekt, dann die Start-Taste, laufende Uhr, Pause/Weiter, Beenden —
 * darunter die Schichten und der Plan von heute. Wird auch von der Leitung
 * genutzt („Meine Schicht").
 */
@Composable
fun ShiftSection(vm: MainViewModel, onAddSite: (() -> Unit)? = null) {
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
        // Gerade erst angemeldet oder beigetreten: die Firma kann ein paar Sekunden nachkommen.
        repeat(6) {
            delay(5_000)
            if (vm.company.data.value?.company?.sites.isNullOrEmpty()) vm.company.refresh() else return@LaunchedEffect
        }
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
    // Ein einziges Objekt braucht keine Wahl. Ohne Objekt startet nichts, das prüft auch der Server.
    val chosen = label?.takeIf { it in siteNames } ?: siteNames.singleOrNull()
    var pick by rememberSaveable { mutableStateOf(false) }
    val start: (String) -> Unit = { site -> gate.run { withLocation -> vm.startShift(site, withLocation) } }
    var stopSheet by rememberSaveable { mutableStateOf(false) }

    when {
        shifts == null && error != null -> SoftCard {
            Text(error?.asText().orEmpty(), style = MaterialTheme.typography.bodyLarge, color = c.ink)
            VSpace(16.dp)
            QuietButton(stringResource(R.string.retry), { vm.shifts.refresh() })
        }
        shifts == null -> SoftCard {
            LoadingBox()
        }
        active == null -> IdleCard(
            known = company != null,
            hasSites = siteNames.isNotEmpty(),
            chosen = chosen,
            onChoose = { pick = true },
            onAddSite = onAddSite,
            busy = busy,
            onStart = { if (chosen != null) start(chosen) else pick = true },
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

    if (pick) {
        SchiftaSheet(onDismiss = { pick = false }, title = stringResource(R.string.where_today)) {
            RowGroup {
                siteNames.forEach { name ->
                    Row(
                        Modifier
                            .fillMaxWidth()
                            .clickable(role = Role.RadioButton) {
                                label = name
                                pick = false
                            }
                            .heightIn(min = 64.dp)
                            .padding(horizontal = 18.dp, vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Image(painterResource(R.drawable.i3d_objekte), contentDescription = null, modifier = Modifier.size(34.dp))
                        Spacer(Modifier.width(14.dp))
                        Text(name, style = MaterialTheme.typography.titleMedium, color = c.ink, modifier = Modifier.weight(1f))
                        if (name == chosen) StatusDot(c.accent, size = 12.dp)
                    }
                }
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

/** Karte „Heute": wo, dann starten. */
@Composable
private fun IdleCard(
    known: Boolean,
    hasSites: Boolean,
    chosen: String?,
    onChoose: () -> Unit,
    onAddSite: (() -> Unit)?,
    busy: Boolean,
    onStart: () -> Unit,
) {
    val c = Schifta.colors
    SoftCard(padding = PaddingValues(12.dp)) {
        Column(Modifier.padding(start = 12.dp, end = 12.dp, top = 10.dp, bottom = 14.dp)) {
            Text(stringResource(R.string.tab_today), style = MaterialTheme.typography.headlineMedium, color = c.ink)
            Text(Fmt.dayLong(Fmt.today(), appLocale()), style = MaterialTheme.typography.bodyMedium, color = c.soft)
        }
        Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(22.dp)).background(if (c.isDark) c.fill else c.paper).padding(18.dp)) {
            if (known && !hasSites) {
                Text(stringResource(R.string.no_site_yet), style = MaterialTheme.typography.titleLarge, color = c.ink)
                Text(stringResource(R.string.no_site_text), style = MaterialTheme.typography.bodyMedium, color = c.soft, modifier = Modifier.padding(top = 4.dp))
                if (onAddSite != null) {
                    VSpace(16.dp)
                    PrimaryButton(stringResource(R.string.add_site), onAddSite)
                }
            } else {
                Row(
                    Modifier.fillMaxWidth().clip(RoundedCornerShape(18.dp)).clickable(role = Role.Button, onClick = onChoose).padding(vertical = 4.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Image(painterResource(R.drawable.i3d_objekte), contentDescription = null, modifier = Modifier.size(44.dp))
                    Spacer(Modifier.width(14.dp))
                    Column(Modifier.weight(1f)) {
                        Text(chosen ?: stringResource(R.string.where_today), style = MaterialTheme.typography.titleLarge, color = c.ink, maxLines = 2, overflow = TextOverflow.Ellipsis)
                        Text(stringResource(if (chosen == null) R.string.choose_site else R.string.start_hint), style = MaterialTheme.typography.bodyMedium, color = c.soft)
                    }
                    Icon(Icons.AutoMirrored.Filled.KeyboardArrowRight, contentDescription = null, tint = c.faint, modifier = Modifier.size(22.dp))
                }
                VSpace(16.dp)
                PrimaryButton(stringResource(R.string.start_shift), onStart, loading = busy, enabled = known)
            }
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
    SoftCard(padding = PaddingValues(horizontal = 20.dp, vertical = 16.dp)) {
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
    SoftCard(padding = PaddingValues(horizontal = 20.dp, vertical = 16.dp)) {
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
