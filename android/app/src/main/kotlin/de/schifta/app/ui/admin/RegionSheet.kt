package de.schifta.app.ui.admin

import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import de.schifta.app.R
import de.schifta.app.core.Land
import de.schifta.app.ui.MainViewModel
import de.schifta.app.ui.UiText
import de.schifta.app.ui.components.ErrorNote
import de.schifta.app.ui.components.LoadingBox
import de.schifta.app.ui.components.PrimaryButton
import de.schifta.app.ui.components.QuietButton
import de.schifta.app.ui.components.RegionWheel
import de.schifta.app.ui.components.SchiftaSheet
import de.schifta.app.ui.components.VSpace
import de.schifta.app.ui.components.text
import de.schifta.app.ui.theme.Schifta
import kotlinx.coroutines.launch

/**
 * „Wo arbeitet ihr?" mit großen Rädern wie `RegionPage` am iPhone: Land, dann Bundesland oder Kanton. Danach richten sich Feiertage,
 * Pausen und Regeln. Festlegen darf das nur die Leitung (PATCH /api/region).
 */
@Composable
fun RegionSheet(vm: MainViewModel, onDismiss: () -> Unit, onSaved: () -> Unit = {}) {
    val scope = rememberCoroutineScope()
    var run by remember { mutableIntStateOf(0) }
    var lands by remember { mutableStateOf<List<Land>?>(null) }
    var country by remember { mutableStateOf("") }
    var region by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var failed by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<UiText?>(null) }
    LaunchedEffect(run) {
        failed = false
        val now = vm.region()
        val list = vm.lands()
        if (now == null || list == null) {
            failed = true
            return@LaunchedEffect
        }
        // Noch nie gewählt: Vorschlag aus der Verbindung statt der Vorgabe.
        val pick = if (now.chosen) now.region else now.suggestion ?: now.region
        country = pick?.country?.takeIf { it.isNotBlank() } ?: "DE"
        region = pick?.state.orEmpty()
        lands = list
    }
    SchiftaSheet(onDismiss = { if (!busy) onDismiss() }, title = stringResource(R.string.region_title), foot = {
        if (lands != null) PrimaryButton(stringResource(R.string.wheel_take), {
            if (!busy) {
                busy = true
                scope.launch {
                    val e = vm.saveRegion(country, region)
                    busy = false
                    if (e == null) {
                        onSaved()
                        onDismiss()
                    } else error = e
                }
            }
        }, enabled = region.isNotBlank(), loading = busy)
    }) {
        val c = Schifta.colors
        Text(stringResource(R.string.region_text), style = MaterialTheme.typography.bodyLarge, color = c.soft)
        VSpace(16.dp)
        val list = lands
        if (list != null) {
            RegionWheel(list, country, region) { l, s ->
                country = l
                region = s
                error = null
            }
            error?.let { ErrorNote(it.text(), Modifier.padding(top = 14.dp)) }
        } else if (failed) {
            ErrorNote(stringResource(R.string.error_network))
            VSpace(14.dp)
            QuietButton(stringResource(R.string.retry), { run++ }, Modifier.fillMaxWidth())
        } else LoadingBox()
    }
}
