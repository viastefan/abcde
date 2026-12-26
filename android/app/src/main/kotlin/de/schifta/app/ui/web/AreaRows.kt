package de.schifta.app.ui.web

import androidx.annotation.DrawableRes
import androidx.annotation.StringRes
import androidx.compose.foundation.Image
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import de.schifta.app.ui.theme.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import de.schifta.app.ui.theme.Schifta
import de.schifta.app.ui.theme.IconStyle
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.unit.Dp

@Composable
fun AreaRow(area: Area, onClick: () -> Unit) = IconRow(area.icon, area.title, onClick)

/** Zeile mit 3D-Zeichen: überall gleich, für Bereiche und für eigene Seiten. */
@Composable
fun IconRow(@DrawableRes icon: Int, @StringRes title: Int, onClick: () -> Unit) =
    IconRow(title, onClick) { LineMark(icon) }

/** Strichzeichen in Tinte. Wer die 3D-Zeichen gewählt hat, sieht sie in ihren Farben. */
@Composable
fun LineMark(@DrawableRes icon: Int, size: Dp = 25.dp) =
    Image(painterResource(icon), contentDescription = null, colorFilter = if (IconStyle.is3d) null else ColorFilter.tint(Schifta.colors.ink), modifier = Modifier.size(size))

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
        Icon(Icons.AutoMirrored.Filled.KeyboardArrowRight, contentDescription = null, tint = c.faint, modifier = Modifier.size(22.dp))
    }
}
