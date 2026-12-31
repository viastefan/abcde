package de.schifta.app.ui.aven

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import de.schifta.app.R
import de.schifta.app.core.Fmt
import de.schifta.app.core.ScheduleEntry
import de.schifta.app.core.ServerClock
import de.schifta.app.core.Shift
import de.schifta.app.core.ShiftWish
import de.schifta.app.ui.Intents
import de.schifta.app.ui.MainViewModel
import de.schifta.app.ui.components.NameLine
import de.schifta.app.ui.components.PauseGlyph
import de.schifta.app.ui.components.PrimaryButton
import de.schifta.app.ui.components.StopGlyph
import de.schifta.app.ui.components.TextKey
import de.schifta.app.ui.home.SiteThumb
import de.schifta.app.ui.home.StopSheet
import de.schifta.app.ui.home.briefSpan
import de.schifta.app.ui.home.rememberLocationGate
import de.schifta.app.ui.theme.LiveGreen
import de.schifta.app.ui.theme.Schifta
import de.schifta.app.ui.theme.cardGround
import de.schifta.app.ui.theme.painterResource
import kotlinx.coroutines.delay

/** Was Nello zur Karte sagt: ein Text der App, je nachdem, ob gerade eine Schicht läuft. */
fun ShiftWish.words(runs: Boolean): Int = when (kind) {
    "start" -> if (runs) R.string.nello_s_runs else if (site == null) R.string.nello_s_where else R.string.nello_s_ready
    "pause" -> if (runs) R.string.nello_s_pause else R.string.nello_s_none
    "resume" -> if (runs) R.string.nello_s_resume else R.string.nello_s_none
    else -> if (runs) R.string.nello_s_end else R.string.nello_s_none
}

/**
 * Die eigene Schicht im Gespräch, wie `NelloShiftCard` auf dem iPhone: starten, Pause, weiter, beenden. Nichts davon geschieht von selbst,
 * der Start fragt wie auf „Heute" noch einmal nach und geht durch dieselbe Standort-Frage.
 */
@Composable
fun NelloShiftCard(vm: MainViewModel, wish: ShiftWish) {
    val shifts by vm.shifts.data.collectAsStateWithLifecycle()
    val company by vm.company.data.collectAsStateWithLifecycle()
    val schedule by vm.schedule.data.collectAsStateWithLifecycle()
    val busy by vm.shiftBusy.collectAsStateWithLifecycle()
    val gate = rememberLocationGate(vm)
    val active = shifts?.firstOrNull { it.isActive }
    var chosen by rememberSaveable { mutableStateOf<String?>(null) }
    var asking by rememberSaveable { mutableStateOf(false) }
    var blocked by remember { mutableStateOf(false) }
    var stopping by rememberSaveable { mutableStateOf(false) }
    /** Hier beendet: danach steht „Fertig nach …" da. */
    var ended by rememberSaveable { mutableStateOf<String?>(null) }
    LaunchedEffect(Unit) { vm.shifts.refresh() }

    val today = schedule.orEmpty().filter { it.date == wish.day }
    val names = company?.company?.sites.orEmpty().map { it.name }.filter { it.isNotBlank() }
    val site = chosen ?: wish.site
    val over = shifts?.firstOrNull { it.id == ended && !it.isActive }

    when {
        active != null -> Running(
            active, busy, endFirst = wish.kind == "end",
            onPause = { if (active.isPaused) vm.resumeShift(active.id) else vm.pauseShift(active.id) },
            onStop = { stopping = true },
        )
        over != null -> Done(over)
        wish.kind != "start" -> Unit
        site == null -> Choices((today.map { it.place }.filter { it.isNotEmpty() } + names).distinct().take(6), today) { chosen = it }
        else -> Column(Modifier.fillMaxWidth().cardGround(RoundedCornerShape(26.dp)).padding(16.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
            Head(site, planLine(today, site))
            PrimaryButton(stringResource(R.string.start_shift), { asking = true }, loading = busy)
        }
    }

    if (asking && site != null) AlertDialog(
        onDismissRequest = { asking = false }, containerColor = Schifta.colors.card,
        title = { Text(stringResource(R.string.start_confirm_title), color = Schifta.colors.ink) },
        text = { Text(stringResource(R.string.start_confirm_message, site), color = Schifta.colors.soft) },
        confirmButton = {
            TextKey(stringResource(R.string.start_confirm_go), {
                asking = false
                gate.runForStart(required = company?.company?.mustLocate == true, blocked = { blocked = true }) { withLocation -> vm.startShift(site, withLocation) }
            }, color = Schifta.colors.accent)
        },
        dismissButton = { TextKey(stringResource(R.string.cancel), { asking = false }) },
    )
    // Standort-Pflicht der Firma nicht erfüllt: Hinweis mit Weg in die Einstellungen der App, wie auf „Heute".
    if (blocked) {
        val context = LocalContext.current
        AlertDialog(
            onDismissRequest = { blocked = false }, containerColor = Schifta.colors.card,
            title = { Text(stringResource(R.string.location_required_title), color = Schifta.colors.ink) },
            text = { Text(stringResource(R.string.nello_s_locate), color = Schifta.colors.soft) },
            confirmButton = {
                TextKey(stringResource(R.string.location_required_open), {
                    blocked = false
                    Intents.openAppSettings(context)
                }, color = Schifta.colors.accent)
            },
            dismissButton = { TextKey(stringResource(R.string.cancel), { blocked = false }) },
        )
    }
    if (stopping && active != null) StopSheet(
        shift = active, planned = null, onDismiss = { stopping = false },
        onConfirm = { condition, note, early ->
            stopping = false
            ended = active.id
            gate.run { withLocation -> vm.stopShift(active.id, withLocation, condition, note, early) }
        },
    )
}

@Composable
private fun planLine(today: List<ScheduleEntry>, name: String): String {
    val e = today.firstOrNull { it.place.equals(name, ignoreCase = true) } ?: return stringResource(R.string.nello_s_free)
    return stringResource(R.string.nello_s_planned, listOfNotNull(e.startTime, e.endTime?.takeIf { it.isNotBlank() }).joinToString("–"))
}

@Composable
private fun Head(name: String, line: String, modifier: Modifier = Modifier) {
    val c = Schifta.colors
    Row(modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp)) {
        SiteThumb(name, size = 52.dp)
        Column(Modifier.weight(1f)) {
            NameLine(name, MaterialTheme.typography.titleMedium.copy(fontSize = 18.sp), c.ink)
            Text(line, style = MaterialTheme.typography.bodyMedium, color = c.soft)
        }
    }
}

/** Mehrere Objekte und keines genannt: antippen genügt. */
@Composable
private fun Choices(names: List<String>, today: List<ScheduleEntry>, pick: (String) -> Unit) {
    if (names.isEmpty()) return
    Column(Modifier.fillMaxWidth().cardGround(RoundedCornerShape(26.dp)).padding(8.dp)) {
        names.forEach { n -> Head(n, planLine(today, n), Modifier.clip(RoundedCornerShape(20.dp)).clickable(role = Role.Button) { pick(n) }.padding(horizontal = 8.dp, vertical = 7.dp)) }
    }
}

@Composable
private fun Running(s: Shift, busy: Boolean, endFirst: Boolean, onPause: () -> Unit, onStop: () -> Unit) {
    val c = Schifta.colors
    var now by remember { mutableLongStateOf(ServerClock.now()) }
    // Nur die Anzeige läuft mit, der Server wird dafür nicht gefragt.
    LaunchedEffect(s.id, s.status) {
        while (true) {
            now = ServerClock.now()
            delay(1000)
        }
    }
    Column(Modifier.fillMaxWidth().cardGround(RoundedCornerShape(26.dp)).padding(16.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        Head(s.label?.takeIf { it.isNotBlank() } ?: stringResource(R.string.my_shift), if (s.isPaused) stringResource(R.string.pause) else stringResource(R.string.nello_s_since, Fmt.time(s.startAt)))
        Text(Fmt.clock(s.netMs(now)), style = MaterialTheme.typography.displayMedium.copy(fontFeatureSettings = "tnum"), color = if (s.isPaused) c.soft else c.ink, maxLines = 1)
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Key(stringResource(if (s.isPaused) R.string.resume else R.string.pause), !endFirst, busy, Modifier.weight(1f), onPause) {
                if (s.isPaused) Icon(painterResource(R.drawable.ic_go), contentDescription = null, tint = c.ink, modifier = Modifier.size(18.dp)) else PauseGlyph(c.ink, size = 16.dp)
            }
            Key(stringResource(R.string.end_shift), endFirst, busy, Modifier.weight(1f), onStop) { StopGlyph(c.ink, size = 14.dp) }
        }
    }
}

/** Zwei gleich breite, ruhige Tasten; die naheliegende ist leise getönt. */
@Composable
private fun Key(text: String, main: Boolean, busy: Boolean, modifier: Modifier, onClick: () -> Unit, mark: @Composable () -> Unit) {
    val c = Schifta.colors
    Row(
        modifier.clip(CircleShape).background(if (main) c.buttonBg.copy(alpha = 0.16f) else c.fill).clickable(enabled = !busy, role = Role.Button, onClick = onClick).heightIn(min = 46.dp).padding(horizontal = 14.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(9.dp, Alignment.CenterHorizontally),
    ) {
        if (busy && main) CircularProgressIndicator(Modifier.size(18.dp), color = c.ink, strokeWidth = 2.dp) else mark()
        Text(text, style = MaterialTheme.typography.titleMedium, color = c.ink, maxLines = 1)
    }
}

@Composable
private fun Done(s: Shift) {
    val c = Schifta.colors
    Row(Modifier.fillMaxWidth().cardGround(RoundedCornerShape(24.dp)).padding(18.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Box(contentAlignment = Alignment.Center) { Icon(painterResource(R.drawable.ic_check), contentDescription = null, tint = if (c.isDark) Color(0xFF8FE3A8) else LiveGreen, modifier = Modifier.size(22.dp)) }
        Text(stringResource(R.string.nello_s_done, briefSpan((s.netMs() / 60_000L).toInt())), style = MaterialTheme.typography.titleMedium, color = c.ink)
    }
}
