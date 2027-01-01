package de.schifta.app.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Check
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import de.schifta.app.R
import de.schifta.app.ui.home.SiteThumb
import de.schifta.app.ui.theme.LocalSchifta
import de.schifta.app.ui.theme.Schifta
import de.schifta.app.ui.theme.onSheet

/** Schicht starten im Fenster: grün, Gegenstück zum roten Beenden. */
val GoGreen = Color(0xFF1E9E55)

/**
 * Fenster in der Mitte, wie es Android selbst zeigt (Stefan, 31.12.2026, 22:16: „nativ je nach Gerät mittig darstellen … keine blauen Buttons
 * mehr"). Abdunkeln, Einblenden und die Zurück-Geste macht das System. Unten zwei gleich breite Tasten: ruhig zurück, farbig die Handlung.
 * Auf dem iPhone ist es `CenterPopup.swift`.
 */
@Composable
fun CenterDialog(onDismiss: () -> Unit, action: String, tone: Color, onAction: () -> Unit, busy: Boolean = false, content: @Composable ColumnScope.() -> Unit) {
    val c = Schifta.colors.onSheet()
    Dialog(onDismissRequest = onDismiss, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        // Bis Android 10 weiß ein Fenster nichts von der Tastatur, sie läge auf kleinen Handys über der Taste unten: dort macht das System Platz.
        if (android.os.Build.VERSION.SDK_INT < 30) {
            val window = (androidx.compose.ui.platform.LocalView.current.parent as? androidx.compose.ui.window.DialogWindowProvider)?.window
            @Suppress("DEPRECATION")
            androidx.compose.runtime.SideEffect { window?.setSoftInputMode(android.view.WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE) }
        }
        CompositionLocalProvider(LocalSchifta provides c) {
            Surface(shape = RoundedCornerShape(30.dp), color = c.paper, contentColor = c.ink, modifier = Modifier.padding(horizontal = 24.dp, vertical = 24.dp).imePadding().widthIn(max = 380.dp).fillMaxWidth()) {
                Column(Modifier.padding(20.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                    Column(Modifier.weight(1f, fill = false).fillMaxWidth().verticalScroll(rememberScrollState()), horizontalAlignment = Alignment.CenterHorizontally, content = content)
                    Row(Modifier.fillMaxWidth().padding(top = 16.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        DialogKey(stringResource(R.string.cancel), c.fill, c.ink, onDismiss, Modifier.weight(1f))
                        DialogKey(action, tone, Color.White, onAction, Modifier.weight(1f), busy)
                    }
                }
            }
        }
    }
}

@Composable
private fun DialogKey(text: String, ground: Color, ink: Color, onClick: () -> Unit, modifier: Modifier, busy: Boolean = false) {
    Button(
        onClick = onClick, enabled = !busy, modifier = modifier.heightIn(min = 50.dp), shape = CircleShape, elevation = null,
        colors = ButtonDefaults.buttonColors(containerColor = ground, contentColor = ink, disabledContainerColor = ground, disabledContentColor = ink),
        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 10.dp),
    ) {
        if (busy) CircularProgressIndicator(modifier = Modifier.size(22.dp), color = ink, strokeWidth = 2.5.dp)
        else Text(text, style = MaterialTheme.typography.labelLarge, textAlign = TextAlign.Center, maxLines = 2)
    }
}

/** Kopf des Fensters: Objekt, Überschrift, Zeile darunter, alles mittig. */
@Composable
fun DialogHead(site: String, title: String, line: String) {
    val c = Schifta.colors
    if (site.isNotBlank()) SiteThumb(site, size = 76.dp)
    Text(title, style = MaterialTheme.typography.titleLarge, color = c.ink, textAlign = TextAlign.Center, modifier = Modifier.padding(top = 14.dp).semantics { heading() })
    if (line.isNotBlank()) Text(line, style = MaterialTheme.typography.bodyLarge, color = c.soft, textAlign = TextAlign.Center, modifier = Modifier.padding(top = 2.dp))
}

/** Auswahl in gleich großen Feldern, zwei oder drei nebeneinander. Gewählt: dunkleres Grau mit Haken, nie blau. */
@Composable
fun DialogChoice(options: List<Pair<String, String>>, chosen: String?, columns: Int, onPick: (String) -> Unit) {
    val c = Schifta.colors
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        options.chunked(columns).forEach { line ->
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                line.forEach { (value, text) ->
                    val on = value == chosen
                    Row(
                        Modifier.weight(1f).clip(RoundedCornerShape(16.dp)).background(if (on) c.ink.copy(alpha = 0.17f) else c.fill).selectable(on, role = Role.RadioButton) { onPick(value) }
                            .heightIn(min = 48.dp).padding(horizontal = 8.dp, vertical = 8.dp),
                        horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically,
                    ) {
                        if (on) Icon(Icons.Filled.Check, contentDescription = null, tint = c.ink, modifier = Modifier.padding(end = 5.dp).size(17.dp))
                        Text(text, style = MaterialTheme.typography.titleSmall, color = c.ink, textAlign = TextAlign.Center, maxLines = 2)
                    }
                }
                repeat(columns - line.size) { Spacer(Modifier.weight(1f)) }
            }
        }
    }
}

