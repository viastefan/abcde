package de.schifta.app.ui.home

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import de.schifta.app.R
import de.schifta.app.core.Fmt
import de.schifta.app.core.ScheduleEntry
import de.schifta.app.core.ServerClock
import de.schifta.app.core.Shift
import de.schifta.app.ui.components.PauseGlyph
import de.schifta.app.ui.components.StopGlyph
import de.schifta.app.ui.components.StopRed
import de.schifta.app.ui.components.isCalm
import de.schifta.app.ui.theme.LiveGreen
import de.schifta.app.ui.theme.Schifta
import kotlinx.coroutines.delay
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import kotlin.math.PI
import kotlin.math.sin

// Die modulare Taste der Schichtkarte, gebaut wie `LiveKey` auf dem iPhone (Stefan, 27.12.2026, 01:02: „alles auf Android wie iOS").

private val Ink = Color(0xFF141414)
private val DeepBlue = Color(0xFF1F7AF0)

/** Grund der einen blauen Taste: eine ruhige, glatte Fläche, kein Verlauf und kein Lichtfleck (Stefan, 30.12.2026, 20:47: „das Blau sieht auch Kacke aus"). */
@Composable
fun Modifier.startGround(shape: Shape): Modifier = clip(shape).background(Schifta.colors.buttonBg)

/** Ein Licht, das langsam um die Starttaste läuft: „bereit" (wie `RunLine` auf dem iPhone). Läuft die Schicht, trägt nur die Karte einen Rand. */
@Composable
private fun Modifier.runLine(tone: Color, radius: Dp): Modifier {
    val calm = isCalm()
    val run = rememberInfiniteTransition(label = "licht")
    val turn by run.animateFloat(0f, 1f, infiniteRepeatable(tween(5_000, easing = LinearEasing)), label = "lauf")
    return drawWithContent {
        drawContent()
        val shift = if (calm) 0.1f else turn
        // Zwei helle Stellen gegenüber, dazwischen fast nichts.
        val colors = List(25) { i ->
            val at = (((i / 24f) - shift) % 1f + 1f) % 1f
            val glow = maxOf(1f - kotlin.math.abs(at - 0.2f) / 0.25f, 0.85f * (1f - kotlin.math.abs(at - 0.75f) / 0.22f), 0f)
            tone.copy(alpha = 0.1f + 0.9f * glow)
        }
        val wide = 2.5.dp.toPx()
        drawRoundRect(
            Brush.sweepGradient(colors, center), topLeft = Offset(wide / 2, wide / 2), size = Size(size.width - wide, size.height - wide),
            cornerRadius = CornerRadius(radius.toPx() - wide / 2), style = Stroke(wide),
        )
    }
}

/** Datums-Kachel: klein der Wochentag, darunter groß der Tag. In der Schichtkarte und in „Als Nächstes" dieselbe. */
@Composable
fun DayTile(date: LocalDate, size: Dp = 50.dp, ground: Color = Schifta.colors.fill, onBlue: Boolean = false) {
    val c = Schifta.colors
    val week = date.format(DateTimeFormatter.ofPattern("EEE", appLocale())).removeSuffix(".")
    Column(
        Modifier.size(size).clip(RoundedCornerShape(size * 0.33f)).background(ground),
        horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center,
    ) {
        Text(week, style = MaterialTheme.typography.bodySmall.copy(lineHeight = 15.sp), color = if (onBlue) Color(0xFF666666) else c.soft, maxLines = 1)
        Text(date.dayOfMonth.toString(), style = MaterialTheme.typography.titleLarge.copy(lineHeight = 22.sp, fontFeatureSettings = "tnum"), color = if (onBlue) Ink else c.ink, maxLines = 1)
    }
}

/** Vier Balken, die leise schwingen: hier läuft etwas. */
@Composable
fun LiveBars(color: Color, height: Dp = 18.dp) {
    val calm = isCalm()
    val run = rememberInfiniteTransition(label = "balken")
    val at by run.animateFloat(0f, 1f, infiniteRepeatable(tween(2_400, easing = LinearEasing)), label = "lauf")
    Canvas(Modifier.size(width = height * 1.34f, height = height)) {
        val w = size.height * 0.2f
        repeat(4) { i ->
            val wave = 0.5 + 0.5 * sin(2 * PI * at * (if (i % 2 == 0) 1 else 2) + i * 1.3)
            val h = size.height * (if (calm) 0.7f else (0.35f + 0.65f * wave.toFloat()))
            drawRoundRect(color, topLeft = Offset(i * size.height * 0.38f, (size.height - h) / 2), size = Size(w, h), cornerRadius = CornerRadius(w / 2))
        }
    }
}

/** 210 → „3:30 Std.", 120 → „2 Std.", 45 → „45 Min." */
@Composable
fun briefSpan(minutes: Int): String =
    if (minutes < 60) stringResource(R.string.span_m, minutes)
    else stringResource(R.string.span_brief, if (minutes % 60 == 0) "${minutes / 60}" else String.format(java.util.Locale.ROOT, "%d:%02d", minutes / 60, minutes % 60))

/** Uhr, die jede Sekunde weitergeht. */
@Composable
internal fun tick(key: Any?): Long {
    var now by remember { mutableLongStateOf(ServerClock.now()) }
    LaunchedEffect(key) {
        while (true) {
            now = ServerClock.now()
            // Genau auf die volle Sekunde: die Uhr in der Taste soll stimmen.
            delay(1000 - now % 1000)
        }
    }
    return now
}

/** Vor der Schicht: links der Tag, daneben „Schicht starten", darunter leise, was gerade zählt. */
@Composable
fun StartKey(entry: ScheduleEntry?, busy: Boolean, onStart: () -> Unit) {
    val c = Schifta.colors
    val now = tick(entry?.id)
    val at = java.time.Instant.ofEpochMilli(now).atZone(ZoneId.systemDefault())
    val clock = hourMinute(at.hour, at.minute)
    val day = entry?.let { Fmt.parseDay(it.date) } ?: Fmt.today()
    val title = stringResource(R.string.start_shift)
    val begin = remember(entry?.id, entry?.date, entry?.startTime) {
        entry?.let { e -> runCatching { LocalDate.parse(e.date).atTime(LocalTime.parse(e.startTime)).atZone(ZoneId.systemDefault()).toInstant().toEpochMilli() }.getOrNull() }
    }
    val total = entry?.let { minutesBetween(it.startTime, it.endTime) }
    val left = begin?.minus(now)
    val sub = when {
        left == null || entry?.date != Fmt.dayKey(Fmt.today()) -> ""
        left in 1..(12 * 3_600_000L) -> stringResource(R.string.starts_in, Fmt.clock(left))
        left <= -60_000L && total != null && -left < total * 60_000L -> stringResource(R.string.planned_ago, briefSpan((-left / 60_000L).toInt()))
        else -> ""
    }
    Row(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(24.dp)).background(c.fill).runLine(c.buttonBg, 24.dp).clickable(enabled = !busy, role = Role.Button, onClick = onStart)
            .clearAndSetSemantics {
                contentDescription = title
                stateDescription = if (sub.isEmpty()) clock else "$clock, $sub"
                role = Role.Button
                onClick(title) { onStart(); true }
            }
            .heightIn(min = 66.dp).padding(8.dp).padding(end = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        DayTile(day, ground = if (c.isDark) Color(0xFF22252A) else Color.White)
        Spacer(Modifier.width(14.dp))
        Column(Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.titleMedium.copy(fontSize = 18.sp, lineHeight = 23.sp), color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
            if (sub.isNotEmpty()) Text(sub, style = MaterialTheme.typography.bodySmall.copy(fontFeatureSettings = "tnum"), color = c.soft, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        // Die Kapsel sagt, was der Tipp tut: Start um genau diese Uhrzeit (Stefan, 31.12.2026, 18:20). Der Doppelpunkt atmet im Sekundentakt.
        Row(
            Modifier.clip(CircleShape).background(if (c.isDark) Color(0xFF22252A) else Color.White).heightIn(min = 42.dp).padding(start = 9.dp, end = 14.dp),
            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            if (busy) CircularProgressIndicator(Modifier.padding(horizontal = 2.dp).size(18.dp), color = c.buttonBg, strokeWidth = 2.dp)
            else Icon(Icons.Filled.PlayArrow, contentDescription = null, tint = c.buttonBg, modifier = Modifier.size(22.dp))
            val digits = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold, fontFeatureSettings = "tnum")
            Row {
                Text(two(at.hour), style = digits, color = c.ink, maxLines = 1)
                Text(":", style = digits, color = c.ink.copy(alpha = if (at.second % 2 == 0) 1f else 0.4f), maxLines = 1)
                Text(two(at.minute), style = digits, color = c.ink, maxLines = 1)
            }
        }
    }
}

/** Läuft die Schicht: links rund die Pause, daneben die Uhr mit „Beenden". In der Pause wird die Taste blau und führt weiter. */
@Composable
fun RunningKeys(shift: Shift, busy: Boolean, onPause: () -> Unit, onResume: () -> Unit, onStop: () -> Unit) {
    val c = Schifta.colors
    val now = tick(shift.id + shift.status)
    if (!shift.isPaused) {
        val pause = stringResource(R.string.pause)
        val stop = stringResource(R.string.end_shift)
        val since = stringResource(R.string.since_clock, Fmt.time(shift.startAt))
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(
                Modifier.size(60.dp).clip(CircleShape).background(c.fill).clickable(enabled = !busy, role = Role.Button, onClick = onPause)
                    .clearAndSetSemantics {
                        contentDescription = pause
                        role = Role.Button
                        onClick(pause) { onPause(); true }
                    },
                contentAlignment = Alignment.Center,
            ) { PauseGlyph(c.ink, size = 20.dp) }
            Row(
                Modifier.weight(1f).clip(CircleShape).background(c.fill).clickable(enabled = !busy, role = Role.Button, onClick = onStop)
                    .clearAndSetSemantics {
                        contentDescription = stop
                        stateDescription = since
                        role = Role.Button
                        onClick(stop) { onStop(); true }
                    }
                    .heightIn(min = 60.dp).padding(start = 16.dp, end = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                LiveBars(LiveGreen)
                Spacer(Modifier.width(11.dp))
                KeyClock(Fmt.clock(shift.netMs(now)), since, c.ink, Modifier.weight(1f))
                KeyCap(stop, StopRed, Color.White, busy)
            }
        }
    } else {
        val go = stringResource(R.string.resume)
        val stop = stringResource(R.string.end_shift)
        val since = stringResource(R.string.since_clock, Fmt.time(shift.openBreakStart))
        val rested = (now - (Fmt.millis(shift.openBreakStart) ?: now)).coerceAtLeast(0)
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(
                Modifier.fillMaxWidth().startGround(CircleShape).clickable(enabled = !busy, role = Role.Button, onClick = onResume)
                    .clearAndSetSemantics {
                        contentDescription = go
                        stateDescription = since
                        role = Role.Button
                        onClick(go) { onResume(); true }
                    }
                    .heightIn(min = 60.dp).padding(start = 18.dp, end = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                PauseGlyph(Color.White, size = 18.dp)
                Spacer(Modifier.width(13.dp))
                KeyClock(Fmt.clock(rested), since, Color.White, Modifier.weight(1f))
                KeyCap(go, Color.White, DeepBlue, busy)
            }
            // Klar getrennt: oben geht es weiter, hier ist Schluss.
            Row(
                Modifier.fillMaxWidth().clip(CircleShape).background(StopRed).clickable(enabled = !busy, role = Role.Button, onClick = onStop).heightIn(min = 50.dp).padding(horizontal = 20.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                StopGlyph(Color.White, size = 15.dp)
                Spacer(Modifier.width(10.dp))
                Text(stop, style = MaterialTheme.typography.titleMedium, color = Color.White, maxLines = 1, modifier = Modifier.weight(1f))
                Text(briefSpan((shift.netMs(now) / 60_000L).toInt()), style = MaterialTheme.typography.bodyMedium.copy(fontFeatureSettings = "tnum"), color = Color.White.copy(alpha = 0.85f), maxLines = 1)
            }
        }
    }
}

@Composable
private fun KeyClock(time: String, sub: String, tone: Color, modifier: Modifier) {
    Column(modifier) {
        Text(time, style = MaterialTheme.typography.titleLarge.copy(fontSize = 21.sp, lineHeight = 25.sp, fontWeight = FontWeight.Bold, fontFeatureSettings = "tnum"), color = tone, maxLines = 1, softWrap = false)
        Text(sub, style = MaterialTheme.typography.bodySmall.copy(fontFeatureSettings = "tnum"), color = tone.copy(alpha = 0.86f), maxLines = 1, softWrap = false, overflow = TextOverflow.Ellipsis)
    }
}

/** Was der Tipp tut, als Wort in der Taste. */
@Composable
private fun KeyCap(text: String, ground: Color, tone: Color, busy: Boolean) {
    Box(Modifier.clip(CircleShape).background(ground).heightIn(min = 40.dp).padding(horizontal = 16.dp), contentAlignment = Alignment.Center) {
        if (busy) CircularProgressIndicator(Modifier.size(20.dp), color = tone, strokeWidth = 2.dp)
        else Text(text, style = MaterialTheme.typography.titleSmall, color = tone, maxLines = 1, softWrap = false)
    }
}
