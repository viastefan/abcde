package de.schifta.app.ui.components

import androidx.annotation.DrawableRes
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.BorderStroke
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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import de.schifta.app.R
import de.schifta.app.ui.theme.Schifta
import de.schifta.app.ui.theme.Spark
import de.schifta.app.ui.theme.cardGround
import de.schifta.app.ui.theme.painterResource

/** Kachel wie im Vorbild (Stefan, 26.12.2026, 11:15): oben ein kleines farbiges Strichzeichen, darunter das Wort in einer Zeile. */
@Composable
fun Tile(@DrawableRes icon: Int, title: String, tone: Spark, onClick: () -> Unit, modifier: Modifier = Modifier, plate: Color = Schifta.colors.card) {
    Column(
        modifier.cardGround(RoundedCornerShape(22.dp), plate).clickable(role = Role.Button, onClick = onClick).heightIn(min = 86.dp).padding(start = 14.dp, end = 10.dp, top = 15.dp, bottom = 13.dp),
        verticalArrangement = Arrangement.SpaceBetween,
    ) {
        Icon(painterResource(icon), contentDescription = null, tint = tone.color, modifier = Modifier.size(23.dp))
        Text(title, style = MaterialTheme.typography.titleSmall, color = Schifta.colors.ink, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(top = 10.dp))
    }
}

class PlusTile(@DrawableRes val icon: Int, val title: String, val tone: Spark, val run: () -> Unit)

/**
 * Das „+" oben rechts, wie `PlusPanel` auf dem iPhone (Stefan, 26.12.2026, 12:33): ein Feld mit Nello als breiter Taste und
 * farbigen Kacheln darunter statt einer Liste. Beim Öffnen dreht sich das Plus zum Schließen-Zeichen.
 */
@Composable
fun PlusMenu(nello: String, hint: String, onNello: () -> Unit, tiles: List<PlusTile>, moreTitle: String? = null, more: List<PlusTile> = emptyList()) {
    val c = Schifta.colors
    var open by remember { mutableStateOf(false) }
    val turn by animateFloatAsState(if (open) 45f else 0f, label = "plus")
    val go: (() -> Unit) -> Unit = { run ->
        open = false
        run()
    }
    Box {
        RoundKey(Icons.Filled.Add, stringResource(R.string.plus_new), { open = true }, Modifier.rotate(turn), plate = false)
        DropdownMenu(
            expanded = open,
            onDismissRequest = { open = false },
            modifier = Modifier.width(304.dp).padding(horizontal = 12.dp, vertical = 4.dp),
            shape = RoundedCornerShape(30.dp),
            containerColor = if (c.isDark) Color(0xFF101828) else c.card,
            tonalElevation = 0.dp,
            shadowElevation = 14.dp,
            border = if (c.edge.alpha > 0f) BorderStroke(1.dp, c.edge) else null,
        ) {
            val plate = if (c.isDark) Color(0xFF1E2940) else Color(0xFFF5F5F5)
            Row(
                Modifier.fillMaxWidth().clip(RoundedCornerShape(20.dp)).background(c.accent.copy(alpha = 0.13f)).clickable(role = Role.Button) { go(onNello) }.heightIn(min = 66.dp).padding(horizontal = 12.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                AvenIris(38.dp, assemble = false)
                Spacer(Modifier.width(12.dp))
                Column {
                    Text(nello, style = MaterialTheme.typography.titleMedium, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Text(hint, style = MaterialTheme.typography.bodySmall, color = c.soft, maxLines = 2)
                }
            }
            Grid(tiles, plate, go)
            if (more.isNotEmpty()) {
                SectionTitle(moreTitle.orEmpty(), Modifier.padding(start = 2.dp, top = 14.dp))
                Grid(more, plate, go)
            }
        }
    }
}

@Composable
private fun Grid(tiles: List<PlusTile>, plate: Color, go: (() -> Unit) -> Unit) {
    tiles.chunked(2).forEach { row ->
        Row(Modifier.padding(top = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            // Bleibt eine übrig, geht sie über die ganze Breite.
            row.forEach { t -> Tile(t.icon, t.title, t.tone, { go(t.run) }, Modifier.weight(1f), plate) }
        }
    }
}
