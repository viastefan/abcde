package de.schifta.app.ui.components

import android.webkit.MimeTypeMap
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import de.schifta.app.R
import de.schifta.app.ui.Intents
import de.schifta.app.ui.theme.Schifta
import de.schifta.app.ui.web.LineMark
import java.io.File

/** Art der Datei nach ihrer Endung. */
fun mimeOf(file: File): String = MimeTypeMap.getSingleton().getMimeTypeFromExtension(file.extension.lowercase()) ?: "application/octet-stream"

/**
 * Eine geladene Datei ist da (L8: „PDF immer laden, verschicken, teilen über alle Kanäle"): ansehen oder über das Teilen-Menü
 * des Geräts weitergeben, zum Beispiel per Mail oder WhatsApp. Gibt es keine passende App, öffnet auch „Öffnen" das Teilen-Menü.
 */
@Composable
fun FileSheet(file: File, onDismiss: () -> Unit) {
    val c = Schifta.colors
    val context = LocalContext.current
    val mime = mimeOf(file)
    SchiftaSheet(onDismiss = onDismiss, title = stringResource(R.string.mehr_file_ready)) {
        Row(Modifier.fillMaxWidth().padding(bottom = 20.dp), verticalAlignment = Alignment.CenterVertically) {
            LineMark(R.drawable.i3d_dokumente, 30.dp)
            Spacer(Modifier.width(14.dp))
            Column(Modifier.weight(1f)) {
                Text(file.name, style = MaterialTheme.typography.titleSmall, color = Schifta.colors.ink, maxLines = 2, overflow = TextOverflow.Ellipsis)
                Text(sizeOf(file.length()), style = MaterialTheme.typography.bodySmall, color = c.soft)
            }
        }
        PrimaryButton(stringResource(R.string.mehr_file_open), { if (!Intents.openFile(context, file, mime)) Intents.shareFile(context, file, mime, file.name) })
        VSpace(8.dp)
        QuietButton(stringResource(R.string.share_word), { Intents.shareFile(context, file, mime, file.name) }, Modifier.fillMaxWidth())
    }
}

private fun sizeOf(bytes: Long): String = if (bytes >= 1_000_000) "%.1f MB".format(bytes / 1_000_000.0) else "${(bytes / 1000).coerceAtLeast(1)} KB"
