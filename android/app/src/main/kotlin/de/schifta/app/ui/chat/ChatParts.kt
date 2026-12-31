package de.schifta.app.ui.chat

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import de.schifta.app.R
import de.schifta.app.core.ChatFile
import de.schifta.app.core.ChatMessage
import de.schifta.app.core.ChatReply
import de.schifta.app.core.ChatReport
import de.schifta.app.core.GeoPoint
import de.schifta.app.ui.Intents
import de.schifta.app.ui.MainViewModel
import de.schifta.app.ui.UiText
import de.schifta.app.ui.components.NavRow
import de.schifta.app.ui.components.Pill
import de.schifta.app.ui.components.PrimaryButton
import de.schifta.app.ui.components.QuietButton
import de.schifta.app.ui.components.RowGroup
import de.schifta.app.ui.components.SchiftaField
import de.schifta.app.ui.components.SchiftaSheet
import de.schifta.app.ui.components.SoftCard
import de.schifta.app.ui.components.VSpace
import de.schifta.app.ui.theme.Schifta
import kotlinx.coroutines.launch
import java.util.Locale

/** Anhänge einer Nachricht: Fotos groß, der Rest als Zeile. Antippen öffnet die Datei. */
@Composable
fun MessageFiles(vm: MainViewModel, files: List<ChatFile>, place: GeoPoint?, mine: Boolean, onLong: () -> Unit) {
    val c = Schifta.colors
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var opening by remember { mutableStateOf(false) }
    val open: (ChatFile) -> Unit = { f ->
        if (!opening) {
            opening = true
            scope.launch {
                val file = vm.downloadFile("/api/chat/file?id=" + f.id).getOrNull()
                opening = false
                if (file == null || !Intents.openFile(context, file, f.type.ifBlank { "application/octet-stream" })) vm.say(UiText.Res(R.string.file_failed))
            }
        }
    }
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        files.forEach { f ->
            if (f.isAudio) {
                // Sprachnachrichten spielen in der Nachricht, alles andere öffnet die Datei.
                VoiceNote(vm, f, mine, onLong)
            } else if (f.isImage) {
                ChatPhoto(vm, f, onLong) { open(f) }
            } else {
                FileRow(f.name.ifBlank { stringResource(R.string.file) }, onLong) { open(f) }
            }
        }
        if (place != null) {
            FileRow(stringResource(R.string.place_shared), onLong) {
                val at = String.format(Locale.ROOT, "%.6f,%.6f", place.lat, place.lng)
                if (!Intents.openUrl(context, "geo:$at?q=$at")) Intents.openUrl(context, "https://www.google.com/maps/search/?api=1&query=$at", ask = false)
            }
        }
        if (opening) CircularProgressIndicator(color = c.faint, strokeWidth = 2.5.dp, modifier = Modifier.size(20.dp))
    }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun FileRow(name: String, onLong: () -> Unit, onClick: () -> Unit) {
    val c = Schifta.colors
    Box(
        Modifier
            .clip(RoundedCornerShape(18.dp))
            .background(c.fill)
            .combinedClickable(role = Role.Button, onLongClick = onLong, onClick = onClick)
            .padding(horizontal = 16.dp, vertical = 14.dp),
    ) {
        Text(name, style = MaterialTheme.typography.titleSmall, color = c.ink, maxLines = 2, overflow = TextOverflow.Ellipsis)
    }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun ChatPhoto(vm: MainViewModel, file: ChatFile, onLong: () -> Unit, onClick: () -> Unit) {
    val c = Schifta.colors
    val images = vm.images
    var bitmap by remember(file.id) { mutableStateOf(images.now(file.id)) }
    LaunchedEffect(file.id) {
        if (bitmap == null) bitmap = images.load(file.id)
    }
    Box(
        Modifier
            .size(width = 240.dp, height = 180.dp)
            .clip(RoundedCornerShape(22.dp))
            .background(c.fill)
            .combinedClickable(role = Role.Button, onLongClick = onLong, onClick = onClick),
    ) {
        bitmap?.let {
            Image(it.asImageBitmap(), contentDescription = file.name, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize())
        }
    }
}

/** Foto oder Datei auswählen und gleich schicken. Braucht keine Rechte: die Auswahl macht Android selbst. */
@Composable
fun AttachSheet(vm: MainViewModel, email: String, quote: ChatReply? = null, onBusy: (Boolean) -> Unit, onSent: () -> Unit = {}, onDismiss: () -> Unit) {
    val scope = rememberCoroutineScope()
    fun send(uris: List<android.net.Uri>) {
        if (uris.isEmpty()) return
        onBusy(true)
        vm.sendFilesInBackground(email, uris, quote) { ok ->
            onBusy(false)
            if (ok) onSent()
        }
        onDismiss()
    }
    val photos = rememberLauncherForActivityResult(ActivityResultContracts.PickMultipleVisualMedia(10)) { send(it) }
    val files = rememberLauncherForActivityResult(ActivityResultContracts.GetMultipleContents()) { send(it) }
    SchiftaSheet(onDismiss = onDismiss, title = stringResource(R.string.attach)) {
        RowGroup {
            NavRow(
                stringResource(R.string.attach_photo),
                { scope.launch { runCatching { photos.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageAndVideo)) }.onFailure { vm.say(UiText.Res(R.string.error_generic)) } } },
                showArrow = false,
            )
            NavRow(
                stringResource(R.string.attach_file),
                { scope.launch { runCatching { files.launch("*/*") }.onFailure { vm.say(UiText.Res(R.string.error_generic)) } } },
                showArrow = false,
            )
        }
    }
}

/** Vor der ersten Nachricht: was im Chat gilt. Steht anstelle des Eingabefelds. */
@Composable
fun ChatRulesCard(vm: MainViewModel, modifier: Modifier = Modifier) {
    val c = Schifta.colors
    val scope = rememberCoroutineScope()
    var busy by remember { mutableStateOf(false) }
    SoftCard(modifier) {
        Text(stringResource(R.string.rules_title), style = MaterialTheme.typography.titleLarge, color = c.ink)
        VSpace(6.dp)
        Text(stringResource(R.string.rules_text), style = MaterialTheme.typography.bodyMedium, color = c.soft)
        VSpace(16.dp)
        PrimaryButton(
            stringResource(R.string.rules_ok),
            {
                busy = true
                scope.launch {
                    vm.acceptChatRules()
                    busy = false
                }
            },
            loading = busy,
        )
    }
}

/** Blockiert: statt des Eingabefelds ein Satz und der Weg zurück. */
@Composable
fun ChatBlockedBar(vm: MainViewModel, name: String, email: String, modifier: Modifier = Modifier) {
    val scope = rememberCoroutineScope()
    SoftCard(modifier) {
        Text(stringResource(R.string.blocked_text, name), style = MaterialTheme.typography.titleMedium, color = Schifta.colors.ink)
        VSpace(12.dp)
        QuietButton(stringResource(R.string.unblock), { scope.launch { vm.setBlocked(email, false) } }, Modifier.fillMaxWidth())
    }
}

private val REASONS = listOf(
    "beleidigung" to R.string.reason_insult,
    "belaestigung" to R.string.reason_harassment,
    "bedrohung" to R.string.reason_threat,
    "unpassend" to R.string.reason_unfit,
    "anderes" to R.string.reason_other,
)

private fun reasonLabel(reason: String): Int = REASONS.firstOrNull { it.first == reason }?.second ?: R.string.reason_other

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ReportSheet(vm: MainViewModel, message: ChatMessage, with: String, name: String, onDismiss: () -> Unit) {
    val c = Schifta.colors
    val scope = rememberCoroutineScope()
    var reason by rememberSaveable { mutableStateOf("") }
    var note by rememberSaveable { mutableStateOf("") }
    var block by rememberSaveable { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    val preview = message.body.ifBlank { message.files.joinToString(", ") { it.name } }

    SchiftaSheet(onDismiss = { if (!busy) onDismiss() }, title = stringResource(R.string.report_message)) {
        SoftCard {
            Text(name, style = MaterialTheme.typography.titleMedium, color = c.ink)
            if (preview.isNotBlank()) Text(preview, style = MaterialTheme.typography.bodyMedium, color = c.soft, maxLines = 6, overflow = TextOverflow.Ellipsis)
        }
        VSpace(16.dp)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            REASONS.forEach { (key, label) -> Pill(stringResource(label), selected = reason == key, onClick = { reason = key }) }
        }
        VSpace(16.dp)
        SchiftaField(note, { note = it.take(500) }, stringResource(R.string.report_note), singleLine = false)
        VSpace(12.dp)
        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
            Text(stringResource(R.string.report_block, name.substringBefore(' ')), style = MaterialTheme.typography.titleMedium, color = c.ink, modifier = Modifier.weight(1f))
            Spacer(Modifier.width(12.dp))
            Switch(
                checked = block,
                onCheckedChange = { block = it },
                colors = SwitchDefaults.colors(checkedTrackColor = c.accent, uncheckedTrackColor = c.fill, uncheckedBorderColor = c.fill, uncheckedThumbColor = c.faint),
            )
        }
        VSpace(12.dp)
        Text(stringResource(R.string.report_hint), style = MaterialTheme.typography.bodySmall, color = c.soft)
        VSpace(20.dp)
        PrimaryButton(
            stringResource(R.string.report_send),
            {
                busy = true
                scope.launch {
                    val ok = vm.reportMessage(with, message.id, reason, note.trim())
                    if (ok && block) vm.setBlocked(message.fromEmail, true)
                    busy = false
                    if (ok) onDismiss()
                }
            },
            enabled = reason.isNotEmpty(),
            loading = busy,
        )
    }
}

/** Offene Meldung, nur für die Leitung. */
@Composable
fun ReportCard(report: ChatReport, main: Boolean = true, onDecide: (Boolean) -> Unit) {
    val c = Schifta.colors
    SoftCard {
        Text(report.fromName + ": " + stringResource(reasonLabel(report.reason)), style = MaterialTheme.typography.titleMedium, color = c.ink)
        VSpace(6.dp)
        Text(report.text, style = MaterialTheme.typography.bodyLarge, color = c.ink)
        VSpace(6.dp)
        Text(
            stringResource(R.string.reported_by, report.byName) + report.note?.takeIf { it.isNotBlank() }?.let { ": $it" }.orEmpty(),
            style = MaterialTheme.typography.bodySmall,
            color = c.soft,
        )
        Spacer(Modifier.height(14.dp))
        // Mehrere Meldungen untereinander: nur die erste trägt die blaue Taste.
        if (main) PrimaryButton(stringResource(R.string.report_remove), { onDecide(true) })
        else QuietButton(stringResource(R.string.report_remove), { onDecide(true) }, Modifier.fillMaxWidth())
        VSpace(8.dp)
        QuietButton(stringResource(R.string.report_keep), { onDecide(false) }, Modifier.fillMaxWidth())
    }
}
