package de.schifta.app.ui.home

import android.content.Intent
import android.provider.Settings
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.repeatOnLifecycle
import de.schifta.app.R
import de.schifta.app.core.FarStart
import de.schifta.app.ui.Intents
import de.schifta.app.ui.MainViewModel
import de.schifta.app.ui.UiText
import de.schifta.app.ui.components.PrimaryButton
import de.schifta.app.ui.components.QuietButton
import de.schifta.app.ui.components.SchiftaSheet
import de.schifta.app.ui.components.TextKey
import de.schifta.app.ui.components.VSpace
import de.schifta.app.ui.theme.Schifta
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.util.Locale

/**
 * „Du bist nicht am Objekt. Was ist los?" (Stefan, 29.12.2026). Der Server startet die Schicht nur am Objekt
 * (lib/startgate). Dieses Blatt fragt mit fertigen Antworten nach und zeigt je Antwort genau einen Weg: warten,
 * Punkt richtigstellen, Leitung fragen oder ein anderes Objekt wählen. Gestartet wird immer mit einem Tipp.
 * Web: FarStart.tsx, iPhone: FarStartSheet.swift.
 */
private enum class Why(val id: String, val label: Int) {
    UNTERWEGS("unterwegs", R.string.far_a_way),
    PUNKT("punkt", R.string.far_a_pin),
    WOANDERS("woanders", R.string.far_a_else),
    OBJEKT("objekt", R.string.far_a_site),
}
private enum class Stage { ASK, WORK, ASKED, FREE, NO, PINNED }

fun farText(m: Double): String =
    if (m < 950) "${maxOf(10, (Math.round(m / 10) * 10).toInt())} m"
    else String.format(Locale.getDefault(), if (m < 9950) "%.1f km" else "%.0f km", m / 1000)

@Composable
fun FarStartSheet(vm: MainViewModel, info: FarStart, onPickSite: () -> Unit) {
    val c = Schifta.colors
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val busy by vm.shiftBusy.collectAsStateWithLifecycle()
    var why by remember(info) { mutableStateOf<Why?>(null) }
    var note by remember(info) { mutableStateOf("") }
    var stage by remember(info) { mutableStateOf(Stage.ASK) }
    var fail by remember(info) { mutableStateOf<UiText?>(null) }
    var who by remember(info) { mutableStateOf("") }
    val working = busy || stage == Stage.WORK
    val settled = stage == Stage.ASKED || stage == Stage.FREE || stage == Stage.NO || stage == Stage.PINNED

    suspend fun look() {
        val m = vm.releaseFor(info.place) ?: return
        who = m.byName.orEmpty()
        Why.entries.firstOrNull { it.id == m.why }?.let { why = it }
        stage = when (m.status) { "frei" -> Stage.FREE; "nein" -> Stage.NO; else -> Stage.ASKED }
    }
    // Liegt von vorhin schon eine Bitte bei der Leitung, steht ihr Stand gleich da.
    LaunchedEffect(info) { if (info.reason == "too-far" && !info.lead) look() }
    // Solange die Bitte offen ist, alle 8 Sekunden nachsehen.
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    LaunchedEffect(stage) {
        // Nur bei offener App: liegt sie im Hintergrund, meldet sich die Antwort als Mitteilung.
        if (stage == Stage.ASKED) lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) {
            while (stage == Stage.ASKED) {
                delay(8000)
                look()
            }
        }
    }
    val company by vm.company.data.collectAsStateWithLifecycle()
    val target = company?.company?.sites.orEmpty().firstOrNull { it.name.trim().equals(info.place.trim(), ignoreCase = true) }
    fun start(far: Pair<String, String?>? = null) = vm.startShift(info.label.ifBlank { null }, withLocation = true, far = far)

    if (info.reason == "need-location") {
        SchiftaSheet(onDismiss = vm::closeFarStart, title = stringResource(R.string.far_loc_title)) {
            // Nach der Rückkehr aus den Einstellungen neu lesen, ob es jetzt geht.
            var tick by remember { mutableIntStateOf(0) }
            LifecycleResumeEffect(Unit) {
                tick++
                onPauseOrDispose { }
            }
            val allowed = remember(tick) { vm.location.hasPermission() }
            val running = remember(tick) { vm.location.isOn() }
            Text(stringResource(if (allowed && !running) R.string.loc_phone_dark else R.string.loc_need_sub), style = MaterialTheme.typography.bodyLarge, color = c.soft)
            VSpace(20.dp)
            when {
                !allowed -> PrimaryButton(stringResource(R.string.far_open_settings), onClick = { Intents.openAppSettings(context) })
                !running -> PrimaryButton(stringResource(R.string.far_open_settings), onClick = { runCatching { context.startActivity(Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS)) } })
                else -> PrimaryButton(stringResource(R.string.far_again), onClick = { start() }, loading = working)
            }
        }
        return
    }

    SchiftaSheet(
        onDismiss = vm::closeFarStart,
        title = when {
            stage == Stage.FREE || stage == Stage.PINNED -> stringResource(R.string.far_t_go)
            stage == Stage.ASKED -> stringResource(R.string.far_t_wait)
            (info.limitM ?: 1000.0) < 1000 -> stringResource(R.string.far_title_near)
            else -> stringResource(R.string.far_title)
        },
    ) {
        // Der Weg: du, die Strecke, das Objekt.
        Row(
            Modifier.fillMaxWidth().clip(RoundedCornerShape(18.dp)).background(c.fill).padding(horizontal = 16.dp, vertical = 14.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Box(Modifier.size(12.dp).clip(CircleShape).background(c.ink))
            Text(stringResource(R.string.far_you), style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold, color = c.ink)
            Box(Modifier.weight(1f), contentAlignment = Alignment.Center) {
                Text(
                    farText(info.distanceM ?: 0.0),
                    style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold, color = c.paper,
                    modifier = Modifier.clip(CircleShape).background(c.ink).padding(horizontal = 10.dp, vertical = 3.dp),
                )
            }
            Box(Modifier.size(12.dp).clip(RoundedCornerShape(4.dp)).background(c.buttonBg))
            Text(info.place, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f, fill = false))
        }
        VSpace(14.dp)
        if (why == null && !settled) {
            // Wo das Objekt liegt und wie man hinkommt, solange noch keine Antwort gewählt ist.
            if (target != null) {
                SitePlace(info.place, target, picture = false)
                VSpace(14.dp)
            }
            Text(stringResource(R.string.far_ask), style = MaterialTheme.typography.bodyLarge, color = c.soft)
            VSpace(12.dp)
        }

        // Nach der Wahl bleibt nur die gewählte Antwort stehen: ein Tipp darauf zeigt wieder alle.
        if (!settled) {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Why.entries.filter { why == null || it == why }.forEach { a ->
                    val on = why == a
                    Row(
                        Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(18.dp))
                            .background(if (on) c.buttonBg.copy(alpha = 0.14f) else c.fill)
                            .clickable(enabled = !working, role = Role.RadioButton) { fail = null; why = if (on) null else a }
                            .semantics { selected = on }
                            .defaultMinSize(minHeight = 52.dp)
                            .padding(horizontal = 16.dp, vertical = 8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        Box(Modifier.size(22.dp).clip(CircleShape).border(if (on) 7.dp else 2.dp, if (on) c.buttonBg else c.ink.copy(alpha = 0.26f), CircleShape))
                        Text(stringResource(a.label), style = MaterialTheme.typography.bodyLarge, fontWeight = if (on) FontWeight.SemiBold else FontWeight.Medium, color = if (on) c.buttonBg else c.ink, modifier = Modifier.weight(1f))
                        if (on) Text(stringResource(R.string.far_change), style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold, color = c.buttonBg)
                    }
                }
            }
        }

        AnimatedVisibility(why == Why.WOANDERS && !settled) {
            Box(Modifier.padding(top = 8.dp).fillMaxWidth().clip(RoundedCornerShape(18.dp)).background(c.fill).padding(horizontal = 16.dp, vertical = 14.dp)) {
                if (note.isEmpty()) Text(stringResource(R.string.far_note), style = MaterialTheme.typography.bodyLarge, color = c.faint)
                BasicTextField(
                    value = note, onValueChange = { note = it.take(200) },
                    textStyle = MaterialTheme.typography.bodyLarge.copy(color = c.ink), cursorBrush = SolidColor(c.buttonBg),
                    minLines = 2, maxLines = 8, modifier = Modifier.fillMaxWidth(),
                )
            }
        }

        val lead = who.ifBlank { stringResource(R.string.far_lead) }
        val hint = when (stage) {
            Stage.ASKED -> stringResource(R.string.far_s_asked)
            Stage.FREE -> stringResource(R.string.far_s_free, lead)
            Stage.NO -> stringResource(R.string.far_s_no, lead)
            Stage.PINNED -> stringResource(R.string.far_s_pinned, info.place)
            else -> when (why) {
                Why.UNTERWEGS -> stringResource(R.string.far_h_way)
                Why.OBJEKT -> stringResource(R.string.far_h_site)
                Why.PUNKT -> stringResource(if (info.lead) R.string.far_h_pin_lead else R.string.far_h_pin, info.place)
                Why.WOANDERS -> stringResource(if (info.lead) R.string.far_h_else_lead else R.string.far_h_else)
                null -> null
            }
        }
        if (hint != null) {
            VSpace(14.dp)
            Text(hint, style = MaterialTheme.typography.bodyLarge, color = if (stage == Stage.FREE || stage == Stage.PINNED) c.buttonBg else c.soft)
        }
        fail?.let {
            VSpace(12.dp)
            Text(
                when (it) { is UiText.Plain -> it.text; is UiText.Res -> stringResource(it.id) },
                style = MaterialTheme.typography.bodyMedium, color = c.danger,
                modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(c.danger.copy(alpha = 0.1f)).padding(horizontal = 16.dp, vertical = 13.dp),
            )
        }

        VSpace(18.dp)
        when {
            stage == Stage.FREE || stage == Stage.PINNED -> PrimaryButton(stringResource(R.string.start_shift), onClick = { start() }, loading = working)
            stage == Stage.ASKED -> TextKey(stringResource(R.string.far_ok), onClick = vm::closeFarStart, modifier = Modifier.fillMaxWidth())
            stage == Stage.NO || why == Why.UNTERWEGS -> PrimaryButton(stringResource(R.string.far_ok), onClick = vm::closeFarStart)
            why == Why.OBJEKT -> PrimaryButton(stringResource(R.string.far_other), onClick = { vm.closeFarStart(); onPickSite() })
            why == Why.PUNKT -> PrimaryButton(stringResource(if (info.lead) R.string.far_pin else R.string.far_ask_lead), loading = working, onClick = {
                stage = Stage.WORK; fail = null
                scope.launch {
                    val error = if (info.lead) vm.pinSiteHere(info.place) else vm.askRelease(info.place, "punkt", null)
                    fail = error
                    stage = if (error != null) Stage.ASK else if (info.lead) Stage.PINNED else Stage.ASKED
                }
            })
            why == Why.WOANDERS -> PrimaryButton(stringResource(if (info.lead) R.string.far_start_why else R.string.far_ask_lead), loading = working, onClick = {
                if (info.lead) start("woanders" to note.trim().ifBlank { null })
                else {
                    stage = Stage.WORK; fail = null
                    scope.launch {
                        val error = vm.askRelease(info.place, "woanders", note.trim().ifBlank { null })
                        fail = error
                        stage = if (error != null) Stage.ASK else Stage.ASKED
                    }
                }
            })
            // Auch ohne gewählte Antwort steht eine Taste da (Stefan, 31.12.2026, 01:02): misst frisch und versucht den Start noch einmal.
            else -> QuietButton(stringResource(R.string.far_retry), onClick = { start() }, modifier = Modifier.fillMaxWidth(), enabled = !working)
        }
    }
}

/** „Start erst nach Unterschrift" (Schalter der Firma): ein Satz und der Weg zum Vertrag, wie `SignFirstSheet` auf dem iPhone. */
@Composable
fun SignFirstSheet(onOpen: () -> Unit, onDismiss: () -> Unit) {
    SchiftaSheet(onDismiss = onDismiss, title = stringResource(R.string.sign_title)) {
        Text(stringResource(R.string.sign_text), style = MaterialTheme.typography.bodyLarge, color = Schifta.colors.soft)
        VSpace(20.dp)
        PrimaryButton(stringResource(R.string.sign_open), onClick = { onDismiss(); onOpen() })
    }
}
