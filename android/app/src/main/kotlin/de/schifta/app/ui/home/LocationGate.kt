package de.schifta.app.ui.home

import android.Manifest
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.LocationOn
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.compose.ui.window.DialogWindowProvider
import androidx.core.view.WindowCompat
import de.schifta.app.R
import de.schifta.app.ui.Intents
import de.schifta.app.ui.MainViewModel
import de.schifta.app.ui.components.PrimaryButton
import de.schifta.app.ui.components.RoundKey
import de.schifta.app.ui.components.ScreenPadding
import de.schifta.app.ui.components.TextKey
import de.schifta.app.ui.components.VSpace
import de.schifta.app.ui.theme.Schifta

/**
 * Entscheidet vor Schichtstart und Schichtende, ob ein Standort mitgeht.
 *
 * Reihenfolge (Google Play „Prominent Disclosure"): erst die eigene
 * Erklär-Seite der App, dann — nur nach Zustimmung — der System-Dialog.
 * Wer ablehnt, arbeitet ohne Standort weiter. Ausnahme: Die Firma verlangt den Standort beim
 * Schichtstart (`runForStart`), dann startet ohne Freigabe keine Schicht.
 */
class LocationGate internal constructor(
    private val vm: MainViewModel,
    /** Erklär-Seite zeigen: verlangt die Firma den Standort, danach geht es mit der Antwort weiter. */
    private val ask: (Boolean, (Boolean) -> Unit) -> Unit,
) {
    /** Führt `action(mitStandort)` aus — sofort oder nach der Erklär-Seite. */
    fun run(action: (Boolean) -> Unit) {
        when {
            vm.location.hasPermission() -> action(true)
            vm.settings.locationChoice == "unset" -> ask(false, action)
            else -> action(false)
        }
    }

    /**
     * Schichtstart mit Standort-Pflicht der Firma (Stefan, 22.12.2026): ohne erlaubten Standort
     * startet ein Angestellter keine Schicht. `blocked` zeigt dann den Hinweis mit dem Weg zur Freigabe.
     * Ohne Pflicht gilt `run`: wer ablehnt, arbeitet ohne Standort weiter.
     */
    fun runForStart(required: Boolean, blocked: () -> Unit, action: (Boolean) -> Unit) {
        if (!required) return run(action)
        when {
            vm.location.hasPermission() -> action(true)
            else -> ask(true) { granted -> if (granted) action(true) else blocked() }
        }
    }

    /** Erklär-Seite ausdrücklich öffnen (aus den Einstellungen). */
    fun explain(required: Boolean = false, after: (Boolean) -> Unit) = ask(required, after)
}

@Composable
fun rememberLocationGate(vm: MainViewModel, onClosed: () -> Unit = {}): LocationGate {
    var pending by remember { mutableStateOf<((Boolean) -> Unit)?>(null) }
    var disclosure by remember { mutableStateOf(false) }
    var needed by remember { mutableStateOf(false) }

    val launcher = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { result ->
        val granted = result.values.any { it }
        val action = pending
        pending = null
        action?.invoke(granted)
    }

    if (disclosure) {
        LocationDisclosure(
            required = needed,
            onAllow = {
                disclosure = false
                vm.settings.locationChoice = "yes"
                launcher.launch(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION))
            },
            onDecline = {
                disclosure = false
                vm.settings.locationChoice = "no"
                val action = pending
                pending = null
                action?.invoke(false)
            },
            onClose = {
                // Geschlossen ohne Entscheidung: nichts passiert, beim nächsten Mal wird wieder gefragt.
                disclosure = false
                pending = null
                onClosed()
            },
        )
    }

    return remember(vm) {
        LocationGate(vm) { required, action ->
            pending = action
            needed = required
            disclosure = true
        }
    }
}

/** Die Erklär-Seite: was erfasst wird, wann, wozu, wer es sieht — vor dem System-Dialog. */
@Composable
private fun LocationDisclosure(required: Boolean, onAllow: () -> Unit, onDecline: () -> Unit, onClose: () -> Unit) {
    val c = Schifta.colors
    val context = LocalContext.current
    Dialog(
        onDismissRequest = onClose,
        properties = DialogProperties(usePlatformDefaultWidth = false, decorFitsSystemWindows = false),
    ) {
        // Ein eigenes Fenster: die Zeichen der System-Leisten müssen zur Helligkeit passen.
        val view = LocalView.current
        SideEffect {
            (view.parent as? DialogWindowProvider)?.window?.let { window ->
                WindowCompat.getInsetsController(window, view).apply {
                    isAppearanceLightStatusBars = !c.isDark
                    isAppearanceLightNavigationBars = !c.isDark
                }
            }
        }
        Surface(color = c.paper, contentColor = c.ink, modifier = Modifier.fillMaxSize()) {
            // Kurz und einfach (Stefan, 30.12.2026, 03:51: „viel zu viel Text"): was, wozu, was nie. Die Tasten stehen fest unten.
            Column(Modifier.fillMaxSize().windowInsetsPadding(WindowInsets.safeDrawing).padding(horizontal = ScreenPadding, vertical = 16.dp)) {
                RoundKey(Icons.Filled.Close, stringResource(R.string.close), onClose, Modifier.align(Alignment.End))
                Column(Modifier.weight(1f).fillMaxWidth().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.Center) {
                    Icon(Icons.Filled.LocationOn, contentDescription = null, tint = c.accent, modifier = Modifier.size(48.dp))
                    VSpace(14.dp)
                    Text(
                        stringResource(R.string.location_title),
                        style = MaterialTheme.typography.headlineLarge,
                        color = c.ink,
                        modifier = Modifier.semantics { heading() },
                    )
                    VSpace(12.dp)
                    Text(stringResource(R.string.loc_ask_what), style = MaterialTheme.typography.bodyLarge, color = c.ink)
                    VSpace(10.dp)
                    Text(stringResource(R.string.loc_ask_never), style = MaterialTheme.typography.bodyLarge, color = c.ink)
                    VSpace(10.dp)
                    Text(stringResource(if (required) R.string.loc_ask_needed else R.string.loc_ask_free), style = MaterialTheme.typography.bodyLarge, color = c.soft)
                }
                VSpace(16.dp)
                PrimaryButton(stringResource(R.string.location_allow), onAllow)
                VSpace(4.dp)
                TextKey(stringResource(if (required) R.string.loc_not_now else R.string.location_decline), onDecline, Modifier.fillMaxWidth())
                TextKey(
                    stringResource(R.string.privacy),
                    { Intents.openUrl(context, Intents.PRIVACY_URL) },
                    Modifier.fillMaxWidth(),
                    color = c.soft,
                )
            }
        }
    }
}
