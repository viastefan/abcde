package de.schifta.app.ui.home

import android.content.Intent
import android.net.Uri
import androidx.compose.animation.animateContentSize
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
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
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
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
import de.schifta.app.ui.UiText
import de.schifta.app.ui.components.Avatar
import de.schifta.app.ui.components.LoadingBox
import de.schifta.app.ui.components.PrimaryButton
import de.schifta.app.ui.components.QuietButton
import de.schifta.app.ui.components.SchiftaField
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
        else -> if (i.state == "kommt") R.string.au_later else if (i.decision == "entschuldigt") R.string.au_excused else R.string.au_silent
    },
)

/** Das Wort auf dem Schild, dieselben wie auf dem iPhone. */
@Composable
private fun tag(i: AusfallItem): String = when {
    i.state == "kommt" -> stringResource(R.string.au_comes, i.comesAt.orEmpty())
    i.missing && i.decision == "ersatz" && !i.toName.isNullOrBlank() -> stringResource(R.string.au_covers, i.toName.trim().substringBefore(' '))
    i.missing && i.decision == "unentschuldigt" -> stringResource(R.string.au_unexcused)
    i.missing -> stringResource(R.string.au_missing)
    i.decision == "entschuldigt" -> stringResource(R.string.au_excused)
    i.status == "genehmigt" -> stringResource(R.string.au_said_ok)
    else -> stringResource(R.string.au_said_open)
}

/** Auf „Heute" ganz oben, nur für die Leitung: wer fehlt (rot), wer sich abgemeldet hat (gelb). Ohne Vorfall steht hier nichts. */
@Composable
fun AusfallSection(vm: MainViewModel, onChat: (String) -> Unit) {
    val data by vm.ausfall.data.collectAsStateWithLifecycle()
    var shown by remember { mutableStateOf<AusfallItem?>(null) }
    val today = Fmt.dayKey(Fmt.today())
    var all by remember { mutableStateOf(false) }
    // Die eigene Schicht steht in der Schichtkarte, hier nur die der anderen.
    val items = data?.takeIf { it.lead }?.items.orEmpty().filterNot { it.mine(vm.myEmail) }
    val red = items.filter { it.date == today && it.missing && it.open }
    // Gelb: alles, was noch auf ein Ja wartet, und wer heute später kommt oder sich abgemeldet hat.
    val yellow = items.filter { it.date >= today && it.said && (it.open || it.date == today) }.sortedBy { if (it.open) 0 else 1 }.take(3)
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
        if (older.isNotEmpty()) Row(
            Modifier.fillMaxWidth().clip(RoundedCornerShape(22.dp)).background(Color(if (dark) 0xFF34150F else 0xFFFDECEA)).clickable(role = Role.Button) { all = true }.heightIn(min = 52.dp).padding(horizontal = 14.dp, vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            StateTag("${older.size}", TagTone.RED)
            Text(stringResource(if (older.size == 1) R.string.au_older_one else R.string.au_older), style = MaterialTheme.typography.titleSmall, color = Schifta.colors.ink, modifier = Modifier.weight(1f))
        }
    }
    if (all) AusfallList(items.filter { it.state != "wartet" }, onOpen = { shown = it }) { all = false }
    shown?.let { AusfallSheet(vm, it, onChat = { mail -> shown = null; all = false; onChat(mail) }) { shown = null } }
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

/** Alles der letzten Tage: erst was offen ist, dann was entschieden wurde. */
@Composable
private fun AusfallList(items: List<AusfallItem>, onOpen: (AusfallItem) -> Unit, onDone: () -> Unit) {
    val c = Schifta.colors
    SchiftaSheet(onDismiss = onDone, title = stringResource(R.string.au_missing)) {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            items.sortedBy { if (it.open) 0 else 1 }.forEach { i ->
                val ground = if (i.missing) Color(if (c.isDark) 0xFF34150F else 0xFFFDECEA) else Color(if (c.isDark) 0xFF3A2F10 else 0xFFFFF1C7)
                Row(
                    Modifier.fillMaxWidth().clip(RoundedCornerShape(24.dp)).background(ground).clickable(role = Role.Button) { onOpen(i) }.padding(14.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Avatar(i.name, size = 40.dp, email = i.email)
                    Spacer(Modifier.width(12.dp))
                    Column(Modifier.weight(1f)) {
                        Text(i.name, style = MaterialTheme.typography.titleMedium, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        Text(listOf(i.site, dayLine(i), i.startTime).filter { it.isNotBlank() }.joinToString(", "), style = MaterialTheme.typography.bodyMedium, color = c.soft, maxLines = 2)
                        StateTag(tag(i), if (i.missing) TagTone.RED else TagTone.YELLOW, Modifier.padding(top = 4.dp))
                    }
                }
            }
        }
    }
}

/**
 * Entscheiden wie auf dem iPhone: erst wählen (Ersatz, kommt später, entschuldigt, unentschuldigt), dann unten mit einer Taste festhalten.
 * Kein Weg wirkt beim ersten Tipp. Bei einer Absage genehmigen oder ablehnen.
 */
@Composable
private fun AusfallSheet(vm: MainViewModel, given: AusfallItem, onChat: (String) -> Unit, onDone: () -> Unit) {
    val c = Schifta.colors
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    // Entscheidet inzwischen jemand anderes, zeigt das Blatt den neuen Stand.
    val fresh by vm.ausfall.data.collectAsStateWithLifecycle()
    val item = fresh?.items?.firstOrNull { it.id == given.id && it.email == given.email } ?: given
    val today = item.date == Fmt.dayKey(Fmt.today())
    var way by remember { mutableStateOf<String?>(null) }
    var to by remember { mutableStateOf<CoverPerson?>(null) }
    var at by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    var fail by remember { mutableStateOf<UiText?>(null) }
    val phone by produceState<String?>(null, item.email) { value = vm.profileCard(item.email)?.phone?.takeIf { it.isNotBlank() } }
    val decide: (suspend () -> UiText?) -> Unit = { act ->
        if (!busy) {
            busy = true
            fail = null
            scope.launch {
                val error = act()
                busy = false
                if (error == null) onDone() else fail = error
            }
        }
    }
    val pick: (String) -> Unit = { w ->
        way = if (way == w) null else w
        fail = null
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
                if (full && today && item.decision == null) Text(stringResource(R.string.au_gone, late(item.lateMin)), style = MaterialTheme.typography.titleMedium, color = ink, modifier = Modifier.padding(top = 2.dp))
            }
        }
        // Anrufen und schreiben geht immer, auch bevor jemand entscheidet.
        Row(Modifier.fillMaxWidth().padding(top = 12.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            phone?.let { p ->
                QuietButton(stringResource(R.string.pk_call), { runCatching { context.startActivity(Intent(Intent.ACTION_DIAL, Uri.parse("tel:" + p.filter { it.isDigit() || it == '+' }))) } }, Modifier.weight(1f))
            }
            QuietButton(stringResource(R.string.au_write), { onChat(item.email) }, Modifier.weight(1f))
        }
        item.note?.takeIf { it.isNotBlank() }?.let { Text("„$it“", style = MaterialTheme.typography.bodyLarge, color = c.ink, modifier = Modifier.padding(top = 16.dp)) }
        VSpace(18.dp)
        fail?.let {
            Text(
                when (it) { is UiText.Plain -> it.text; is UiText.Res -> stringResource(it.id) },
                style = MaterialTheme.typography.bodyMedium, color = c.danger,
                modifier = Modifier.padding(bottom = 14.dp).fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(c.danger.copy(alpha = 0.1f)).padding(horizontal = 16.dp, vertical = 13.dp),
            )
        }
        val covers: @Composable () -> Unit = { Covers(vm, item, to) { p -> to = if (to?.email == p.email) null else p } }
        when {
            item.said && item.open && item.ask != null -> {
                PrimaryButton(stringResource(R.string.au_approve), { decide { vm.decideAsk(item, true) } }, Modifier.fillMaxWidth(), loading = busy)
                VSpace(10.dp)
                QuietButton(stringResource(R.string.au_reject), { decide { vm.decideAsk(item, false) } }, Modifier.fillMaxWidth(), enabled = !busy)
            }
            item.decision != null && item.state != "kommt" -> {
                item.byName?.takeIf { it.isNotBlank() }?.let { Text(stringResource(R.string.au_by, it), style = MaterialTheme.typography.bodyMedium, color = c.soft, modifier = Modifier.padding(bottom = 10.dp)) }
                // Wer einspringt, steht schon im Plan: das nimmt man dort zurück.
                if (item.decision != "ersatz") QuietButton(stringResource(R.string.au_undo), { decide { vm.decideAusfall(item, "offen") } }, Modifier.fillMaxWidth(), enabled = !busy)
            }
            item.state == "angesagt" -> if (item.planned && item.date >= Fmt.dayKey(Fmt.today())) {
                Choice(stringResource(R.string.au_cover), stringResource(R.string.au_cover_text), way == "ersatz") { pick("ersatz") }
                if (way == "ersatz") covers()
            }
            else -> Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                if (today) {
                    Choice(stringResource(R.string.au_cover), stringResource(R.string.au_cover_text), way == "ersatz") { pick("ersatz") }
                    if (way == "ersatz") covers()
                    Choice(stringResource(R.string.au_later), stringResource(R.string.au_later_text), way == "kommt") { pick("kommt") }
                    if (way == "kommt") Times(at) { at = it }
                }
                Choice(stringResource(R.string.au_excused), stringResource(R.string.au_excused_text), way == "entschuldigt") { pick("entschuldigt") }
                Choice(stringResource(R.string.au_unexcused), stringResource(R.string.au_unexcused_text), way == "unentschuldigt") { pick("unentschuldigt") }
            }
        }
        way?.let { w ->
            val name = when (w) {
                "ersatz" -> to?.let { stringResource(R.string.au_assign, it.name.trim().substringBefore(' ')) } ?: stringResource(R.string.au_assign_none)
                "kommt" -> at?.let { stringResource(R.string.au_comes, it) } ?: stringResource(R.string.au_when)
                "entschuldigt" -> stringResource(R.string.au_excuse_do)
                else -> stringResource(R.string.au_keep)
            }
            VSpace(18.dp)
            PrimaryButton(
                name, { decide { vm.decideAusfall(item, w, comesAt = at.takeIf { w == "kommt" }, to = to?.email.takeIf { w == "ersatz" }) } }, Modifier.fillMaxWidth(),
                enabled = when (w) { "ersatz" -> to != null; "kommt" -> at != null; else -> true }, loading = busy,
            )
        }
    }
}

@Composable
private fun Choice(title: String, text: String, on: Boolean, onClick: () -> Unit) {
    val c = Schifta.colors
    Column(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(24.dp)).background(if (on) c.accent.copy(alpha = 0.16f) else c.fill).clickable(role = Role.RadioButton, onClick = onClick)
            .semantics { selected = on }.heightIn(min = 64.dp).padding(horizontal = 18.dp, vertical = 11.dp),
        verticalArrangement = Arrangement.Center,
    ) {
        Text(title, style = MaterialTheme.typography.titleMedium, color = c.ink)
        Text(text, style = MaterialTheme.typography.bodyMedium, color = c.soft)
    }
}

/** Ab wann die Person kommt, in Schritten von einer Viertelstunde. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun Times(value: String?, pick: (String) -> Unit) {
    val c = Schifta.colors
    val start = remember { LocalTime.now().let { now -> now.plusMinutes((15 - now.minute % 15).toLong()).withSecond(0).withNano(0) } }
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        repeat(9) { n ->
            val t = start.plusMinutes(15L * n)
            if (n == 0 || t.isAfter(start)) {
                val s = t.format(DateTimeFormatter.ofPattern("HH:mm"))
                Text(
                    s, style = MaterialTheme.typography.titleMedium, color = c.ink, textAlign = TextAlign.Center,
                    modifier = Modifier.clip(CircleShape).background(if (s == value) c.accent.copy(alpha = 0.16f) else c.fill).clickable(role = Role.RadioButton) { pick(s) }
                        .semantics { selected = s == value }.padding(horizontal = 18.dp, vertical = 11.dp),
                )
            }
        }
    }
}

/** Wer einspringen könnte, beste Wahl zuerst, mit dem Grund. */
@Composable
private fun Covers(vm: MainViewModel, item: AusfallItem, picked: CoverPerson?, pick: (CoverPerson) -> Unit) {
    val c = Schifta.colors
    var people by remember { mutableStateOf<List<CoverPerson>?>(null) }
    LaunchedEffect(item.id) { people = vm.coverChoices(item) ?: emptyList() }
    when (val list = people) {
        null -> LoadingBox()
        else -> if (list.isEmpty()) Text(stringResource(R.string.au_nobody), style = MaterialTheme.typography.bodyLarge, color = c.soft)
        else Column(Modifier.padding(top = 8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            list.take(8).forEach { p ->
                val on = p.email == picked?.email
                Row(
                    Modifier.fillMaxWidth().clip(RoundedCornerShape(22.dp)).background(if (on) c.accent.copy(alpha = 0.16f) else c.fill).clickable(role = Role.RadioButton) { pick(p) }.semantics { selected = on }.padding(12.dp),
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

/**
 * Unter der Start-Taste, wenn die eigene Schicht längst begonnen haben sollte (`LateKeys` auf dem iPhone): später kommen oder absagen, je ein
 * Tipp. Ist schon Bescheid gegeben, steht nur noch das gelbe Schild da.
 */
@Composable
fun LateKeys(vm: MainViewModel, item: AusfallItem) {
    var later by remember { mutableStateOf(false) }
    var cancel by remember { mutableStateOf(false) }
    val dark = Schifta.colors.isDark
    if (item.said) StateTag(tag(item), TagTone.YELLOW, Modifier.padding(top = 10.dp))
    else if (item.missing && item.decision == null) Row(Modifier.fillMaxWidth().padding(top = 10.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        listOf(R.string.au_i_later to { later = true }, R.string.au_i_cannot to { cancel = true }).forEach { (text, run) ->
            Box(
                Modifier.weight(1f).clip(CircleShape).background(TagTone.RED.fill(dark)).clickable(role = Role.Button, onClick = run).heightIn(min = 44.dp).padding(horizontal = 10.dp, vertical = 6.dp),
                contentAlignment = Alignment.Center,
            ) { Text(stringResource(text), style = MaterialTheme.typography.titleSmall, color = TagTone.RED.ink(dark), textAlign = TextAlign.Center) }
        }
    }
    if (later) TellSheet(stringResource(R.string.au_when_there), onDone = { later = false }) { busy, send ->
        var at by remember { mutableStateOf<String?>(null) }
        Times(at) { at = it }
        VSpace(20.dp)
        PrimaryButton(at?.let { stringResource(R.string.au_tell_at, it) } ?: stringResource(R.string.au_when), { at?.let { t -> send { vm.comeLater(item, t) } } }, enabled = at != null, loading = busy)
    }
    if (cancel) TellSheet(stringResource(R.string.au_i_cannot), onDone = { cancel = false }) { busy, send ->
        var note by rememberSaveable { mutableStateOf("") }
        if (!vm.leads) {
            Text(stringResource(R.string.au_cannot_text), style = MaterialTheme.typography.bodyLarge, color = Schifta.colors.soft)
            VSpace(14.dp)
        }
        SchiftaField(note, { note = it.take(500) }, stringResource(R.string.au_cannot_note), singleLine = false)
        VSpace(20.dp)
        PrimaryButton(stringResource(R.string.au_cannot_send), { send { vm.cancelEntry(item.id, note.trim().ifBlank { null }) } }, loading = busy)
    }
}

/** Blatt mit einer Frage: schickt ab, zeigt Fehler im Blatt und schließt sich erst, wenn es geklappt hat. */
@Composable
private fun TellSheet(title: String, onDone: () -> Unit, content: @Composable ColumnScope.(Boolean, (suspend () -> UiText?) -> Unit) -> Unit) {
    val c = Schifta.colors
    val scope = rememberCoroutineScope()
    var busy by remember { mutableStateOf(false) }
    var fail by remember { mutableStateOf<UiText?>(null) }
    SchiftaSheet(onDismiss = onDone, title = title) {
        fail?.let {
            Text(
                when (it) { is UiText.Plain -> it.text; is UiText.Res -> stringResource(it.id) },
                style = MaterialTheme.typography.bodyMedium, color = c.danger,
                modifier = Modifier.padding(bottom = 14.dp).fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(c.danger.copy(alpha = 0.1f)).padding(horizontal = 16.dp, vertical = 13.dp),
            )
        }
        content(busy) { act ->
            if (!busy) {
                busy = true
                fail = null
                scope.launch {
                    val error = act()
                    busy = false
                    if (error == null) onDone() else fail = error
                }
            }
        }
    }
}
