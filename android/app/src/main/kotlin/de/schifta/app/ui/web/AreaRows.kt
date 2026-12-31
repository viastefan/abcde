package de.schifta.app.ui.web

import androidx.annotation.DrawableRes
import androidx.annotation.StringRes
import androidx.compose.foundation.Image
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import de.schifta.app.ui.theme.IconStyle
import de.schifta.app.ui.theme.Schifta
import de.schifta.app.ui.theme.painterResource

@Composable
fun AreaRow(area: Area, onClick: () -> Unit) = IconRow(area.icon, area.title, onClick)

/** Zeile mit 3D-Zeichen: überall gleich, für Bereiche und für eigene Seiten. */
@Composable
fun IconRow(@DrawableRes icon: Int, @StringRes title: Int, onClick: () -> Unit) =
    IconRow(title, onClick) { LineMark(icon) }

/**
 * Strichzeichen in Tinte. Wer die 3D-Zeichen gewählt hat, sieht sie in ihren Farben; ein Zeichen ohne 3D-Fassung bleibt ein Strich
 * in Tinte (vorher stand es dann schwarz auf dunklem Grund).
 */
@Composable
fun LineMark(@DrawableRes icon: Int, size: Dp = 25.dp, tint: Color = Schifta.colors.ink) =
    Image(painterResource(icon), contentDescription = null, colorFilter = if (IconStyle.resolve(icon) != icon) null else ColorFilter.tint(tint), modifier = Modifier.size(size))

/**
 * Zeile in „Mehr" wie `RowLabel` auf dem iPhone: Zeichen, Titel, darunter leise der Stand. [busy] zeigt rechts den Ladekreis und
 * nimmt keinen zweiten Tipp an.
 */
@Composable
fun SettingRow(@DrawableRes icon: Int, title: String, onClick: () -> Unit, value: String? = null, tint: Color = Schifta.colors.ink, busy: Boolean = false) {
    val c = Schifta.colors
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(enabled = !busy, role = Role.Button, onClick = onClick)
            .defaultMinSize(minHeight = 56.dp)
            .padding(horizontal = 18.dp, vertical = 9.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        LineMark(icon, tint = tint)
        Spacer(Modifier.width(14.dp))
        Column(Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.titleSmall, color = tint)
            if (value != null) Text(value, style = MaterialTheme.typography.bodySmall, color = c.soft)
        }
        if (busy) CircularProgressIndicator(Modifier.size(20.dp), color = c.faint, strokeWidth = 2.dp)
    }
}

/** Zeile mit eigenem Zeichen, zum Beispiel der Iris von Aven. */
@Composable
fun IconRow(@StringRes title: Int, onClick: () -> Unit, trail: (@Composable () -> Unit)? = null, mark: @Composable () -> Unit) {
    val c = Schifta.colors
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(role = Role.Button, onClick = onClick)
            .defaultMinSize(minHeight = 54.dp)
            .padding(horizontal = 18.dp, vertical = 9.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        mark()
        Spacer(Modifier.width(14.dp))
        Text(stringResource(title), style = MaterialTheme.typography.titleSmall, color = c.ink, modifier = Modifier.weight(1f))
        if (trail != null) trail()
    }
}
