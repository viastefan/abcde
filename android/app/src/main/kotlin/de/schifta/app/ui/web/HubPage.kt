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
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import de.schifta.app.R
import de.schifta.app.ui.components.Page
import de.schifta.app.ui.components.RowGroup
import de.schifta.app.ui.components.SectionTitle
import de.schifta.app.ui.components.VSpace
import de.schifta.app.ui.theme.Schifta

@Composable
fun AreaRow(area: Area, onClick: () -> Unit) = IconRow(area.icon, area.title, onClick)

/** Zeile mit 3D-Zeichen: überall gleich, für Bereiche und für eigene Seiten. */
@Composable
fun IconRow(@DrawableRes icon: Int, @StringRes title: Int, onClick: () -> Unit) {
    val c = Schifta.colors
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(role = Role.Button, onClick = onClick)
            .defaultMinSize(minHeight = 64.dp)
            .padding(horizontal = 18.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Image(painterResource(icon), contentDescription = null, modifier = Modifier.size(38.dp))
        Spacer(Modifier.width(16.dp))
        Text(stringResource(title), style = MaterialTheme.typography.titleMedium, color = c.ink, modifier = Modifier.weight(1f))
        Icon(Icons.AutoMirrored.Filled.KeyboardArrowRight, contentDescription = null, tint = c.faint, modifier = Modifier.size(22.dp))
    }
}

/** Alle Bereiche, nach Gruppen. Jede Person sieht nur, was es für sie gibt. */
@Composable
fun HubPage(isLead: Boolean, onClose: () -> Unit, onArea: (Area) -> Unit) {
    Page(stringResource(R.string.hub_title), onClose = onClose) {
        Area.groups.forEach { (title, areas) ->
            val mine = areas.filter { it.query(isLead) != null }
            if (mine.isNotEmpty()) {
                Column {
                    SectionTitle(stringResource(title), Modifier.padding(top = 18.dp, bottom = 12.dp))
                    RowGroup { mine.forEach { area -> AreaRow(area) { onArea(area) } } }
                }
            }
        }
        VSpace(8.dp)
    }
}
