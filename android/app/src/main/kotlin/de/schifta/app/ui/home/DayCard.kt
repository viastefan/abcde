package de.schifta.app.ui.home

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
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
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import de.schifta.app.R
import de.schifta.app.core.Fmt
import de.schifta.app.core.OverviewMember
import de.schifta.app.ui.components.CardShape
import de.schifta.app.ui.components.SectionTitle
import de.schifta.app.ui.theme.Schifta
import de.schifta.app.ui.theme.SunkMark
import de.schifta.app.ui.theme.cardGround
import kotlinx.coroutines.delay

/**
 * Die Tageskarten auf „Heute" haben alle denselben Bau wie „5:28 Std. gearbeitet" (wie `DayCard` auf dem iPhone, Stefan, 27.12.2026, 12:09):
 * eine leise Zeile, die große Zahl mit ihrem Wort, oben rechts das geprägte Zeichen, darunter graue Flächen mit gleich gebauten Zeilen.
 */
@Composable
fun DayCard(line: String, number: String, word: String, icon: Int, onHead: (() -> Unit)? = null, content: @Composable ColumnScope.() -> Unit) {
    val c = Schifta.colors
    Box(Modifier.fillMaxWidth().cardGround(CardShape).clip(CardShape)) {
        SunkMark(icon, 112.dp, Modifier.align(Alignment.TopEnd))
        Column(Modifier.fillMaxWidth().padding(start = 16.dp, end = 16.dp, top = 20.dp, bottom = 16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Column((if (onHead != null) Modifier.clip(RoundedCornerShape(16.dp)).clickable(role = Role.Button, onClick = onHead) else Modifier).padding(end = 70.dp, bottom = 8.dp)) {
                Text(line, style = MaterialTheme.typography.bodyMedium, color = c.soft, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Row {
                    Text(number, style = MaterialTheme.typography.displayMedium.copy(fontSize = 40.sp, lineHeight = 46.sp, fontFeatureSettings = "tnum"), color = c.ink, maxLines = 1, softWrap = false, modifier = Modifier.alignByBaseline())
                    Spacer(Modifier.width(7.dp))
                    Text(word, style = MaterialTheme.typography.titleLarge, color = c.soft, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.alignByBaseline())
                }
            }
            content()
        }
    }
}

/** Graue Fläche für Zeilen in einer Tageskarte, ohne Rand. */
@Composable
fun DayWell(modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit) =
    Column(modifier.fillMaxWidth().clip(RoundedCornerShape(22.dp)).background(Schifta.colors.ink.copy(alpha = 0.06f)), content = content)

/** Sagt klar, dass etwas noch eine Beta-Version ist. */
@Composable
fun BetaTag(modifier: Modifier = Modifier) {
    val c = Schifta.colors
    Box(modifier.clip(CircleShape).background(c.buttonBg.copy(alpha = 0.16f)).heightIn(min = 26.dp).padding(horizontal = 11.dp), contentAlignment = Alignment.Center) {
        Text(stringResource(R.string.beta), style = MaterialTheme.typography.labelLarge.copy(fontSize = 14.sp, lineHeight = 18.sp), color = c.accent, maxLines = 1)
    }
}

private data class Planned(val site: String, val who: String, val job: String, val start: String, val end: String)

/** „Heute geplant" für die Leitung: der Tag des ganzen Teams, nach Uhrzeit. */
@Composable
fun PlannedDayCard(members: List<OverviewMember>, myEmail: String, onPlan: () -> Unit) {
    val you = stringResource(R.string.you_word)
    val items = members.flatMap { m ->
        val who = if (m.email.equals(myEmail, ignoreCase = true)) you else m.name.ifBlank { m.email }.trim().substringBefore(' ')
        m.todayPlan.map { p ->
            val site = p.label?.trim()?.takeIf { it.isNotEmpty() } ?: p.title.trim()
            Planned(site, who, p.title.trim().takeIf { it != site }.orEmpty(), p.startTime, p.endTime.orEmpty())
        }
    }.sortedWith(compareBy({ it.start }, { it.site }))
        // Gleiches Objekt zur gleichen Zeit ist eine Zeile mit allen Namen (Stefan, 31.12.2026, 05:15: „Geht das besser").
        .groupBy { Triple(it.site, it.start, it.end) }.map { (_, same) ->
            val names = same.map { it.who }.distinct().sortedBy { it != you }
            val who = when {
                names.size == 2 -> stringResource(R.string.two_names, names[0], names[1])
                names.size > 2 -> names.take(2).joinToString(", ") + " +" + (names.size - 2)
                else -> names.firstOrNull().orEmpty()
            }
            same.first().copy(who = who, job = same.map { it.job }.filter { it.isNotEmpty() }.distinct().singleOrNull().orEmpty())
        }
    if (items.isEmpty()) return
    var now by remember { mutableStateOf(clock()) }
    LaunchedEffect(Unit) { while (true) { delay(30_000); now = clock() } }
    var all by rememberSaveable { mutableStateOf(false) }
    val over = { p: Planned -> p.end.isNotEmpty() && p.end > p.start && p.end <= now }
    val next = items.firstOrNull { it.start > now }
    val shown = if (all || items.size <= 6) items else items.take(5)
    val c = Schifta.colors
    Column(Modifier.padding(top = 22.dp)) {
        SectionTitle(stringResource(R.string.planned_today), Modifier.padding(top = 6.dp, bottom = 10.dp))
        DayCard(
            line = if (next != null) stringResource(R.string.next_at, next.start) else stringResource(if (items.all(over)) R.string.all_over else R.string.under_way),
            number = "${items.size}", word = pluralStringResource(R.plurals.shifts_word, items.size), icon = R.drawable.i3d_kalender, onHead = onPlan,
        ) {
            DayWell(Modifier.padding(vertical = 0.dp)) {
                Spacer(Modifier.padding(top = 4.dp))
                shown.forEach { p ->
                    Row(Modifier.fillMaxWidth().padding(start = 10.dp, end = 16.dp, top = 8.dp, bottom = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                        SiteThumb(p.site, size = 40.dp)
                        Spacer(Modifier.width(12.dp))
                        Column(Modifier.weight(1f)) {
                            Text(p.site, style = MaterialTheme.typography.titleSmall, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            Text(listOf(p.who, p.job).filter { it.isNotEmpty() }.joinToString(", "), style = MaterialTheme.typography.bodySmall, color = c.soft, maxLines = 2, overflow = TextOverflow.Ellipsis)
                        }
                        Spacer(Modifier.width(8.dp))
                        Column(horizontalAlignment = Alignment.End) {
                            Text(p.start, style = MaterialTheme.typography.titleSmall, color = c.ink, maxLines = 1, softWrap = false)
                            if (p.end.isNotEmpty()) Text(if (over(p)) stringResource(R.string.over_word) else stringResource(R.string.until_time, p.end), style = MaterialTheme.typography.bodySmall, color = c.soft, maxLines = 1, softWrap = false)
                        }
                    }
                }
                if (shown.size < items.size) Box(Modifier.fillMaxWidth().clickable(role = Role.Button) { all = true }.heightIn(min = 44.dp), contentAlignment = Alignment.Center) {
                    Text(stringResource(R.string.rooms_more, items.size - shown.size), style = MaterialTheme.typography.titleSmall, color = c.soft)
                }
                Spacer(Modifier.padding(top = 4.dp))
            }
        }
    }
}

private fun clock(): String = Fmt.time(java.time.Instant.ofEpochMilli(de.schifta.app.core.ServerClock.now()).toString())
