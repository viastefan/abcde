package de.schifta.app.ui.plan

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import de.schifta.app.R
import de.schifta.app.core.Fmt
import de.schifta.app.ui.MainViewModel
import de.schifta.app.ui.components.LocalNello
import de.schifta.app.ui.components.NelloWay
import de.schifta.app.ui.components.EmptyState
import de.schifta.app.ui.components.ResourceList
import de.schifta.app.ui.components.SectionTitle
import de.schifta.app.ui.home.PlanCard
import de.schifta.app.ui.home.appLocale
import de.schifta.app.ui.theme.Schifta
import de.schifta.app.ui.theme.cardGround
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.rememberScrollState
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.zIndex
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import de.schifta.app.core.CrewFace
import de.schifta.app.core.ScheduleEntry
import de.schifta.app.core.TeamPlanMember
import de.schifta.app.ui.components.Avatar
import de.schifta.app.ui.theme.painterResource
import java.time.DayOfWeek
import java.time.LocalDate
import java.time.YearMonth
import java.time.format.TextStyle
import java.time.temporal.ChronoUnit
import java.util.Locale

/** Zeitraum für Monat und Woche: ab einer Woche vor dem Ersten, 50 Tage (die Schnittstelle erlaubt 62). */
internal fun planMonth(day: LocalDate): Pair<String, String> = day.withDayOfMonth(1).minusDays(7).let { Fmt.dayKey(it) to Fmt.dayKey(it.plusDays(50)) }

private enum class Look(val label: Int) { LIST(R.string.plan_list), WEEK(R.string.plan_week), MONTH(R.string.plan_month) }

/**
 * Plan: meine Einsätze (GET /api/schedule). Ein einziger Kopf wie auf dem iPhone (Stefan, 26.12.2026, 12:10): der Monat ist
 * zugleich das Menü für Liste, Woche und Monat, statt zweier Umschalter darunter. Unter Woche und Monat steht der gewählte Tag.
 * Die Leitung sieht das ganze Team (26.12.2026, 17:00, wie auf dem iPhone): Gesichter je Tag, nach einer Person gefiltert die Uhrzeiten.
 */
@Composable
fun PlanScreen(vm: MainViewModel, isLead: Boolean = false, onPlanning: (() -> Unit)? = null, plus: (@Composable () -> Unit)? = null) {
    val locale = appLocale()
    val today = Fmt.today()
    val todayKey = Fmt.dayKey(today)
    val todayWord = stringResource(R.string.today)
    val tomorrowWord = stringResource(R.string.tomorrow)
    var look by rememberSaveable { mutableStateOf(if (isLead) Look.MONTH else Look.LIST) }
    var picked by rememberSaveable { mutableStateOf(todayKey) }
    val day = Fmt.parseDay(picked) ?: today
    val heading: (LocalDate) -> String = { d ->
        when (d) {
            today -> todayWord + ", " + Fmt.dayShort(d, locale)
            today.plusDays(1) -> tomorrowWord + ", " + Fmt.dayShort(d, locale)
            else -> Fmt.dayLong(d, locale)
        }
    }

    var who by rememberSaveable { mutableStateOf<String?>(null) }
    val overview by vm.overview.data.collectAsStateWithLifecycle()
    val own by vm.schedule.data.collectAsStateWithLifecycle()
    val (from, to) = if (look == Look.LIST) Fmt.dayKey(today) to Fmt.dayKey(today.plusDays(60)) else planMonth(day)
    // Schon geladen (beim Start von „Heute"): das Team steht sofort da, statt erst nur der eigene Plan.
    var team by remember { mutableStateOf(if (isLead) vm.keptTeamPlan(from, to).orEmpty() else emptyList()) }
    // Zählt hoch, wenn im Einsatz-Blatt etwas entschieden wurde: dann lädt der Plan des Teams neu.
    var changed by remember { mutableIntStateOf(0) }
    if (isLead) LaunchedEffect(from, own, changed) {
        vm.keptTeamPlan(from, to)?.let { team = it }
        vm.teamPlan(from, to)?.let { team = it }
    }
    // Sicht der Kraft: wer am selben Einsatz mit dabei ist (Stefan, 31.12.2026, 12:06).
    var crews by remember { mutableStateOf(emptyMap<String, List<CrewFace>>()) }
    if (!isLead) LaunchedEffect(own) { vm.crews().let { if (it.isNotEmpty()) crews = it } }
    val photos = overview?.members.orEmpty().associate { it.email.lowercase() to it.avatarUrl }
    // Ein Tipp auf einen Einsatz öffnet ihn, wie am iPhone.
    var opened by remember { mutableStateOf<Pair<ScheduleEntry, TeamPlanMember?>?>(null) }
    opened?.let { (entry, m) ->
        val other = m?.takeIf { !it.email.equals(vm.myEmail(), ignoreCase = true) }
        EntrySheet(
            vm, entry, email = other?.email, who = other?.let { it.name.ifBlank { it.email } }, photo = other?.let { photos[it.email.lowercase()] },
            onPlanning = onPlanning, onChanged = { changed++; vm.schedule.refresh() },
        ) { opened = null }
    }
    val shownTeam = if (who == null) team else team.filter { it.email.equals(who, ignoreCase = true) }

    val myself = stringResource(R.string.you_word)
    val nameOf: (TeamPlanMember) -> String = { if (it.email.equals(vm.myEmail(), ignoreCase = true)) myself else it.name.ifBlank { it.email } }
    ResourceList(vm.schedule, title = null) { mine ->
        // Einsatz und Person; bei der Mitarbeit nur der eigene Plan, ohne Namen.
        val rows: List<Pair<ScheduleEntry, TeamPlanMember?>> = if (team.isEmpty()) mine.map { it to null } else shownTeam.flatMap { m -> m.entries.map { it to m } }
        val all = rows.map { it.first }
        val single = team.isEmpty() || who != null
        val marks = HashMap<String, DayMark>()
        shownTeam.forEach { m -> m.shifts.forEach { s -> if (s.status == "done" && s.date != null) marks[s.date] = DayMark(done = true) } }
        rows.groupBy { it.first.date }.forEach { (key, list) ->
            marks[key] = if (single) list.minBy { it.first.startTime }.first.let { e -> DayMark(time = shortTime(e.startTime, e.endTime), faces = list.flatMap { crews[it.first.id].orEmpty() }.distinctBy { it.email }.map { Seen(it.name.ifBlank { it.email }, it.email, it.avatarUrl) }) } else DayMark(faces = list.mapNotNull { it.second }.distinctBy { it.email }.map { Seen(nameOf(it), it.email, photos[it.email.lowercase()]) })
        }
        item(key = "head") {
            Head(Fmt.month(if (look == Look.LIST) today else day, locale), look, onLook = { look = it }, onToday = if (look != Look.LIST && day != today) ({ picked = todayKey }) else null, plus = plus)
        }
        if (team.size > 1) item(key = "who") { People(team, photos, who, vm.myEmail()) { who = it } }
        if (look == Look.LIST) {
            val upcoming = all.filter { it.date >= todayKey }.sortedWith(compareBy({ it.date }, { it.startTime }))
            if (upcoming.isEmpty()) {
                item(key = "empty") {
                    val nello = LocalNello.current
                    val ask = stringResource(R.string.say_plan)
                    EmptyState(stringResource(R.string.plan_empty_title), text = stringResource(R.string.plan_empty_text), ways = listOfNotNull(nello?.let { open -> NelloWay(ask) { open(ask) } }))
                }
            }
            upcoming.groupBy { it.date }.forEach { (key, entries) ->
                item(key = "h-$key") { SectionTitle(Fmt.parseDay(key)?.let(heading) ?: key, Modifier.padding(top = 12.dp, bottom = 2.dp)) }
                items(entries.size, key = { "p-" + key + entries[it].id + "-" + it }) { i ->
                    val whose = rows.firstOrNull { it.first === entries[i] }?.second
                    val m = if (who == null) whose else null
                    PlanCard(entries[i], onOpen = { opened = entries[i] to whose }, who = m?.let { nameOf(it) }, photo = m?.let { photos[it.email.lowercase()] }, email = m?.email, crew = crews[entries[i].id].orEmpty())
                }
            }
        } else {
            item(key = "grid-$look") {
                Box(Modifier.fillMaxWidth().cardGround(RoundedCornerShape(26.dp)).padding(vertical = 12.dp)) {
                    if (look == Look.WEEK) Weeks(day, today, marks, locale) { picked = Fmt.dayKey(it) } else Months(day, today, marks, locale) { picked = Fmt.dayKey(it) }
                }
            }
            if (who != null && look == Look.MONTH) item(key = "next") {
                NextLine(all, day, today, locale) { picked = it }
            }
            val here = rows.filter { it.first.date == picked }.sortedBy { it.first.startTime }
            item(key = "day") { SectionTitle(heading(day), Modifier.padding(top = 14.dp, bottom = 2.dp)) }
            if (here.isEmpty()) {
                item(key = "free") {
                    Text(
                        stringResource(R.string.plan_empty_title), style = MaterialTheme.typography.bodyLarge, color = Schifta.colors.faint,
                        modifier = Modifier.fillMaxWidth().cardGround(RoundedCornerShape(22.dp)).padding(horizontal = 18.dp, vertical = 18.dp),
                    )
                }
            }
            items(here.size, key = { "d-" + here[it].first.id + "-" + it }) { i ->
                val m = if (who == null) here[i].second else null
                PlanCard(here[i].first, onOpen = { opened = here[i] }, who = m?.let { nameOf(it) }, photo = m?.let { photos[it.email.lowercase()] }, email = m?.email, crew = crews[here[i].first.id].orEmpty())
            }
        }
    }
}

@Composable
private fun Head(text: String, look: Look, onLook: (Look) -> Unit, onToday: (() -> Unit)?, plus: (@Composable () -> Unit)?) {
    val c = Schifta.colors
    var open by remember { mutableStateOf(false) }
    val view = stringResource(R.string.plan_view)
    Row(Modifier.fillMaxWidth().heightIn(min = 60.dp).padding(top = 8.dp), verticalAlignment = Alignment.CenterVertically) {
        Box(Modifier.weight(1f)) {
            Row(
                Modifier.clip(CircleShape).clickable(role = Role.DropdownList) { open = true }.semantics { contentDescription = "$text, $view" }.heightIn(min = 48.dp).padding(end = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(text, style = MaterialTheme.typography.headlineLarge, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f, fill = false).semantics { heading() })
                Spacer(Modifier.width(8.dp))
                Box(Modifier.size(26.dp).clip(CircleShape).background(c.fill), contentAlignment = Alignment.Center) {
                    Icon(Icons.Filled.KeyboardArrowDown, contentDescription = null, tint = c.soft, modifier = Modifier.size(20.dp))
                }
            }
            DropdownMenu(
                expanded = open, onDismissRequest = { open = false }, shape = RoundedCornerShape(24.dp),
                containerColor = if (c.isDark) Color(0xFF121417) else c.card, tonalElevation = 0.dp, shadowElevation = 14.dp,
            ) {
                Look.entries.forEach { l ->
                    DropdownMenuItem(
                        text = { Text(stringResource(l.label), style = MaterialTheme.typography.titleMedium, color = c.ink) },
                        trailingIcon = if (l == look) ({ Icon(Icons.Filled.Check, contentDescription = stringResource(R.string.selected), tint = c.accent) }) else null,
                        onClick = {
                            open = false
                            onLook(l)
                        },
                        modifier = Modifier.width(190.dp),
                        contentPadding = PaddingValues(horizontal = 18.dp),
                    )
                }
            }
        }
        if (onToday != null) {
            Box(Modifier.clip(CircleShape).background(c.fill).clickable(role = Role.Button, onClick = onToday).heightIn(min = 44.dp).padding(horizontal = 14.dp), contentAlignment = Alignment.Center) {
                Text(stringResource(R.string.today), style = MaterialTheme.typography.titleSmall, color = c.ink, maxLines = 1)
            }
        }
        plus?.invoke()
    }
}

private const val MIDDLE_WEEK = 260
private const val MIDDLE_MONTH = 60
private fun monday(d: LocalDate): LocalDate = d.minusDays((d.dayOfWeek.value - 1).toLong())

/** Sieben Tage nebeneinander, zum Wischen. Der gewählte Wochentag bleibt beim Blättern derselbe. */
@Composable
private fun Weeks(day: LocalDate, today: LocalDate, marks: Map<String, DayMark>, locale: Locale, onDay: (LocalDate) -> Unit) {
    val base = monday(today)
    val page = (MIDDLE_WEEK + ChronoUnit.WEEKS.between(base, monday(day))).toInt().coerceIn(0, 2 * MIDDLE_WEEK)
    val state = rememberPagerState(page) { 2 * MIDDLE_WEEK + 1 }
    LaunchedEffect(page) { if (state.settledPage != page) state.animateScrollToPage(page) }
    LaunchedEffect(state.settledPage) {
        if (state.settledPage != page) onDay(base.plusWeeks((state.settledPage - MIDDLE_WEEK).toLong()).plusDays((day.dayOfWeek.value - 1).toLong()))
    }
    Column {
        Letters(locale)
        HorizontalPager(state) { p ->
            val start = base.plusWeeks((p - MIDDLE_WEEK).toLong())
            val high = weekHeight((0L..6L).map { marks[Fmt.dayKey(start.plusDays(it))] })
            Row(Modifier.fillMaxWidth().padding(horizontal = 10.dp)) { for (i in 0L..6L) DayCell(start.plusDays(i), day, today, marks, true, locale, Modifier.weight(1f).height(high), onDay) }
        }
    }
}

@Composable
private fun Months(day: LocalDate, today: LocalDate, marks: Map<String, DayMark>, locale: Locale, onDay: (LocalDate) -> Unit) {
    val base = YearMonth.from(today)
    val page = (MIDDLE_MONTH + ChronoUnit.MONTHS.between(base, YearMonth.from(day))).toInt().coerceIn(0, 2 * MIDDLE_MONTH)
    val state = rememberPagerState(page) { 2 * MIDDLE_MONTH + 1 }
    LaunchedEffect(page) { if (state.settledPage != page) state.animateScrollToPage(page) }
    LaunchedEffect(state.settledPage) {
        if (state.settledPage != page) {
            val m = base.plusMonths((state.settledPage - MIDDLE_MONTH).toLong())
            onDay(if (m == base) today else m.atDay(1))
        }
    }
    Column {
        Letters(locale)
        HorizontalPager(state, verticalAlignment = Alignment.Top) { p ->
            val m = base.plusMonths((p - MIDDLE_MONTH).toLong())
            val first = monday(m.atDay(1))
            Column(Modifier.fillMaxWidth().padding(horizontal = 10.dp)) {
                for (w in 0L..5L) {
                    val week = (0L..6L).map { first.plusDays(w * 7 + it) }
                    val high = weekHeight(week.map { if (YearMonth.from(it) == m) marks[Fmt.dayKey(it)] else null })
                    Row { week.forEach { d -> DayCell(d, day, today, marks, YearMonth.from(d) == m, locale, Modifier.weight(1f).height(high), onDay) } }
                }
            }
        }
    }
}

@Composable
private fun Letters(locale: Locale) = Row(Modifier.fillMaxWidth().padding(horizontal = 10.dp).padding(bottom = 4.dp)) {
    DayOfWeek.entries.forEach {
        Text(it.getDisplayName(TextStyle.SHORT, locale).trimEnd('.'), style = MaterialTheme.typography.bodySmall, color = Schifta.colors.faint, textAlign = TextAlign.Center, maxLines = 1, modifier = Modifier.weight(1f))
    }
}

/** Jede Woche ist so hoch, wie sie es braucht: mit Kollegen und Uhrzeit hoch, ganz leer niedrig. */
private fun weekHeight(week: List<DayMark?>): Dp = when {
    week.any { it?.time != null && it.faces.isNotEmpty() } -> 82.dp
    week.any { it != null } -> 60.dp
    else -> 48.dp
}

/** Die Zeit so kurz, dass sie mit Luft in die Spalte passt: „8–11", sonst nur der Beginn „8:30". */
private fun shortTime(from: String, to: String?): String {
    fun parts(t: String?) = t?.split(":")?.mapNotNull { it.toIntOrNull() }?.takeIf { it.size == 2 }
    val a = parts(from) ?: return from
    val b = parts(to)
    fun word(p: List<Int>) = if (p[1] == 0) "${p[0]}" else "${p[0]}:${p[1].toString().padStart(2, '0')}"
    return if (b != null && a[1] == 0 && b[1] == 0) word(a) + "–" + word(b) else word(a)
}

/** Das eine Zeichen eines Tages: Uhrzeit für eine Person, Gesichter fürs Team, Haken für Erledigtes. */
private data class DayMark(val time: String? = null, val faces: List<Seen> = emptyList(), val done: Boolean = false)
private data class Seen(val name: String, val email: String, val photo: String?)

/** Gesichter mit Namen darunter; ist jemand gewählt, treten die anderen zurück. Bis zu fünf Plätze ohne Schieben. */
@Composable
private fun People(team: List<TeamPlanMember>, photos: Map<String, String?>, who: String?, myEmail: String, onPick: (String?) -> Unit) {
    val myself = stringResource(R.string.you_word)
    val c = Schifta.colors
    val fits = team.size <= 4
    Row(Modifier.fillMaxWidth().padding(vertical = 6.dp).then(if (fits) Modifier else Modifier.horizontalScroll(rememberScrollState()))) {
        val slot = if (fits) Modifier.weight(1f) else Modifier.width(72.dp)
        Person(stringResource(R.string.plan_everyone), who == null, slot, { onPick(null) }) {
            Box(Modifier.size(50.dp).clip(CircleShape).background(if (who == null) c.buttonBg else c.fill), contentAlignment = Alignment.Center) {
                Icon(painterResource(R.drawable.tab_team), contentDescription = null, tint = if (who == null) c.buttonFg else c.ink, modifier = Modifier.size(23.dp))
            }
        }
        team.forEach { m ->
            val name = m.name.ifBlank { m.email }
            val on = m.email.equals(who, ignoreCase = true)
            Person(if (m.email.equals(myEmail, ignoreCase = true)) myself else name.substringBefore(' '), on, slot, { onPick(if (on) null else m.email) }) {
                Avatar(name, Modifier.alpha(if (who == null || on) 1f else 0.42f), size = 50.dp, photo = photos[m.email.lowercase()], email = m.email, tap = false)
            }
        }
    }
}

@Composable
private fun Person(name: String, on: Boolean, modifier: Modifier, onClick: () -> Unit, face: @Composable () -> Unit) {
    val c = Schifta.colors
    Column(
        modifier.clip(RoundedCornerShape(18.dp)).clickable(role = Role.Button, onClick = onClick).semantics { selected = on }.padding(vertical = 4.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        face()
        Text(
            name, style = MaterialTheme.typography.bodyMedium, color = if (on) c.buttonFg else c.soft, maxLines = 1, overflow = TextOverflow.Ellipsis,
            modifier = Modifier.padding(top = 6.dp).clip(CircleShape).background(if (on) c.buttonBg else Color.Transparent).padding(horizontal = if (on) 9.dp else 2.dp, vertical = 2.dp),
        )
    }
}

/** Für eine gewählte Person: wie oft im Monat und wann das nächste Mal. Ein Tipp springt dorthin. */
@Composable
private fun NextLine(all: List<ScheduleEntry>, day: LocalDate, today: LocalDate, locale: Locale, onDay: (String) -> Unit) {
    val c = Schifta.colors
    val count = all.count { it.date.startsWith(Fmt.dayKey(day).take(7)) }
    val next = all.filter { it.date >= Fmt.dayKey(today) }.minByOrNull { it.date + it.startTime }
    Column(
        Modifier.padding(top = 10.dp).fillMaxWidth().cardGround(RoundedCornerShape(22.dp))
            .then(if (next != null) Modifier.clickable(role = Role.Button) { onDay(next.date) } else Modifier).padding(horizontal = 18.dp, vertical = 13.dp),
    ) {
        Text(
            when (count) { 0 -> stringResource(R.string.plan_month_none); 1 -> stringResource(R.string.plan_month_one); else -> stringResource(R.string.plan_month_many, count) },
            style = MaterialTheme.typography.titleSmall, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis,
        )
        val date = next?.let { Fmt.parseDay(it.date) }
        if (next != null && date != null) Text(
            stringResource(R.string.plan_next, listOf(Fmt.dayShort(date, locale), next.startTime, next.place).filter { it.isNotBlank() }.joinToString(", ")),
            style = MaterialTheme.typography.bodyMedium, color = c.soft, maxLines = 1, overflow = TextOverflow.Ellipsis,
        )
    }
}

/** Ein Tag: gewählt gefüllt, heute zart getönt, darunter Uhrzeit, Gesichter oder Haken. */
@Composable
private fun DayCell(d: LocalDate, day: LocalDate, today: LocalDate, marks: Map<String, DayMark>, inside: Boolean, locale: Locale, modifier: Modifier, onDay: (LocalDate) -> Unit) {
    val c = Schifta.colors
    val on = d == day && inside
    val mark = if (inside) marks[Fmt.dayKey(d)] else null
    val label = listOfNotNull(Fmt.dayLong(d, locale), mark?.time, mark?.faces?.joinToString(", ") { it.name }?.takeIf { it.isNotBlank() }).joinToString(", ")
    val ground = when { on -> c.buttonBg; mark?.time != null -> c.accent.copy(alpha = 0.16f); d == today && inside -> c.accent.copy(alpha = 0.12f); else -> Color.Transparent }
    Column(
        modifier.padding(2.dp).clip(RoundedCornerShape(16.dp)).background(ground)
            .clickable(remember { MutableInteractionSource() }, null, role = Role.Button) { onDay(d) }.semantics { contentDescription = label; selected = on },
        horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center,
    ) {
        Text(
            "${d.dayOfMonth}", style = MaterialTheme.typography.titleMedium.copy(fontFeatureSettings = "tnum"), maxLines = 1,
            color = when { on -> c.buttonFg; !inside -> c.faint.copy(alpha = 0.45f); d == today -> c.accent; else -> c.ink },
        )
        if (mark != null && mark.faces.isNotEmpty()) Box(Modifier.height(24.dp), contentAlignment = Alignment.Center) { Faces(mark.faces, if (on) c.buttonFg else c.ink) }
        if (mark != null && (mark.time != null || (mark.done && mark.faces.isEmpty()))) Box(Modifier.height(20.dp), contentAlignment = Alignment.Center) {
            if (mark.time != null) Text(mark.time, style = MaterialTheme.typography.bodySmall.copy(fontFeatureSettings = "tnum", letterSpacing = (-0.5).sp), color = if (on) c.buttonFg else c.soft, maxLines = 1, softWrap = false, modifier = Modifier.padding(horizontal = 3.dp))
            else Icon(Icons.Filled.Check, contentDescription = null, tint = if (on) c.buttonFg else c.accent, modifier = Modifier.size(16.dp))
        }
    }
}

/** Höchstens zwei runde Zeichen, damit nichts über die Spalte läuft: zwei Gesichter, oder eines und wie viele noch. */
@Composable
private fun Faces(faces: List<Seen>, ink: Color) = Row(horizontalArrangement = Arrangement.spacedBy((-6).dp), verticalAlignment = Alignment.CenterVertically) {
    val shown = if (faces.size > 2) 1 else 2
    // Nie ein heller Ring um ein Gesicht (Stefan, 30.12.2026, 14:24).
    faces.take(shown).forEachIndexed { i, f -> Avatar(f.name, Modifier.zIndex((3 - i).toFloat()), size = 22.dp, photo = f.photo, email = f.email, tap = false) }
    if (faces.size > shown) Box(Modifier.size(22.dp).clip(CircleShape).background(ink.copy(alpha = 0.12f)), contentAlignment = Alignment.Center) {
        Text("+${faces.size - shown}", style = MaterialTheme.typography.bodySmall.copy(fontSize = 11.sp, letterSpacing = (-0.4).sp), color = ink, maxLines = 1)
    }
}
