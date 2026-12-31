package de.schifta.app.ui.chat

import android.content.Context
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.media.MediaRecorder
import android.os.Build
import android.os.SystemClock
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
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
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.addPathNodes
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import de.schifta.app.R
import de.schifta.app.core.ChatFile
import de.schifta.app.core.ChatReply
import de.schifta.app.ui.MainViewModel
import de.schifta.app.ui.UiText
import de.schifta.app.ui.components.PauseGlyph
import de.schifta.app.ui.components.TextKey
import de.schifta.app.ui.theme.Schifta
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File
import java.util.Locale
import kotlin.math.roundToInt

/** „0:07" für Aufnahme und Wiedergabe. */
fun voiceClock(seconds: Int): String = String.format(Locale.ROOT, "%d:%02d", seconds.coerceAtLeast(0) / 60, seconds.coerceAtLeast(0) % 60)

/** Linien-Zeichen des Chats, dieselben Formen wie im Web (Mikrofon, Megafon). */
object ChatIcons {
    private fun line(vararg paths: String): ImageVector {
        val b = ImageVector.Builder(defaultWidth = 24.dp, defaultHeight = 24.dp, viewportWidth = 24f, viewportHeight = 24f)
        paths.forEach {
            b.addPath(
                pathData = addPathNodes(it),
                stroke = SolidColor(Color.Black),
                strokeLineWidth = 2.1f,
                strokeLineCap = StrokeCap.Round,
                strokeLineJoin = StrokeJoin.Round,
            )
        }
        return b.build()
    }

    val Mic: ImageVector by lazy { line("M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3z", "M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3") }
    val Megaphone: ImageVector by lazy { line("M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1z", "M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13") }
    val Pen: ImageVector by lazy { line("M12 5H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-6", "M17.6 3.6a2 2 0 0 1 2.8 2.8L12 14.8l-3.6.8.8-3.6z") }
    val Trash: ImageVector by lazy { line("M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3") }
}

/**
 * Sprachnachricht aufnehmen (Stefan, 22.12.2026): antippen startet, Senden oder Verwerfen beendet.
 * AAC in .m4a, weil das Web, iPhone und Android abspielen. Höchstens fünf Minuten.
 */
class VoiceRecorder(private val context: Context) {
    private var recorder: MediaRecorder? = null
    private var file: File? = null
    private var began = 0L

    val active: Boolean get() = recorder != null

    /** Sekunden seit dem Start. */
    val seconds: Int get() = if (recorder == null) 0 else ((SystemClock.elapsedRealtime() - began) / 1000).toInt()

    /** Startet die Aufnahme in `target`. false = dieses Gerät kann gerade nicht aufnehmen. */
    fun start(target: File): Boolean {
        if (recorder != null) return true
        @Suppress("DEPRECATION")
        val r = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) MediaRecorder(context) else MediaRecorder()
        return try {
            r.setAudioSource(MediaRecorder.AudioSource.MIC)
            r.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
            r.setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
            r.setAudioChannels(1)
            r.setAudioSamplingRate(44_100)
            r.setAudioEncodingBitRate(48_000)
            r.setOutputFile(target.absolutePath)
            r.prepare()
            r.start()
            recorder = r
            file = target
            began = SystemClock.elapsedRealtime()
            true
        } catch (e: Exception) {
            // Kein Mikrofon, belegt oder vom System gesperrt: nichts stürzt ab, die Ansicht sagt es.
            runCatching { r.release() }
            target.delete()
            false
        }
    }

    /** Beendet die Aufnahme. Mit `keep` kommen Datei und Dauer zurück, sonst wird sie verworfen. */
    fun stop(keep: Boolean): Pair<File, Int>? {
        val r = recorder ?: return null
        val f = file
        val ms = SystemClock.elapsedRealtime() - began
        // stop() wirft, wenn noch nichts aufgenommen wurde.
        val ok = runCatching { r.stop() }.isSuccess
        runCatching { r.release() }
        recorder = null
        file = null
        // Unter einer Sekunde war es ein Versehen.
        if (!keep || !ok || f == null || ms < 700 || f.length() == 0L) {
            f?.delete()
            return null
        }
        return f to (ms / 1000.0).roundToInt().coerceIn(1, MAX)
    }

    companion object {
        const val MAX = 300
    }
}

/** Spielt Sprachnachrichten ab. Es läuft immer nur eine: eine neue hält die alte an. */
object VoicePlayer {
    /** Datei, die geladen ist (spielt oder ist angehalten). */
    var current by mutableStateOf<String?>(null)
        private set
    var playing by mutableStateOf(false)
        private set
    var position by mutableIntStateOf(0)
        private set
    var duration by mutableIntStateOf(0)
        private set

    private var player: MediaPlayer? = null

    /** Abspielen oder anhalten. false = das Gerät kann die Datei nicht abspielen. Auf dem Haupt-Thread rufen. */
    suspend fun toggle(id: String, file: File): Boolean {
        val now = player
        if (current == id && now != null) {
            return runCatching {
                if (now.isPlaying) {
                    now.pause()
                    playing = false
                } else {
                    now.start()
                    playing = true
                }
            }.isSuccess.also { if (!it) stop() }
        }
        stop()
        val p = MediaPlayer()
        return try {
            p.setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
            p.setDataSource(file.absolutePath)
            withContext(Dispatchers.IO) { p.prepare() }
            // Inzwischen wurde etwas anderes gestartet: dann gilt das.
            if (player != null) {
                p.release()
                return true
            }
            p.setOnCompletionListener { stop() }
            p.setOnErrorListener { _, _, _ ->
                stop()
                true
            }
            player = p
            current = id
            duration = p.duration.coerceAtLeast(0)
            position = 0
            p.start()
            playing = true
            true
        } catch (e: Exception) {
            runCatching { p.release() }
            false
        }
    }

    /** Stand der Wiedergabe nachziehen. */
    fun tick() {
        val p = player ?: return
        runCatching { if (p.isPlaying) position = p.currentPosition }
    }

    fun pause() {
        val p = player ?: return
        runCatching { if (p.isPlaying) p.pause() }
        playing = false
    }

    fun stop() {
        val p = player
        player = null
        current = null
        playing = false
        position = 0
        duration = 0
        if (p != null) runCatching { p.release() }
    }
}

/** Sprachnachricht in der Nachricht: abspielen, anhalten, Fortschritt und Dauer. Langes Drücken öffnet das Nachrichten-Menü. */
@OptIn(ExperimentalFoundationApi::class)
@Composable
fun VoiceNote(vm: MainViewModel, file: ChatFile, mine: Boolean, onLong: () -> Unit) {
    val c = Schifta.colors
    val scope = rememberCoroutineScope()
    var busy by remember(file.id) { mutableStateOf(false) }
    var bad by remember(file.id) { mutableStateOf(false) }
    val active = VoicePlayer.current == file.id
    val playing = active && VoicePlayer.playing
    val total = if (active && VoicePlayer.duration > 0) VoicePlayer.duration / 1000f else (file.secs ?: 0).toFloat()
    val at = if (active) VoicePlayer.position / 1000f else 0f
    val part = if (total > 0f) (at / total).coerceIn(0f, 1f) else 0f

    LaunchedEffect(playing) {
        while (playing) {
            VoicePlayer.tick()
            delay(100)
        }
    }

    val toggle: () -> Unit = {
        if (!busy) {
            scope.launch {
                busy = true
                val local = if (active) File("") else vm.voiceFile(file.id)
                busy = false
                when {
                    // Nicht geladen: das liegt am Netz, nicht an der Datei.
                    local == null -> vm.say(UiText.Res(R.string.file_failed))
                    !VoicePlayer.toggle(file.id, local) -> bad = true
                    else -> bad = false
                }
            }
        }
    }

    Row(
        verticalAlignment = Alignment.CenterVertically,
        modifier = Modifier
            .width(264.dp)
            .alpha(if (bad) 0.75f else 1f)
            .clip(RoundedCornerShape(22.dp))
            .background(if (mine) c.accentSoft else c.card)
            .combinedClickable(
                role = Role.Button,
                onClickLabel = stringResource(if (playing) R.string.voice_pause else R.string.voice_play),
                onLongClick = onLong,
                onClick = toggle,
            )
            .padding(10.dp),
    ) {
        Box(Modifier.size(44.dp).clip(RoundedCornerShape(14.dp)).background(c.buttonBg), contentAlignment = Alignment.Center) {
            when {
                busy -> CircularProgressIndicator(color = c.buttonFg, strokeWidth = 2.5.dp, modifier = Modifier.size(20.dp))
                playing -> PauseGlyph(c.buttonFg, size = 18.dp)
                else -> Icon(Icons.Filled.PlayArrow, contentDescription = null, tint = c.buttonFg, modifier = Modifier.size(26.dp))
            }
        }
        Spacer(Modifier.width(12.dp))
        Column(Modifier.weight(1f)) {
            Text(stringResource(R.string.voice_message), style = MaterialTheme.typography.titleSmall, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
            if (bad) {
                Text(stringResource(R.string.voice_bad), style = MaterialTheme.typography.bodySmall, color = c.soft)
            } else {
                Box(Modifier.padding(top = 7.dp, bottom = 5.dp).fillMaxWidth().height(4.dp).clip(CircleShape).background(c.ink.copy(alpha = 0.16f))) {
                    Box(Modifier.fillMaxWidth(part).fillMaxHeight().clip(CircleShape).background(c.ink))
                }
            }
        }
        Spacer(Modifier.width(10.dp))
        Text(
            voiceClock((if (active && (playing || at > 0f)) at else total).toInt()),
            style = MaterialTheme.typography.labelMedium,
            color = c.soft,
        )
    }
}

/** Zitat über einer Antwort: wer es geschrieben hat und zwei Zeilen davon. Tipp springt zum Original. */
@Composable
fun QuoteChip(quote: ChatReply, mine: Boolean, self: Boolean = false, onClick: () -> Unit) {
    val c = Schifta.colors
    Row(
        Modifier
            .widthIn(max = 300.dp)
            .height(IntrinsicSize.Min)
            .clip(RoundedCornerShape(16.dp))
            .background(if (mine) c.accentSoft else c.card)
            .clickable(role = Role.Button, onClick = onClick)
            .padding(horizontal = 12.dp, vertical = 8.dp),
    ) {
        Box(Modifier.width(3.dp).fillMaxHeight().clip(CircleShape).background(c.ink.copy(alpha = 0.5f)))
        Spacer(Modifier.width(10.dp))
        Column {
            Text(if (self) stringResource(R.string.nello_me) else quote.fromName.substringBefore(' '), style = MaterialTheme.typography.labelMedium, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(quote.text, style = MaterialTheme.typography.bodySmall, color = c.soft, maxLines = 2, overflow = TextOverflow.Ellipsis)
        }
    }
}

/** Über dem Eingabefeld: worauf gerade geantwortet wird, mit X zum Verwerfen. */
@Composable
fun ReplyBar(name: String, text: String, modifier: Modifier = Modifier, self: Boolean = false, onCancel: () -> Unit) {
    val c = Schifta.colors
    Row(
        verticalAlignment = Alignment.CenterVertically,
        modifier = modifier
            .fillMaxWidth()
            .height(IntrinsicSize.Min)
            .clip(RoundedCornerShape(18.dp))
            .background(c.fill)
            .padding(start = 12.dp, top = 6.dp, bottom = 6.dp, end = 2.dp),
    ) {
        Box(Modifier.width(3.dp).fillMaxHeight().padding(vertical = 3.dp).clip(CircleShape).background(c.accent))
        Spacer(Modifier.width(10.dp))
        Column(Modifier.weight(1f)) {
            Text(if (self) stringResource(R.string.reply_self) else stringResource(R.string.reply_to, name), style = MaterialTheme.typography.labelMedium, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(text, style = MaterialTheme.typography.bodySmall, color = c.soft, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        val label = stringResource(R.string.reply_cancel)
        Box(
            Modifier.size(44.dp).clip(CircleShape).clickable(role = Role.Button, onClickLabel = label, onClick = onCancel),
            contentAlignment = Alignment.Center,
        ) {
            Icon(Icons.Filled.Close, contentDescription = label, tint = c.soft, modifier = Modifier.size(18.dp))
        }
    }
}

/** Eine Sprachnachricht ging nicht raus: ruhiger Kasten in 10 % Rot, noch einmal senden oder verwerfen. */
@Composable
fun VoiceUnsentBar(secs: Int, modifier: Modifier = Modifier, onRetry: () -> Unit, onDiscard: () -> Unit) {
    val c = Schifta.colors
    Column(modifier.fillMaxWidth().clip(RoundedCornerShape(18.dp)).background(c.danger.copy(alpha = 0.10f)).padding(top = 12.dp)) {
        Text(
            stringResource(R.string.voice_message) + " · " + voiceClock(secs) + " · " + stringResource(R.string.voice_unsent),
            style = MaterialTheme.typography.labelMedium,
            color = c.danger,
            modifier = Modifier.padding(horizontal = 16.dp),
        )
        Row(verticalAlignment = Alignment.CenterVertically) {
            TextKey(stringResource(R.string.voice_resend), onRetry)
            TextKey(stringResource(R.string.voice_cancel), onDiscard, color = c.soft)
        }
    }
}

/** Aufnahme läuft: roter Punkt, Dauer und ein Wort dazu, in der Fläche des Eingabefelds. */
@Composable
fun RecordingField(seconds: Int, modifier: Modifier = Modifier) {
    val c = Schifta.colors
    var dim by remember { mutableStateOf(false) }
    // Der Punkt blinkt ruhig im Sekundentakt; ohne Animation des Systems steht er einfach.
    LaunchedEffect(Unit) {
        while (true) {
            delay(600)
            dim = !dim
        }
    }
    Row(
        verticalAlignment = Alignment.CenterVertically,
        modifier = modifier.clip(RoundedCornerShape(22.dp)).background(c.fill).height(56.dp).padding(horizontal = 16.dp),
    ) {
        Box(Modifier.size(10.dp).alpha(if (dim) 0.3f else 1f).clip(CircleShape).background(c.danger))
        Spacer(Modifier.width(10.dp))
        Text(voiceClock(seconds), style = MaterialTheme.typography.titleMedium, color = c.ink)
        Spacer(Modifier.width(10.dp))
        Text(stringResource(R.string.voice_on), style = MaterialTheme.typography.bodyLarge, color = c.soft, maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
}
