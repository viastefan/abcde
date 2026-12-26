package de.schifta.app.ui

import android.content.Context
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.os.SystemClock
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.isImeVisible
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.LifecycleResumeEffect
import de.schifta.app.R
import de.schifta.app.ui.components.PrimaryButton
import de.schifta.app.ui.components.QuietButton
import de.schifta.app.ui.components.SchiftaField
import de.schifta.app.ui.components.SchiftaSheet
import de.schifta.app.ui.theme.Schifta
import de.schifta.app.ui.theme.painterResource
import kotlinx.coroutines.launch
import kotlin.math.sqrt

/** Was gerade nicht ging. Leer nach dem Schütteln: dann erzählt die Person selbst. */
data class Problem(val error: UiText? = null, val place: String? = null, val retry: (() -> Unit)? = null)

/** SENT: ist bei uns. LATER: ohne Netz geschrieben, wartet auf dem Gerät. */
enum class ProblemSent { SENT, LATER }

/**
 * Problem-Pop-up (Stefan, 26.12.2026, 18:56): Startet eine Schicht nicht oder klemmt etwas, geht es von selbst auf, mit einer
 * Nachricht an uns oder einer Frage an Nello. Schütteln öffnet es überall. iPhone: ProblemSheet.swift, Web: ProblemHost.tsx.
 */
@Composable
fun ProblemSheet(vm: MainViewModel, problem: Problem, onNello: (String) -> Unit) {
    val c = Schifta.colors
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var text by rememberSaveable { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var sent by remember { mutableStateOf<ProblemSent?>(null) }
    var failed by remember { mutableStateOf<String?>(null) }
    val plain: (UiText) -> String = { t ->
        when (t) {
            is UiText.Plain -> t.text
            is UiText.Res -> context.getString(t.id)
        }
    }
    val error = problem.error?.let(plain)
    val said = text.trim()
    val ready = error != null || said.length >= 6
    SchiftaSheet(onDismiss = vm::closeProblem, title = if (sent != null) null else stringResource(if (error == null) R.string.problem_title else R.string.problem_failed)) {
        val done = sent
        if (done != null) {
            Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Icon(painterResource(R.drawable.ic_check), contentDescription = null, tint = c.accent, modifier = Modifier.size(46.dp))
                Text(stringResource(if (done == ProblemSent.SENT) R.string.problem_here else R.string.problem_noted), style = MaterialTheme.typography.headlineSmall, color = c.ink)
                Text(stringResource(if (done == ProblemSent.SENT) R.string.problem_here_text else R.string.problem_noted_text), style = MaterialTheme.typography.bodyLarge, color = c.soft)
            }
            PrimaryButton(stringResource(R.string.problem_close), vm::closeProblem, Modifier.fillMaxWidth().padding(top = 26.dp))
            return@SchiftaSheet
        }
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            if (error != null) {
                Row(
                    Modifier.fillMaxWidth().clip(RoundedCornerShape(22.dp)).background(c.danger.copy(alpha = 0.1f)).padding(start = 16.dp, end = 12.dp, top = 12.dp, bottom = 12.dp),
                    verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Text(error, style = MaterialTheme.typography.titleSmall, color = c.danger, modifier = Modifier.weight(1f))
                    problem.retry?.let { again ->
                        Text(
                            stringResource(R.string.problem_again), style = MaterialTheme.typography.titleSmall, color = c.danger, maxLines = 1,
                            modifier = Modifier.clip(CircleShape).background(c.danger.copy(alpha = 0.1f)).clickable(role = Role.Button) { vm.closeProblem(); again() }.padding(horizontal = 15.dp, vertical = 9.dp),
                        )
                    }
                }
            }
            SchiftaField(text, { text = it.take(1500) }, stringResource(if (error == null) R.string.problem_hint else R.string.problem_hint_more), singleLine = false)
            failed?.let { Text(it, style = MaterialTheme.typography.bodyMedium, color = c.danger, modifier = Modifier.padding(horizontal = 4.dp)) }
            Text(stringResource(R.string.problem_note), style = MaterialTheme.typography.bodyMedium, color = c.soft, modifier = Modifier.padding(horizontal = 4.dp))
        }
        val opening = if (said.isNotEmpty()) stringResource(R.string.problem_ask_said, said) else stringResource(if (error == null) R.string.problem_ask_app else R.string.problem_ask)
        val question = if (error == null) opening else opening + " " + stringResource(R.string.problem_ask_error, error)
        Row(Modifier.fillMaxWidth().padding(top = 18.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            QuietButton(stringResource(R.string.problem_nello), { vm.closeProblem(); onNello(question) }, Modifier.weight(1f))
            PrimaryButton(stringResource(R.string.problem_send), {
                busy = true
                failed = null
                scope.launch {
                    val (state, why) = vm.sendProblem(said, error, problem.place)
                    sent = state
                    failed = why?.let(plain)
                    busy = false
                }
            }, Modifier.weight(1f), enabled = ready && !busy, loading = busy)
        }
    }
}

/** Kräftiges Schütteln, solange die App offen ist und niemand tippt. Ohne Sensor passiert nichts. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ShakeForHelp(onShake: () -> Unit) {
    val context = LocalContext.current
    val writing by rememberUpdatedState(WindowInsets.isImeVisible)
    val act by rememberUpdatedState(onShake)
    LifecycleResumeEffect(Unit) {
        val manager = context.getSystemService(Context.SENSOR_SERVICE) as? SensorManager
        val sensor = manager?.getDefaultSensor(Sensor.TYPE_ACCELEROMETER)
        val listener = object : SensorEventListener {
            private val hits = ArrayDeque<Long>()
            override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) = Unit
            override fun onSensorChanged(e: SensorEvent) {
                val g = sqrt(e.values[0] * e.values[0] + e.values[1] * e.values[1] + e.values[2] * e.values[2]) / SensorManager.GRAVITY_EARTH
                if (g < 2.6f) return
                val now = SystemClock.elapsedRealtime()
                if (hits.isNotEmpty() && now - hits.last() < 90) return
                hits.addLast(now)
                while (now - hits.first() > 1100) hits.removeFirst()
                if (hits.size < 4) return
                hits.clear()
                if (!writing) act()
            }
        }
        if (sensor != null) manager?.registerListener(listener, sensor, SensorManager.SENSOR_DELAY_UI)
        onPauseOrDispose { manager?.unregisterListener(listener) }
    }
}
