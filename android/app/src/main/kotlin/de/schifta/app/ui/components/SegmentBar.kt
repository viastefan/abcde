package de.schifta.app.ui.components

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import de.schifta.app.ui.theme.Schifta

/**
 * Der eine Umschalter der App, wie `SegmentBar` auf dem iPhone (Stefan, 31.12.2026, 03:50): niedrig, gleich breite Teile, die helle Fläche
 * gleitet zum gewählten. Nie zwei davon untereinander, nie eine blaue Pille.
 */
@Composable
fun SegmentBar(titles: List<String>, at: Int, modifier: Modifier = Modifier, onPick: (Int) -> Unit) {
    val c = Schifta.colors
    val spot by animateFloatAsState(at.toFloat(), spring(dampingRatio = 0.82f, stiffness = 420f), label = "umschalter")
    val face = if (c.isDark) Color(0xFF4A4E55) else Color.White
    Row(
        modifier.fillMaxWidth().height(36.dp).clip(CircleShape).background(if (c.isDark) Color(0xFF1D2025) else Color(0xFFE9EDF4)).drawBehind {
            val gap = 2.dp.toPx()
            val part = size.width / titles.size.coerceAtLeast(1)
            val high = size.height - 2 * gap
            drawRoundRect(face, Offset(part * spot + gap, gap), Size(part - 2 * gap, high), CornerRadius(high / 2))
        },
    ) {
        titles.forEachIndexed { i, title ->
            Box(
                Modifier.weight(1f).fillMaxHeight()
                    .clickable(interactionSource = remember { MutableInteractionSource() }, indication = null, role = Role.Tab) { onPick(i) }
                    .semantics { selected = i == at }
                    .padding(horizontal = 8.dp),
                contentAlignment = Alignment.Center,
            ) { Text(title, style = MaterialTheme.typography.labelMedium, color = if (i == at) c.ink else c.soft, maxLines = 1, overflow = TextOverflow.Ellipsis) }
        }
    }
}
