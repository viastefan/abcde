package de.schifta.app.ui.times

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import de.schifta.app.R
import de.schifta.app.core.Fmt
import de.schifta.app.ui.theme.Schifta
import java.time.LocalDate
import java.util.Locale
import kotlin.math.ceil
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.roundToInt

/**
 * Der Monat als Punkte-Diagramm wie `DotDays` auf dem iPhone (Stefan, 26.12.2026, 22:30): je Tag eine Spalte, jeder Punkt ein Stück
 * Arbeitszeit. Antippen wählt einen Tag, seitlich ziehen einen Zeitraum; darunter steht, wie viele Stunden das sind.
 */
@Composable
fun DotDays(from: LocalDate, hours: Map<Int, Float>, locale: Locale, modifier: Modifier = Modifier) {
    val c = Schifta.colors
    val days = from.lengthOfMonth()
    val top = max(2f, hours.values.maxOrNull() ?: 0f)
    val step = listOf(0.25f, 0.5f, 1f, 2f).firstOrNull { ceil(top / it) <= 10f } ?: 3f
    var picked by remember(from) { mutableStateOf<IntRange?>(null) }
    val age = remember(from) { Animatable(0f) }
    LaunchedEffect(from) { age.animateTo(1.5f, tween(1500, easing = LinearEasing)) }
    Column(modifier) {
        Canvas(
            Modifier.fillMaxWidth().height(104.dp)
                .pointerInput(from) {
                    detectTapGestures { p ->
                        val d = (p.x / (size.width / days.toFloat())).toInt().coerceIn(0, days - 1) + 1
                        picked = if (picked == d..d) null else d..d
                    }
                }
                .pointerInput(from) {
                    var anchor = 1
                    detectHorizontalDragGestures(onDragStart = { p -> anchor = (p.x / (size.width / days.toFloat())).toInt().coerceIn(0, days - 1) + 1 }) { change, _ ->
                        change.consume()
                        val d = (change.position.x / (size.width / days.toFloat())).toInt().coerceIn(0, days - 1) + 1
                        picked = min(anchor, d)..max(anchor, d)
                    }
                },
        ) {
            val pitch = size.width / days
            val r = pitch * 0.37f
            for (d in 1..days) {
                val h = hours[d] ?: 0f
                val on = picked?.contains(d) ?: true
                val tone = if (h <= 0f) c.ink.copy(alpha = if (on && picked != null) 0.16f else 0.07f) else if (on) c.accent else c.ink.copy(alpha = 0.16f)
                val n = if (h > 0f) max(1, (h / step).roundToInt()) else 1
                for (row in 0 until n) {
                    // Die Punkte fallen nacheinander an ihren Platz, unten zuerst.
                    val k = ((age.value - d * 0.012f - row * 0.05f) / 0.5f).coerceIn(0f, 1f)
                    val e = 1 - (1 - k).pow(3)
                    if (h > 0f && e <= 0f) continue
                    val rise = if (h > 0f) (1 - e) * 26.dp.toPx() else 0f
                    drawCircle(tone, r, Offset(pitch * (d - 0.5f), size.height - r - row * pitch - rise), alpha = if (h > 0f) e else 1f)
                }
            }
        }
        Row(Modifier.padding(top = 10.dp).fillMaxWidth().height(28.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            val style = MaterialTheme.typography.bodyMedium
            val p = picked
            if (p == null) {
                Box(Modifier.size(7.dp).clip(CircleShape).background(c.accent))
                Text(
                    when {
                        step < 1f -> stringResource(R.string.dots_min, (step * 60).toInt())
                        step == 1f -> stringResource(R.string.dots_hour)
                        else -> stringResource(R.string.dots_hours, step.toInt())
                    },
                    style = style, color = c.soft, maxLines = 1,
                )
            } else {
                val minutes = (p.sumOf { (hours[it] ?: 0f).toDouble() } * 60).roundToInt()
                val a = Fmt.dayShort(from.withDayOfMonth(p.first), locale)
                Text(if (p.first == p.last) a else a + " – " + Fmt.dayShort(from.withDayOfMonth(p.last), locale), style = style, color = c.soft, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                Text(Fmt.duration(minutes * 60_000L), style = MaterialTheme.typography.titleSmall, color = c.ink, maxLines = 1)
                Box(Modifier.size(28.dp).clip(CircleShape).background(c.ink.copy(alpha = 0.06f)).clickable(role = Role.Button) { picked = null }, contentAlignment = Alignment.Center) {
                    Icon(Icons.Filled.Close, contentDescription = stringResource(R.string.dots_clear), tint = c.soft, modifier = Modifier.size(15.dp))
                }
            }
        }
    }
}
