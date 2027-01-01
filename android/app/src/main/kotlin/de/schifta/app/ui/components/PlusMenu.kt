package de.schifta.app.ui.components

import androidx.annotation.DrawableRes
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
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
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import de.schifta.app.R
import de.schifta.app.ui.theme.Schifta
import de.schifta.app.ui.theme.SunkMark
import de.schifta.app.ui.theme.cardGround
import de.schifta.app.ui.theme.painterResource

/**
 * Kachel im Schnellzugriff: weiß, das Wort unten links, das Zeichen groß und fast weiß oben rechts, zu 20 % angeschnitten. Keine Farbe
 * (Stefan, 26.12.2026, 22:14 und 22:21).
 */
@Composable
fun Tile(@DrawableRes icon: Int, title: String, onClick: () -> Unit, modifier: Modifier = Modifier) {
    Box(modifier.cardGround(RoundedCornerShape(22.dp)).clickable(role = Role.Button, onClick = onClick).heightIn(min = 96.dp)) {
        // Klein und ganz oben rechts, nie angeschnitten (Stefan, 01.01.2027, 14:24).
        Icon(painterResource(icon), contentDescription = null, tint = Schifta.colors.ink, modifier = Modifier.align(Alignment.TopEnd).padding(top = 13.dp, end = 13.dp).size(22.dp))
        Text(
            // Nie abgeschnitten: lange Wörter trennen an der richtigen Stelle, zwei Wörter stehen untereinander.
            title.replace("Beanstandungen", "Beanstan-\ndungen"), style = MaterialTheme.typography.titleSmall.copy(lineHeight = 18.sp), color = Schifta.colors.ink, maxLines = 2, overflow = TextOverflow.Ellipsis,
            modifier = Modifier.align(Alignment.BottomStart).padding(start = 14.dp, end = 10.dp, bottom = 13.dp).clearAndSetSemantics { contentDescription = title },
        )
    }
}

class PlusTile(@DrawableRes val icon: Int, val title: String, val run: () -> Unit)

/**
 * Das „+" oben rechts öffnet das Menü des Systems, wie auf dem iPhone: eine Liste mit Zeichen und Wort, kein eigenes Feld mit Kacheln
 * (Stefan, 26.12.2026, 22:13: „sofort wieder wie davor").
 */
@Composable
fun PlusMenu(nello: String, onNello: () -> Unit, tiles: List<PlusTile>, moreTitle: String? = null, more: List<PlusTile> = emptyList()) {
    val c = Schifta.colors
    var open by remember { mutableStateOf(false) }
    val go: (() -> Unit) -> Unit = { run ->
        open = false
        run()
    }
    Box {
        RoundKey(Icons.Filled.Add, stringResource(R.string.plus_new), { open = true }, plate = false)
        DropdownMenu(expanded = open, onDismissRequest = { open = false }, shape = RoundedCornerShape(20.dp), containerColor = c.card) {
            DropdownMenuItem(
                text = { Text(nello, style = MaterialTheme.typography.bodyLarge, color = c.ink) },
                leadingIcon = { AvenIris(24.dp) },
                onClick = { go(onNello) },
            )
            tiles.forEach { Entry(it, go) }
            if (more.isNotEmpty()) {
                Text(moreTitle.orEmpty(), style = MaterialTheme.typography.bodyMedium, color = c.soft, modifier = Modifier.padding(start = 16.dp, top = 10.dp, bottom = 2.dp))
                more.forEach { Entry(it, go) }
            }
        }
    }
}

@Composable
private fun Entry(t: PlusTile, go: (() -> Unit) -> Unit) {
    val c = Schifta.colors
    DropdownMenuItem(
        text = { Text(t.title, style = MaterialTheme.typography.bodyLarge, color = c.ink) },
        leadingIcon = { Icon(painterResource(t.icon), contentDescription = null, tint = c.ink, modifier = Modifier.size(22.dp)) },
        onClick = { go(t.run) },
    )
}
