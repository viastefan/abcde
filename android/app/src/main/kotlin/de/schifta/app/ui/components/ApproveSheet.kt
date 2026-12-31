package de.schifta.app.ui.components

import androidx.compose.foundation.background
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
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import de.schifta.app.R
import de.schifta.app.ui.theme.Schifta

/**
 * Vor jeder Zustimmung die Sache selbst, wie `ApproveSheet` am iPhone (Stefan, 30.12.2026, 03:00): wer und was, darunter die
 * Angaben, dann in höchstens drei Zeilen, was danach passiert. Dort steht nur, was der Server wirklich tut.
 */
@Composable
fun ApproveSheet(
    /** Frage als Titel, z. B. „Absage bestätigen?". */
    title: String,
    /** Was die blaue Taste tut. */
    yes: String,
    name: String?,
    email: String? = null,
    photo: String? = null,
    /** Zeile unter dem Namen. */
    line: String? = null,
    rows: List<Pair<String, String>> = emptyList(),
    effects: List<String> = emptyList(),
    busy: Boolean = false,
    error: String? = null,
    onDismiss: () -> Unit,
    onYes: () -> Unit,
) {
    SchiftaSheet(onDismiss = { if (!busy) onDismiss() }, title = title, foot = {
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            QuietButton(stringResource(R.string.cancel), onDismiss, Modifier.weight(1f).heightIn(min = 50.dp), enabled = !busy)
            PrimaryButton(yes, onYes, Modifier.weight(1f), loading = busy)
        }
    }) {
        val c = Schifta.colors
        if (name != null) Row(verticalAlignment = Alignment.CenterVertically) {
            Avatar(name, size = 48.dp, photo = photo, email = email, tap = false)
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                Text(name, style = MaterialTheme.typography.titleMedium, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
                if (!line.isNullOrBlank()) Text(line, style = MaterialTheme.typography.bodyMedium, color = c.soft)
            }
        } else if (!line.isNullOrBlank()) Text(line, style = MaterialTheme.typography.bodyLarge, color = c.soft)
        if (rows.isNotEmpty()) Column(
            Modifier.padding(top = 18.dp).fillMaxWidth().clip(RoundedCornerShape(20.dp)).background(c.fill).padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            rows.forEach { (label, value) ->
                Row {
                    Text(label, style = MaterialTheme.typography.bodyMedium, color = c.soft)
                    Spacer(Modifier.width(14.dp))
                    Text(value, style = MaterialTheme.typography.titleSmall, color = c.ink, textAlign = TextAlign.End, modifier = Modifier.weight(1f))
                }
            }
        }
        if (effects.isNotEmpty()) {
            SectionTitle(stringResource(R.string.ap_after), Modifier.padding(top = 20.dp, bottom = 10.dp))
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                effects.take(3).forEachIndexed { i, text ->
                    Row {
                        Box(Modifier.size(26.dp).clip(RoundedCornerShape(9.dp)).background(c.accentSoft), contentAlignment = Alignment.Center) {
                            Text("${i + 1}", style = MaterialTheme.typography.labelMedium, color = c.accent)
                        }
                        Spacer(Modifier.width(12.dp))
                        Text(text, style = MaterialTheme.typography.bodyLarge, color = c.ink, modifier = Modifier.weight(1f).padding(top = 1.dp))
                    }
                }
            }
        }
        if (error != null) ErrorNote(error, Modifier.padding(top = 16.dp))
    }
}

/** Fehler in einem ruhigen Kasten mit 10 % Rot (Stefan, 21.12.2026). */
@Composable
fun ErrorNote(text: String, modifier: Modifier = Modifier) {
    val c = Schifta.colors
    Text(
        text, style = MaterialTheme.typography.bodyMedium, color = c.danger,
        modifier = modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(c.danger.copy(alpha = 0.10f)).padding(horizontal = 14.dp, vertical = 11.dp),
    )
}
