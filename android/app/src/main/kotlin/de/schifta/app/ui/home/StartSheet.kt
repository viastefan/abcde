package de.schifta.app.ui.home

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import de.schifta.app.R
import de.schifta.app.ui.components.PrimaryButton
import de.schifta.app.ui.components.SchiftaSheet
import de.schifta.app.ui.components.VSpace
import de.schifta.app.ui.theme.Schifta
import java.time.Instant
import java.time.ZoneId

/**
 * Vor dem Start (Stefan, 31.12.2026, 18:20: „im Pop-up auch nochmal sichtbar zeigen, wie viel Uhr es jetzt genau ist, live, und mit Start, ab dann
 * startet es"). Oben das Objekt, groß die laufende Uhr mit Sekunden, darunter eine Taste. Vorbild: `StartSheet.swift` auf dem iPhone.
 */
@Composable
internal fun StartSheet(site: String, planned: String?, away: String?, onDismiss: () -> Unit, onStart: () -> Unit) {
    val c = Schifta.colors
    val at = Instant.ofEpochMilli(tick(site)).atZone(ZoneId.systemDefault())
    val clock = hourMinute(at.hour, at.minute)
    SchiftaSheet(onDismiss = onDismiss, title = site) {
        Text(if (planned != null) stringResource(R.string.nello_s_planned, planned) else stringResource(R.string.nello_s_free), style = MaterialTheme.typography.bodyLarge, color = c.soft)
        VSpace(22.dp)
        Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
            Row(Modifier.clearAndSetSemantics { contentDescription = clock }, verticalAlignment = Alignment.Bottom) {
                Text(clock, style = MaterialTheme.typography.displayLarge.copy(fontSize = 76.sp, lineHeight = 80.sp, letterSpacing = (-3.5).sp, fontWeight = FontWeight.ExtraBold, fontFeatureSettings = "tnum"), color = c.ink, maxLines = 1, softWrap = false)
                Spacer(Modifier.width(6.dp))
                Text(two(at.second), style = MaterialTheme.typography.headlineMedium.copy(fontSize = 30.sp, fontWeight = FontWeight.Bold, fontFeatureSettings = "tnum"), color = c.faint, maxLines = 1, softWrap = false, modifier = Modifier.padding(bottom = 10.dp))
            }
            VSpace(14.dp)
            SecondRuler(at.second)
            VSpace(14.dp)
            Text(stringResource(R.string.start_runs), style = MaterialTheme.typography.bodyLarge, color = c.soft, textAlign = TextAlign.Center)
            if (away != null) {
                VSpace(14.dp)
                Text(
                    stringResource(R.string.start_away, away), style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold), textAlign = TextAlign.Center,
                    color = if (c.isDark) androidx.compose.ui.graphics.Color(0xFFFFDB7A) else androidx.compose.ui.graphics.Color(0xFF6B4B00),
                    modifier = Modifier.clip(RoundedCornerShape(18.dp)).background(androidx.compose.ui.graphics.Color(if (c.isDark) 0xFF2E2610 else 0xFFFFF6DC)).padding(horizontal = 16.dp, vertical = 10.dp),
                )
            }
        }
        VSpace(24.dp)
        PrimaryButton(stringResource(R.string.start_now), onStart)
    }
}

/** Sechzig feine Marken, eine je Sekunde: so sieht man, dass die Uhr wirklich läuft. */
@Composable
private fun SecondRuler(second: Int) {
    val c = Schifta.colors
    Canvas(Modifier.fillMaxWidth().height(20.dp).clearAndSetSemantics { }) {
        val step = size.width / 60
        val wide = 2.dp.toPx()
        repeat(60) { i ->
            val h = (if (i == second) 20.dp else if (i % 15 == 0) 14.dp else 9.dp).toPx()
            drawRoundRect(if (i <= second) c.buttonBg else c.ink.copy(alpha = 0.12f), Offset(i * step + (step - wide) / 2, (size.height - h) / 2), Size(wide, h), CornerRadius(wide / 2))
        }
    }
}

internal fun two(n: Int) = if (n < 10) "0$n" else "$n"
internal fun hourMinute(h: Int, m: Int) = two(h) + ":" + two(m)
