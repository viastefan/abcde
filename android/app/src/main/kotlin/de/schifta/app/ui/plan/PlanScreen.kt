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
import androidx.compose.foundation.layout.offset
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
import de.schifta.app.ui.components.EmptyState
import de.schifta.app.ui.components.ResourceList
import de.schifta.app.ui.components.SectionTitle
import de.schifta.app.ui.home.PlanCard
import de.schifta.app.ui.home.appLocale
import de.schifta.app.ui.theme.Schifta
import de.schifta.app.ui.theme.cardGround
import java.time.DayOfWeek
import java.time.LocalDate
import java.time.YearMonth
import java.time.format.TextStyle
import java.time.temporal.ChronoUnit
import java.util.Locale

private enum class Look(val label: Int) { LIST(R.string.plan_list), WEEK(R.string.plan_week), MONTH(R.string.plan_month) }

/**
 * Plan: meine Einsätze (GET /api/schedule). Ein einziger Kopf wie auf dem iPhone (Stefan, 26.12.2026, 12:10): der Monat ist
 * zugleich das Menü für Liste, Woche und Monat, statt zweier Umschalter darunter. Unter Woche und Monat steht der gewählte Tag.
 */
@Composable
fun PlanScreen(vm: MainViewModel, plus: (@Composable () -> Unit)? = null) {
    val locale = appLocale()
    val today = Fmt.today()
    val todayKey = Fmt.dayKey(today)
    val todayWord = stringResource(R.string.today)
    val tomorrowWord = stringResource(R.string.tomorrow)
    var look by rememberSaveable { mutableStateOf(Look.LIST) }
    var picked by rememberSaveable { mutableStateOf(todayKey) }
    val day = Fmt.parseDay(picked) ?: today
    val heading: (LocalDate) -> String = { d ->
        when (d) {
            today -> todayWord + ", " + Fmt.dayShort(d, locale)
            today.plusDays(1) -> tomorrowWord + ", " + Fmt.dayShort(d, locale)
            else -> Fmt.dayLong(d, locale)
        }
    }

    ResourceList(vm.schedule, title = null) { all ->
        item(key = "head") {
            Head(Fmt.month(if (look == Look.LIST) today else day, locale), look, onLook = { look = it }, onToday = if (look != Look.LIST && day != today) ({ picked = todayKey }) else null, plus = plus)
        }
        if (look == Look.LIST) {
            val upcoming = all.filter { it.date >= todayKey }.sortedWith(compareBy({ it.date }, { it.startTime }))
            if (upcoming.isEmpty()) {
                item(key = "empty") {
                    EmptyState(stringResource(R.string.plan_empty_title), text = stringResource(R.string.plan_empty_text), icon = R.drawable.i3d_kalender)
                }
            }
            upcoming.groupBy { it.date }.forEach { (key, entries) ->
                item(key = "h-$key") { SectionTitle(Fmt.parseDay(key)?.let(heading) ?: key, Modifier.padding(top = 12.dp, bottom = 2.dp)) }
                items(entries.size, key = { "p-" + entries[it].id + "-" + it }) { i -> PlanCard(entries[i]) }
            }
        } else {
            val busy = all.mapTo(HashSet()) { it.date }
            item(key = "grid-$look") {
                Box(Modifier.fillMaxWidth().cardGround(RoundedCornerShape(26.dp)).padding(vertical = 12.dp)) {
                    if (look == Look.WEEK) Weeks(day, today, busy, locale) { picked = Fmt.dayKey(it) } else Months(day, today, busy, locale) { picked = Fmt.dayKey(it) }
                }
            }
            val here = all.filter { it.date == picked }.sortedBy { it.startTime }
            item(key = "day") { SectionTitle(heading(day), Modifier.padding(top = 14.dp, bottom = 2.dp)) }
            if (here.isEmpty()) {
                item(key = "free") {
                    Text(
                        stringResource(R.string.plan_empty_title), style = MaterialTheme.typography.bodyLarge, color = Schifta.colors.faint,
                        modifier = Modifier.fillMaxWidth().cardGround(RoundedCornerShape(22.dp)).padding(horizontal = 18.dp, vertical = 18.dp),
                    )
                }
            }
            items(here.size, key = { "d-" + here[it].id + "-" + it }) { i -> PlanCard(here[i]) }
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
                containerColor = if (c.isDark) Color(0xFF101828) else c.card, tonalElevation = 0.dp, shadowElevation = 14.dp,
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
private fun Weeks(day: LocalDate, today: LocalDate, busy: Set<String>, locale: Locale, onDay: (LocalDate) -> Unit) {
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
            Row(Modifier.fillMaxWidth().padding(horizontal = 10.dp)) { for (i in 0L..6L) DayCell(start.plusDays(i), day, today, busy, true, locale, Modifier.weight(1f), onDay) }
        }
    }
}

@Composable
private fun Months(day: LocalDate, today: LocalDate, busy: Set<String>, locale: Locale, onDay: (LocalDate) -> Unit) {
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
                for (w in 0L..5L) Row { for (i in 0L..6L) { val d = first.plusDays(w * 7 + i); DayCell(d, day, today, busy, YearMonth.from(d) == m, locale, Modifier.weight(1f), onDay) } }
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

/** Ein Tag: gewählt im gefüllten Kreis, heute in der Akzentfarbe, ein Punkt, wenn etwas geplant ist. */
@Composable
private fun DayCell(d: LocalDate, day: LocalDate, today: LocalDate, busy: Set<String>, inside: Boolean, locale: Locale, modifier: Modifier, onDay: (LocalDate) -> Unit) {
    val c = Schifta.colors
    val on = d == day && inside
    val planned = Fmt.dayKey(d) in busy
    val label = Fmt.dayLong(d, locale)
    // Größer, und statt eines Punktes eine kurze Linie unter der Zahl (wie auf dem iPhone, 26.12.2026, 13:16).
    Box(
        modifier.heightIn(min = 54.dp).padding(2.dp).clip(RoundedCornerShape(18.dp)).background(if (on) c.buttonBg else if (d == today && inside) c.accent.copy(alpha = 0.12f) else Color.Transparent)
            .clickable(remember { MutableInteractionSource() }, null, role = Role.Button) { onDay(d) }.semantics { contentDescription = label; selected = on },
        contentAlignment = Alignment.Center,
    ) {
        Text(
            "${d.dayOfMonth}", style = MaterialTheme.typography.titleMedium.copy(fontFeatureSettings = "tnum"), maxLines = 1,
            color = when { on -> c.buttonFg; !inside -> c.faint.copy(alpha = 0.45f); d == today -> c.accent; else -> c.ink },
            modifier = Modifier.offset(y = (-4).dp),
        )
        if (planned && inside) Box(Modifier.offset(y = 14.dp).size(width = 22.dp, height = 4.dp).clip(CircleShape).background(if (on) c.buttonFg else c.accent))
    }
}
