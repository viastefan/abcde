package de.schifta.app.ui.home

import androidx.compose.animation.animateContentSize
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import de.schifta.app.R
import de.schifta.app.core.AusfallItem
import de.schifta.app.core.CoverPerson
import de.schifta.app.core.Fmt
import de.schifta.app.ui.MainViewModel
import de.schifta.app.ui.components.Avatar
import de.schifta.app.ui.components.LoadingBox
import de.schifta.app.ui.components.PrimaryButton
import de.schifta.app.ui.components.QuietButton
import de.schifta.app.ui.components.SchiftaSheet
import de.schifta.app.ui.components.VSpace
import de.schifta.app.ui.theme.Schifta
import kotlinx.coroutines.launch
import java.time.LocalTime
import java.time.format.DateTimeFormatter

/** Eine Sprache für alles Wichtige (wie `TagTone` auf dem iPhone): Rot = Risiko, Gelb = dringend oder mit Ansage, Grün = erledigt, Blau = freigegeben. */
enum class TagTone { RED, YELLOW, GREEN, BLUE }

private fun TagTone.fill(dark: Boolean): Color = when (this) {
    TagTone.RED -> Color(if (dark) 0xFF4A1A16 else 0xFFFBE1DE)
    TagTone.YELLOW -> Color(if (dark) 0xFF4A3B0F else 0xFFFFEBAE)
    TagTone.GREEN -> Color(if (dark) 0xFF173B22 else 0xFFD9F3E0)
    TagTone.BLUE -> Color(if (dark) 0xFF17324F else 0xFFDCEBFE)
}

private fun TagTone.ink(dark: Boolean): Color = when (this) {
    TagTone.RED -> Color(if (dark) 0xFFFFB4AB else 0xFFB42318)
    TagTone.YELLOW -> Color(if (dark) 0xFFFFDB7A else 0xFF6B4B00)
    TagTone.GREEN -> Color(if (dark) 0xFF8FE3A8 else 0xFF176B34)
    TagTone.BLUE -> Color(if (dark) 0xFFA9CCFB else 0xFF1557B0)
}

/** Das kleine runde Schild mit einem Wort. `onFull`: auf einer vollen roten Fläche weiß auf durchsichtigem Weiß. */
@Composable
fun StateTag(text: String, tone: TagTone, modifier: Modifier = Modifier, onFull: Boolean = false) {
    val dark = Schifta.colors.isDark
    Text(
        text, style = MaterialTheme.typography.labelLarge.copy(fontSize = 14.sp), maxLines = 1, color = if (onFull) Color.White else tone.ink(dark),
        modifier = modifier.clip(CircleShape).background(if (onFull) Color.White.copy(alpha = 0.22f) else tone.fill(dark)).padding(horizontal = 9.dp, vertical = 2.dp),
    )
}

private fun late(min: Int): String = Fmt.duration(min * 60_000L)

@Composable
private fun reason(i: AusfallItem): String = stringResource(
    when (i.art) {
        "absage" -> R.string.au_cancelled
        "krank" -> R.string.au_sick
        "abwesend" -> R.string.au_away
        "tausch" -> R.string.au_swap
        else -> if (i.decision == "entschuldigt") R.string.au_excused else R.string.au_missing
    },
)

@Composable
private fun tag(i: AusfallItem): String = stringResource(
    when {
        i.missing && i.decision == "unentschuldigt" -> R.string.au_unexcused
        i.missing -> R.string.au_missing
        i.status == "genehmigt" -> R.string.au_said_ok
        else -> R.string.au_said_open
    },
)

/** Auf „Heute" ganz oben, nur für die Leitung: wer fehlt (rot), wer sich abgemeldet hat (gelb). Ohne Vorfall steht hier nichts. */
@Composable
fun AusfallSection(vm: MainViewModel) {
    val data by vm.ausfall.data.collectAsStateWithLifecycle()
    var shown by remember { mutableStateOf<AusfallItem?>(null) }
    val today = Fmt.dayKey(Fmt.today())
    val items = data?.takeIf { it.lead }?.items.orEmpty()
    val red = items.filter { it.date == today && it.missing && it.open }
    val yellow = items.filter { it.date >= today && it.said && (it.open || it.date == today) }.take(3)
    val older = items.filter { it.date < today && it.missing && it.open }
    if (red.isEmpty() && yellow.isEmpty() && older.isEmpty()) return
    val dark = Schifta.colors.isDark
    Column(Modifier.padding(bottom = 14.dp).animateContentSize(), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        if (red.isNotEmpty()) MissingCard(red) { shown = it }
        yellow.forEach { i ->
            Row(
                Modifier.fillMaxWidth().clip(RoundedCornerShape(26.dp)).background(Color(if (dark) 0xFF3A2F10 else 0xFFFFF1C7)).clickable(role = Role.Button) { shown = i }.padding(14.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Avatar(i.name, size = 44.dp, email = i.email)
                Spacer(Modifier.width(12.dp))
                Column(Modifier.weight(1f)) {
                    StateTag(tag(i), TagTone.YELLOW, Modifier.padding(bottom = 4.dp))
                    Text("${i.first}, ${i.site}", style = MaterialTheme.typography.titleMedium, color = Schifta.colors.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Text(listOf(reason(i), dayLine(i), i.startTime).filter { it.isNotBlank() }.joinToString(", "), style = MaterialTheme.typography.bodyMedium, color = Schifta.colors.soft, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
            }
        }
        older.take(3).forEach { i ->
            Row(
                Modifier.fillMaxWidth().clip(RoundedCornerShape(22.dp)).background(Color(if (dark) 0xFF34150F else 0xFFFDECEA)).clickable(role = Role.Button) { shown = i }.heightIn(min = 52.dp).padding(horizontal = 14.dp, vertical = 8.dp),
                verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                StateTag(tag(i), TagTone.RED)
                Text("${i.first}, ${dayLine(i)}", style = MaterialTheme.typography.titleSmall, color = Schifta.colors.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
        }
    }
    shown?.let { AusfallSheet(vm, it) { shown = null } }
}

@Composable
private fun dayLine(i: AusfallItem): String {
    val d = runCatching { java.time.LocalDate.parse(i.date) }.getOrNull() ?: return i.date
    return if (d == Fmt.today()) stringResource(R.string.today) else Fmt.dayShort(d, appLocale())
}

/** Der rote Behälter: wer, wo, seit wann. Mehrere stehen in einer Karte untereinander. */
@Composable
private fun MissingCard(items: List<AusfallItem>, open: (AusfallItem) -> Unit) {
    Column(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(26.dp)).background(Brush.linearGradient(listOf(Color(0xFFE5382A), Color(0xFFB42318)))).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        if (items.size > 1) Text(stringResource(R.string.au_many, items.size), style = MaterialTheme.typography.titleLarge, color = Color.White)
        items.forEach { i ->
            Row(Modifier.fillMaxWidth().clickable(role = Role.Button) { open(i) }, verticalAlignment = Alignment.CenterVertically) {
                Avatar(i.name, size = 48.dp, email = i.email)
                Spacer(Modifier.width(12.dp))
                Column(Modifier.weight(1f)) {
                    Text(stringResource(R.string.au_is_missing, i.first), style = MaterialTheme.typography.titleLarge.copy(fontSize = 19.sp), color = Color.White, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Text("${i.site}, ${i.startTime}", style = MaterialTheme.typography.bodyMedium, color = Color.White.copy(alpha = 0.88f), maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
                Spacer(Modifier.width(8.dp))
                Column(horizontalAlignment = Alignment.End) {
                    Text(late(i.lateMin), style = MaterialTheme.typography.titleMedium, color = Color.White, maxLines = 1)
                    Text(stringResource(R.string.au_late), style = MaterialTheme.typography.bodyMedium.copy(fontSize = 14.sp), color = Color.White.copy(alpha = 0.88f), maxLines = 1)
                }
            }
        }
        items.singleOrNull()?.let { one ->
            Box(
                Modifier.fillMaxWidth().clip(CircleShape).background(Color.White).clickable(role = Role.Button) { open(one) }.heightIn(min = 46.dp),
                contentAlignment = Alignment.Center,
            ) { Text(stringResource(R.string.au_decide), style = MaterialTheme.typography.titleMedium, color = Color(0xFFB42318)) }
        }
    }
}

/** Entscheiden: Ersatz, kommt später, entschuldigt, unentschuldigt; bei einer Absage genehmigen oder ablehnen. */
@Composable
private fun AusfallSheet(vm: MainViewModel, item: AusfallItem, onDone: () -> Unit) {
    val c = Schifta.colors
    val scope = rememberCoroutineScope()
    var way by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    val decide: (suspend () -> Boolean) -> Unit = { act ->
        if (!busy) {
            busy = true
            scope.launch {
                if (act()) onDone()
                busy = false
            }
        }
    }
    SchiftaSheet(onDismiss = onDone) {
        val full = item.missing
        val ink = if (full) Color.White else c.ink
        Row(
            Modifier.fillMaxWidth().clip(RoundedCornerShape(26.dp)).background(if (full) Color(0xFFD92D20) else Color(if (c.isDark) 0xFF3A2F10 else 0xFFFFF1C7)).padding(18.dp),
        ) {
            Avatar(item.name, size = 56.dp, email = item.email)
            Spacer(Modifier.width(14.dp))
            Column(Modifier.weight(1f)) {
                StateTag(tag(item), if (full) TagTone.RED else TagTone.YELLOW, onFull = full)
                Text(item.name, style = MaterialTheme.typography.titleLarge, color = ink, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(top = 6.dp))
                Text(item.site, style = MaterialTheme.typography.bodyMedium, color = ink.copy(alpha = 0.88f), maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(dayLine(item) + ", " + listOfNotNull(item.startTime, item.endTime).joinToString(" – "), style = MaterialTheme.typography.bodyMedium, color = ink.copy(alpha = 0.88f))
            }
        }
        item.note?.takeIf { it.isNotBlank() }?.let { Text("„$it“", style = MaterialTheme.typography.bodyLarge, color = c.ink, modifier = Modifier.padding(top = 16.dp)) }
        VSpace(18.dp)
        when {
            item.said && item.open && item.ask != null -> {
                PrimaryButton(stringResource(R.string.au_approve), { decide { vm.decideAsk(item, true) } }, Modifier.fillMaxWidth(), loading = busy)
                VSpace(10.dp)
                QuietButton(stringResource(R.string.au_reject), { decide { vm.decideAsk(item, false) } }, Modifier.fillMaxWidth(), enabled = !busy)
            }
            item.said -> if (item.planned) Choice(stringResource(R.string.au_cover), stringResource(R.string.au_cover_text), way == "ersatz") { way = if (way == "ersatz") null else "ersatz" }
            item.decision != null -> QuietButton(stringResource(R.string.au_undo), { decide { vm.decideAusfall(item, "offen") } }, Modifier.fillMaxWidth(), enabled = !busy)
            else -> Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Choice(stringResource(R.string.au_cover), stringResource(R.string.au_cover_text), way == "ersatz") { way = if (way == "ersatz") null else "ersatz" }
                if (item.date == Fmt.dayKey(Fmt.today())) {
                    Choice(stringResource(R.string.au_later), stringResource(R.string.au_later_text), way == "kommt") { way = if (way == "kommt") null else "kommt" }
                    if (way == "kommt") Times { t -> decide { vm.decideAusfall(item, "kommt", comesAt = t) } }
                }
                Choice(stringResource(R.string.au_excused), stringResource(R.string.au_excused_text), false) { decide { vm.decideAusfall(item, "entschuldigt") } }
                Choice(stringResource(R.string.au_unexcused), stringResource(R.string.au_unexcused_text), false) { decide { vm.decideAusfall(item, "unentschuldigt") } }
            }
        }
        if (way == "ersatz") {
            VSpace(14.dp)
            Covers(vm, item, busy) { p -> decide { vm.decideAusfall(item, "ersatz", to = p.email) } }
        }
        VSpace(8.dp)
    }
}

@Composable
private fun Choice(title: String, text: String, on: Boolean, onClick: () -> Unit) {
    val c = Schifta.colors
    Column(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(24.dp)).background(if (on) c.accent.copy(alpha = 0.16f) else c.fill).clickable(role = Role.Button, onClick = onClick).heightIn(min = 64.dp).padding(horizontal = 18.dp, vertical = 11.dp),
        verticalArrangement = Arrangement.Center,
    ) {
        Text(title, style = MaterialTheme.typography.titleMedium, color = c.ink)
        Text(text, style = MaterialTheme.typography.bodyMedium, color = c.soft)
    }
}

/** Ab wann die Person kommt, in Schritten von einer Viertelstunde. */
@Composable
private fun Times(pick: (String) -> Unit) {
    val c = Schifta.colors
    val now = LocalTime.now()
    val start = now.plusMinutes((15 - now.minute % 15).toLong()).withSecond(0).withNano(0)
    Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        repeat(9) { n ->
            val t = start.plusMinutes(15L * n)
            if (n == 0 || t.isAfter(start)) {
                val s = t.format(DateTimeFormatter.ofPattern("HH:mm"))
                Text(
                    s, style = MaterialTheme.typography.titleMedium, color = c.ink, textAlign = TextAlign.Center,
                    modifier = Modifier.clip(CircleShape).background(c.fill).clickable(role = Role.Button) { pick(s) }.padding(horizontal = 18.dp, vertical = 11.dp),
                )
            }
        }
    }
}

/** Wer einspringen könnte, beste Wahl zuerst, mit dem Grund. */
@Composable
private fun Covers(vm: MainViewModel, item: AusfallItem, busy: Boolean, pick: (CoverPerson) -> Unit) {
    val c = Schifta.colors
    var people by remember { mutableStateOf<List<CoverPerson>?>(null) }
    LaunchedEffect(item.id) { people = vm.coverChoices(item) ?: emptyList() }
    when (val list = people) {
        null -> LoadingBox()
        else -> if (list.isEmpty()) Text(stringResource(R.string.au_nobody), style = MaterialTheme.typography.bodyLarge, color = c.soft)
        else Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            list.take(5).forEach { p ->
                Row(
                    Modifier.fillMaxWidth().clip(RoundedCornerShape(22.dp)).background(c.fill).clickable(enabled = !busy, role = Role.Button) { pick(p) }.padding(12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Avatar(p.name, size = 44.dp, email = p.email)
                    Spacer(Modifier.width(12.dp))
                    Column(Modifier.weight(1f)) {
                        Text(p.name, style = MaterialTheme.typography.titleMedium, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        if (p.reasons.isNotEmpty()) Text(p.reasons.joinToString(", "), style = MaterialTheme.typography.bodyMedium, color = c.soft, maxLines = 2, overflow = TextOverflow.Ellipsis)
                    }
                }
            }
        }
    }
}
