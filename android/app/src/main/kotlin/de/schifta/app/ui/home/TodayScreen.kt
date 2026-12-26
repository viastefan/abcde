package de.schifta.app.ui.home

import androidx.compose.foundation.layout.height
import androidx.compose.ui.platform.LocalContext
import androidx.compose.animation.animateContentSize
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.filled.Notifications
import de.schifta.app.ui.theme.painterResource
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
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.TextButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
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
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.os.ConfigurationCompat
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import de.schifta.app.R
import de.schifta.app.core.Fmt
import de.schifta.app.core.ProfileResponse
import de.schifta.app.core.ServerClock
import de.schifta.app.core.Shift
import de.schifta.app.ui.MainViewModel
import de.schifta.app.ui.components.Avatar
import de.schifta.app.ui.components.CardShape
import de.schifta.app.ui.components.CountBadge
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
import de.schifta.app.ui.aven.AvenBar
import de.schifta.app.ui.theme.Schifta
import de.schifta.app.ui.theme.Spark
import de.schifta.app.ui.components.Tile
import androidx.compose.ui.platform.LocalDensity
import de.schifta.app.ui.theme.cardGround
import de.schifta.app.ui.web.Area
import kotlinx.coroutines.delay
import java.util.Locale
import androidx.compose.runtime.produceState
import androidx.lifecycle.repeatOnLifecycle

@Composable
fun appLocale(): Locale =
    ConfigurationCompat.getLocales(LocalConfiguration.current).get(0) ?: Locale.GERMANY

/** Kopf wie auf dem iPhone: Profilbild links (öffnet „Mehr"), Firma, Glocke rechts, darunter der Satz des Tages. */
@Composable
fun HomeHeader(vm: MainViewModel, profile: ProfileResponse, onSettings: () -> Unit, onInbox: () -> Unit, onAven: (() -> Unit)? = null, plus: (@Composable () -> Unit)? = null) {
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
            Spacer(Modifier.weight(1f))
            Box {
                RoundKey(Icons.Filled.Notifications, stringResource(R.string.tab_inbox), onInbox, plate = false)
                val news = inbox?.unread ?: 0
                if (news > 0) CountBadge(news, Modifier.align(Alignment.TopEnd))
            }
            plus?.invoke()
        }
        VSpace(18.dp)
        // Ein Satz, vorn kräftig, hinten grau: „Guten Abend Petra, volles Haus, guter Tag."
        val today = Fmt.dayKey(Fmt.today())
        val open = tasks.orEmpty().count { it.date <= today && it.completedAt == null && !it.isComplete }
        val line = greeting
        val strong = line?.substringBefore(',')?.plus(if (line.contains(',')) "," else "") ?: (stringResource(R.string.hello_name, first) + ".")
        val soft = if (line != null) line.substringAfter(',', "").trim() else if (profile.me?.isClient == true || tasks == null) "" else if (open > 0) stringResource(R.string.open_count, open) else stringResource(R.string.all_done)
        Text(
            buildAnnotatedString {
                append("👋 $strong")
                if (soft.isNotEmpty()) withStyle(SpanStyle(color = c.soft)) { append("\n$soft") }
            },
            style = MaterialTheme.typography.headlineLarge.copy(fontSize = 28.sp, lineHeight = 34.sp),
            color = c.ink,
            modifier = Modifier.semantics { heading() },
        )
        if (onAven != null) AvenBar(onAven, Modifier.padding(top = 18.dp))
    }
}

/** Die Farbe eines Bereichs auf den Kacheln, wie im Schnellzugriff des iPhones. */
private fun spark(area: Area): Spark = when (area) {
    Area.WALK, Area.PLANNING, Area.ABSENCES -> Spark.BLUE
    Area.MATERIALS, Area.INSPECTIONS, Area.DEVICES -> Spark.TEAL
    Area.INCIDENTS, Area.SPECIAL -> Spark.ORANGE
    Area.COMPLAINTS, Area.PROGRESS -> Spark.PINK
    Area.FORMS, Area.CONTRACTS, Area.LEARN -> Spark.VIOLET
    Area.OBJECTS, Area.KEYS, Area.EARNINGS, Area.INVOICES -> Spark.AMBER
    else -> Spark.SLATE
}

/** Schnellzugriff wie auf dem iPhone (26.12.2026, 11:15): drei weiße Kacheln nebeneinander, oben ein farbiger Strich, darunter der Name. */
@Composable
fun QuickAccess(areas: List<Area>, onArea: (Area) -> Unit) {
    SectionTitle(stringResource(R.string.quick_access))
    VSpace(12.dp)
    // Bei großer Schrift nur zwei, damit kein Name abgeschnitten wird.
    val across = if (LocalDensity.current.fontScale > 1.15f || LocalConfiguration.current.screenWidthDp < 350) 2 else 3
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        areas.chunked(across).forEach { row ->
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                row.forEach { area -> Tile(area.icon, stringResource(area.title), spark(area), { onArea(area) }, Modifier.weight(1f)) }
                repeat(across - row.size) { Spacer(Modifier.weight(1f)) }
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
    // Zahl und Pfeil in der Überschrift statt „Alle Aufgaben" darunter (Stefan, 26.12.2026, 20:16).
    val all = stringResource(R.string.all_tasks)
    Row(
        Modifier.clip(CircleShape).clickable(role = Role.Button, onClickLabel = all, onClick = onTasks).padding(end = 10.dp, top = 4.dp, bottom = 4.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        SectionTitle(stringResource(R.string.tab_tasks))
        Text(open.size.toString(), style = MaterialTheme.typography.bodyLarge, color = c.faint)
        Text("›", style = MaterialTheme.typography.bodyLarge, color = c.faint)
    }
    VSpace(8.dp)
    // Je Objekt eine Karte, wie auf dem iPhone (26.12.2026, 13:15): Bild und Name führen sie an, darunter die Aufgaben groß und ganz
    // ausgeschrieben, der Fortschritt als Stücke, eines je Bereich.
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        open.take(3).groupBy { it.siteName?.trim().orEmpty() }.forEach { (site, list) ->
            Column(Modifier.fillMaxWidth().cardGround(CardShape).clickable(role = Role.Button, onClick = onTasks).padding(16.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
                if (site.isNotEmpty()) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        SiteThumb(site, size = 40.dp)
                        Spacer(Modifier.width(12.dp))
                        Text(site, style = MaterialTheme.typography.titleMedium, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    }
                }
                list.forEach { t ->
                    Column {
                        Text(t.title, style = MaterialTheme.typography.titleMedium, color = c.ink, maxLines = 2, overflow = TextOverflow.Ellipsis)
                        if (isLead) names[t.forEmail.lowercase()]?.let { Text(it, style = MaterialTheme.typography.bodyMedium, color = c.soft, maxLines = 1) }
                        if (t.areas.size > 1) {
                            Row(Modifier.padding(top = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                                Row(Modifier.width(120.dp), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                                    val n = t.areas.size.coerceAtMost(8)
                                    val filled = if (t.areas.size <= 8) t.doneCount else t.doneCount * 8 / t.areas.size
                                    repeat(n) { i -> Box(Modifier.weight(1f).height(5.dp).clip(CircleShape).background(if (i < filled) c.accent else c.ink.copy(alpha = 0.10f))) }
                                }
                                Spacer(Modifier.width(10.dp))
                                Text(stringResource(R.string.of_count, t.doneCount, t.areas.size), style = MaterialTheme.typography.bodyMedium, color = c.soft, maxLines = 1)
                            }
                        }
                    }
                }
            }
        }
    }
}

/** „Heute" für Mitarbeitende, Reihenfolge wie auf dem iPhone: Schicht, Aufgaben, Schnellzugriff. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TodayScreen(vm: MainViewModel, profile: ProfileResponse, onSettings: () -> Unit, onInbox: () -> Unit, onTasks: () -> Unit, onArea: (Area) -> Unit, onAven: () -> Unit, onPlan: () -> Unit, plus: @Composable () -> Unit) {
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
            HomeHeader(vm, profile, onSettings, onInbox, plus = plus)
            VSpace(18.dp)
            var dayDone by rememberSaveable { mutableStateOf(false) }
            ShiftSection(vm, onSpecial = { onArea(Area.SPECIAL) }, onRooms = { onArea(Area.OBJECTS) }, onTasks = onTasks, onPlan = onPlan, onDayDone = { dayDone = it })
            AvenBar(onAven, Modifier.padding(top = 10.dp))
            VSpace(28.dp)
            // Ist alles erledigt, steht die Zahl der offenen Aufgaben schon in der Tageskarte.
            if (!dayDone) {
                TasksPeek(vm, isLead = false, onTasks)
                VSpace(28.dp)
            }
            QuickAccess(listOf(Area.ABSENCES, Area.MATERIALS, Area.FORMS, Area.INCIDENTS, Area.COMPLAINTS, Area.DOCUMENTS, Area.OBJECTS, Area.EARNINGS, Area.KEYS, Area.PROGRESS), onArea)
        }
    }
}

/**
 * Die Schicht: erst das Objekt, dann die Start-Taste, laufende Uhr, Pause/Weiter, Beenden —
 * darunter die Schichten und der Plan von heute. Wird auch von der Leitung
 * genutzt („Meine Schicht").
 */
@Composable
fun ShiftSection(vm: MainViewModel, onAddSite: (() -> Unit)? = null, onSpecial: (() -> Unit)? = null, onRooms: (() -> Unit)? = null, onTasks: () -> Unit = {}, onPlan: (() -> Unit)? = null, onDayDone: (Boolean) -> Unit = {}) {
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
        // Solange noch kein Objekt da ist und keine Schicht läuft, weiter nachladen — bis etwa
        // drei Minuten: frisch angelegte Daten sind nicht sofort überall lesbar, die Objektliste
        // kann also eine Weile leer zurückkommen und füllt sich dann von selbst.
        var waitedMs = 0L
        while (waitedMs < 180_000L) {
            delay(5_000)
            waitedMs += 5_000
            val sitesEmpty = vm.company.data.value?.company?.sites.isNullOrEmpty()
            val shiftRunning = vm.shifts.data.value?.any { it.isActive } == true
            if (sitesEmpty && !shiftRunning) vm.company.refresh() else return@LaunchedEffect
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

    // Was als Nächstes dran ist: selbst gewählt, sonst der Plan von heute, sonst das letzte Objekt.
    var picked by rememberSaveable { mutableStateOf<String?>(null) }
    val clock = Fmt.time(java.time.Instant.ofEpochMilli(ServerClock.now()).toString())
    // Eine andere Schicht angetippt: sie rückt in die große Karte nach oben, der Rest darunter (wie auf dem iPhone, 26.12.2026, 10:14).
    var opened by rememberSaveable { mutableStateOf<String?>(null) }
    val next = (openToday.firstOrNull { it.id == opened } ?: openToday.firstOrNull { it.endTime.isNullOrBlank() || it.endTime < it.startTime || it.endTime > clock } ?: openToday.firstOrNull()).takeIf { picked == null || picked !in siteNames }
    val chosen = picked?.takeIf { it in siteNames } ?: next?.place ?: vm.settings.lastLabel?.takeIf { it in siteNames } ?: siteNames.singleOrNull()
    var pick by rememberSaveable { mutableStateOf(false) }
    // Alles für heute ist erledigt und nichts läuft mehr: dann steht die Zusammenfassung des Tages da.
    val allDone = active == null && planToday.isNotEmpty() && openToday.isEmpty() && picked == null
    val ready = shifts != null && company != null
    LaunchedEffect(allDone, ready) { if (ready) onDayDone(allDone) }
    val tasks by vm.tasks.data.collectAsStateWithLifecycle()
    val openTasks = tasks.orEmpty().count { it.date <= Fmt.dayKey(today) && it.completedAt == null && !it.isComplete }
    // Minuten bis zum Beginn des nächsten Einsatzes, nur heute und nur von 5 Minuten danach bis 12 Stunden davor.
    val startsIn = next?.takeIf { it.place.equals(chosen, ignoreCase = true) }?.let { minutesBetween(clock, it.startTime) ?: minutesBetween(it.startTime, clock)?.let { late -> -late } ?: 0 }?.takeIf { it in -5..720 }
    // Räume des gezeigten Objekts nach Priorität, für „Zuerst dran" in der Karte.
    val roomsOf by produceState<de.schifta.app.core.RoomsTodaySite?>(null, chosen) { value = chosen?.let { vm.roomsToday(it) } }
    // Entfernung zum gewählten Objekt: ein Blick je Öffnen der App, nur mit erteilter Erlaubnis (es wird nie gefragt),
    // gerechnet auf dem Gerät. Nichts davon geht an den Server.
    val chosenSite = company?.company?.sites.orEmpty().firstOrNull { it.name.equals(chosen, ignoreCase = true) }
    val lifecycle = androidx.lifecycle.compose.LocalLifecycleOwner.current.lifecycle
    val distanceM by produceState<Double?>(null, chosenSite?.name, chosenSite?.lat, chosenSite?.lng) {
        value = null
        val lat = chosenSite?.lat
        val lng = chosenSite?.lng
        if (lat == null || lng == null || (lat == 0.0 && lng == 0.0)) return@produceState
        lifecycle.repeatOnLifecycle(androidx.lifecycle.Lifecycle.State.RESUMED) {
            val p = if (vm.location.hasPermission()) vm.location.current(4000) else null
            value = p?.takeIf { (it.accuracy ?: 0.0) <= 150 }?.let {
                val out = FloatArray(1)
                android.location.Location.distanceBetween(it.lat, it.lng, lat, lng, out)
                out[0].toDouble()
            }
        }
    }
    // Schicht starten fragt immer kurz nach (Stefan, 18.12.2026): Pop-up mittig, wie auf iPhone und Desktop.
    var askStart by rememberSaveable { mutableStateOf<String?>(null) }
    var locationBlocked by remember { mutableStateOf(false) }
    val start: (String) -> Unit = { site -> askStart = site }
    // „Schicht starten" vom Sperrbildschirm: nur ein Objekt, das es wirklich gibt, der Name kommt von außen.
    val wanted by vm.startWanted.collectAsStateWithLifecycle()
    LaunchedEffect(wanted, ready) {
        val name = wanted ?: return@LaunchedEffect
        if (!ready) return@LaunchedEffect
        vm.startAsked()
        if (active == null) siteNames.firstOrNull { it.equals(name, ignoreCase = true) }?.let {
            picked = it
            start(it)
        }
    }
    var stopSheet by rememberSaveable { mutableStateOf(false) }
    LaunchedEffect(active?.id) {
        if (active != null) {
            picked = null
            opened = null
        }
    }

    if (shifts == null && error != null) {
        SoftCard {
            Text(error?.asText().orEmpty(), style = MaterialTheme.typography.bodyLarge, color = c.ink)
            VSpace(16.dp)
            QuietButton(stringResource(R.string.retry), { vm.shifts.refresh() })
        }
    } else if (shifts == null || (active == null && company == null)) {
        SoftCard { LoadingBox() }
    } else {
        SoftCard(Modifier.animateContentSize(), padding = PaddingValues(if (allDone) 0.dp else 9.dp)) {
            when {
                allDone -> DayDoneCard(doneToday, openTasks, onTasks, onPlace = if (siteNames.isNotEmpty()) ({ pick = true }) else null)
                active != null -> ActiveCard(
                    shift = active,
                    busy = busy,
                    onPause = { vm.pauseShift(active.id) },
                    onResume = { vm.resumeShift(active.id) },
                    onStop = { stopSheet = true },
                    onSpecial = { onSpecial?.invoke() },
                    onPlan = onPlan,
                )
                siteNames.isEmpty() -> NoSiteCard(onAddSite)
                chosen != null -> NextShiftCard(
                    name = chosen,
                    entry = next,
                    site = company?.company?.sites.orEmpty().firstOrNull { it.name.equals(chosen, ignoreCase = true) },
                    busy = busy,
                    rooms = roomsOf?.takeIf { it.site.equals(chosen, ignoreCase = true) },
                    onRooms = onRooms,
                    startsIn = startsIn,
                    distanceM = distanceM,
                    // Gerade dran: Beginn erreicht, Ende noch nicht.
                    now = next != null && next.place.equals(chosen, ignoreCase = true) && next.startTime <= clock && (next.endTime.isNullOrBlank() || next.endTime < next.startTime || next.endTime > clock),
                    onPlace = if (siteNames.size > 1) ({ pick = true }) else null,
                    onPlan = onPlan,
                    onClose = if (opened != null && next?.id == opened) ({ opened = null }) else null,
                    onStart = { start(chosen) },
                )
                else -> PrimaryButton(stringResource(R.string.choose_site), { pick = true })
            }
            val rest = openToday.filter { it.id != next?.id || active != null }.filterNot { active != null && it.place.equals(active.label.orEmpty().trim(), ignoreCase = true) }
            rest.forEach { e ->
                VSpace(10.dp)
                PlanCard(
                    e,
                    onStart = if (active == null && !busy) ({ start(e.place) }) else null,
                    onOpen = if (active == null) ({
                        picked = null
                        opened = e.id
                    }) else null,
                    plate = c.fill,
                )
            }
        }
    }

    if (doneToday.isNotEmpty() && !allDone) {
        VSpace(28.dp)
        SectionTitle(stringResource(R.string.today_shifts))
        VSpace(12.dp)
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            doneToday.forEach { ShiftCard(it) }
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
                                picked = name
                                pick = false
                            }
                            .heightIn(min = 64.dp)
                            .padding(horizontal = 18.dp, vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        SiteThumb(name, size = 48.dp)
                        Spacer(Modifier.width(14.dp))
                        Text(name, style = MaterialTheme.typography.titleMedium, color = c.ink, modifier = Modifier.weight(1f))
                        if (name == chosen) StatusDot(c.accent, size = 12.dp)
                    }
                }
            }
        }
    }

    // Standort-Pflicht der Firma nicht erfüllt: Hinweis mit Weg in die Einstellungen der App.
    if (locationBlocked) {
        val context = LocalContext.current
        AlertDialog(
            onDismissRequest = { locationBlocked = false },
            title = { Text(stringResource(R.string.location_required_title)) },
            text = { Text(stringResource(R.string.location_required_text)) },
            confirmButton = {
                TextButton(onClick = {
                    locationBlocked = false
                    de.schifta.app.ui.Intents.openAppSettings(context)
                }) { Text(stringResource(R.string.location_required_open)) }
            },
            dismissButton = { TextButton(onClick = { locationBlocked = false }) { Text(stringResource(R.string.cancel)) } },
        )
    }

    askStart?.let { site ->
        AlertDialog(
            onDismissRequest = { askStart = null },
            title = { Text(stringResource(R.string.start_confirm_title)) },
            text = { Text(stringResource(R.string.start_confirm_message, site)) },
            confirmButton = {
                TextButton(onClick = {
                    askStart = null
                    gate.runForStart(
                        required = company?.company?.mustLocate == true,
                        blocked = { locationBlocked = true },
                    ) { withLocation -> vm.startShift(site, withLocation) }
                }) { Text(stringResource(R.string.start_confirm_go)) }
            },
            dismissButton = { TextButton(onClick = { askStart = null }) { Text(stringResource(R.string.cancel)) } },
        )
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

/** Noch kein Objekt: dann gibt es nichts zu starten. */
@Composable
private fun NoSiteCard(onAddSite: (() -> Unit)?) {
    val c = Schifta.colors
    Column(Modifier.padding(horizontal = 12.dp, vertical = 8.dp)) {
        Text(stringResource(R.string.no_site_yet), style = MaterialTheme.typography.titleLarge, color = c.ink)
        Text(stringResource(R.string.no_site_text), style = MaterialTheme.typography.bodyMedium, color = c.soft, modifier = Modifier.padding(top = 4.dp, bottom = 8.dp))
        if (onAddSite != null) {
            VSpace(8.dp)
            PrimaryButton(stringResource(R.string.add_site), onAddSite)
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
