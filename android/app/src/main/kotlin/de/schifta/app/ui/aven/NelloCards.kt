package de.schifta.app.ui.aven

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import androidx.annotation.DrawableRes
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import de.schifta.app.R
import de.schifta.app.core.NelloItem
import de.schifta.app.core.NelloShow
import de.schifta.app.ui.components.Avatar
import de.schifta.app.ui.components.NameLine
import de.schifta.app.ui.home.PrioTag
import de.schifta.app.ui.home.SiteMark
import de.schifta.app.ui.home.SiteThumb
import de.schifta.app.ui.home.appLocale
import de.schifta.app.ui.theme.Schifta
import de.schifta.app.ui.theme.cardGround
import de.schifta.app.ui.theme.painterResource
import de.schifta.app.ui.times.DotDays
import java.time.LocalDate
import kotlinx.coroutines.delay

/**
 * Karten in Nellos Antworten, wie im Web (`NelloAnswer.tsx`) und auf dem iPhone (`NelloCards.swift`): Aufgaben, Menschen, eine Schicht oder
 * der Monat. [onTasks]: ein Tipp auf eine Aufgabe führt zu den Aufgaben.
 */
@Composable
fun NelloCard(show: NelloShow, photo: (String) -> String?, sites: List<String> = emptyList(), me: String = "", onTasks: (() -> Unit)? = null) {
    val c = Schifta.colors
    Column(Modifier.fillMaxWidth().cardGround(RoundedCornerShape(22.dp)).padding(6.dp)) {
        when (show.kind) {
            "tasks" -> show.items.forEach { x -> Entry(x.title, x.site, if (x.total > 1) "${x.done}/${x.total}" else "", day = x.day, late = x.late, onClick = onTasks, tail = { x.room?.let { PrioTag(it.index) } }) { SiteMark(x.site.ifBlank { x.title }, 38.dp) } }
            "people" -> show.items.forEach { x: NelloItem -> Person(x, sites.firstOrNull { it.equals(x.text, ignoreCase = true) }, x.email.equals(me, ignoreCase = true), photo(x.email)) }
            "shift" -> {
                Entry(show.site, show.day, "") { SiteMark(show.site, 44.dp) }
                Text(show.time.replace("–", " – "), style = MaterialTheme.typography.headlineLarge, color = c.ink, modifier = Modifier.padding(start = 10.dp, bottom = 12.dp, top = 4.dp))
            }
            "hours" -> runCatching { LocalDate.parse(show.month + "-01") }.getOrNull()?.let { from ->
                DotDays(from, show.days.entries.mapNotNull { (k, v) -> k.takeLast(2).toIntOrNull()?.let { it to v } }.toMap(), appLocale(), Modifier.padding(12.dp))
            }
        }
        if (show.more > 0) Text(stringResource(R.string.nello_more, show.more), style = MaterialTheme.typography.bodyMedium, color = c.soft, modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp))
    }
}

@Composable
private fun Person(x: NelloItem, site: String?, self: Boolean, photo: String?) {
    val c = Schifta.colors
    Row(Modifier.fillMaxWidth().heightIn(min = 86.dp).padding(start = 10.dp, end = 12.dp, top = 12.dp, bottom = 12.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp)) {
        // Steht im Text ein Objekt der Firma, zeigt die Zeile dessen Bild und das Gesicht daran (Stefan, 31.12.2026, 05:22).
        if (site != null) Box(Modifier.size(70.dp)) {
            SiteThumb(site, size = 62.dp)
            Avatar(x.name, Modifier.align(Alignment.BottomEnd), size = 32.dp, photo = photo, email = x.email)
        } else Avatar(x.name, size = 56.dp, photo = photo, email = x.email)
        Column(Modifier.weight(1f)) {
            NameLine(if (self) stringResource(R.string.nello_me) else x.name, MaterialTheme.typography.titleMedium, c.ink)
            if (site != null) NameLine(site, MaterialTheme.typography.bodyMedium, c.soft)
            else if (x.text.isNotBlank()) Text(x.text, style = MaterialTheme.typography.bodyMedium, color = c.soft, maxLines = 2, overflow = TextOverflow.Ellipsis)
            if (x.value.isNotBlank()) Row(Modifier.padding(top = 2.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                Icon(painterResource(R.drawable.ic_clock), contentDescription = null, tint = c.soft, modifier = Modifier.size(15.dp))
                Text(x.value.replace("–", " – "), style = MaterialTheme.typography.titleSmall, color = c.ink, maxLines = 1)
            }
        }
    }
}

@Composable
private fun Entry(title: String, small: String, value: String, day: String = "", late: Boolean = false, onClick: (() -> Unit)? = null, tail: @Composable () -> Unit = {}, lead: @Composable () -> Unit) {
    val c = Schifta.colors
    val press = if (onClick == null) Modifier else Modifier.clip(RoundedCornerShape(18.dp)).clickable(role = Role.Button, onClick = onClick)
    Row(Modifier.fillMaxWidth().then(press).heightIn(min = 54.dp).padding(start = 6.dp, end = 10.dp, top = 8.dp, bottom = 8.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        lead()
        Column(Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.titleSmall, color = c.ink, maxLines = 2, overflow = TextOverflow.Ellipsis)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                if (small.isNotBlank()) Text(small, style = MaterialTheme.typography.bodyMedium, color = c.soft, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f, fill = false))
                // Nur der Tag wird rot, nie das Objekt.
                if (day.isNotBlank()) Text(day, style = MaterialTheme.typography.bodyMedium, color = if (late) c.danger else c.soft, maxLines = 1)
            }
        }
        tail()
        if (value.isNotBlank()) Text(value, style = MaterialTheme.typography.titleSmall, color = c.ink, maxLines = 1)
    }
}

/** Wo Nello nachgesehen hat: die echten Schritte aus der Antwort, leise und aufklappbar. */
@Composable
fun NelloLooked(steps: List<String>) {
    val c = Schifta.colors
    var open by remember { mutableStateOf(false) }
    Column {
        Row(Modifier.clip(CircleShape).clickable(role = Role.Button) { open = !open }.heightIn(min = 40.dp).padding(end = 10.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(7.dp)) {
            Icon(painterResource(R.drawable.ic_search_line), contentDescription = null, tint = c.soft, modifier = Modifier.size(16.dp))
            Text(stringResource(R.string.nello_looked), style = MaterialTheme.typography.bodyMedium, color = c.soft)
        }
        if (open) steps.forEach { Text(it, style = MaterialTheme.typography.bodyMedium, color = c.soft, modifier = Modifier.padding(start = 23.dp, bottom = 5.dp)) }
    }
}

/** Leise Leiste unter der letzten Antwort: kopieren, vorlesen, noch einmal fragen, melden (Melden verlangt Google für KI-Antworten). */
@Composable
fun NelloAnswerBar(answer: String, reported: Boolean, onAgain: (() -> Unit)?, onReport: () -> Unit) {
    val context = LocalContext.current
    val locale = appLocale()
    var copied by remember { mutableStateOf(false) }
    var reading by remember { mutableStateOf(false) }
    var voice by remember { mutableStateOf<TextToSpeech?>(null) }
    LaunchedEffect(copied) {
        if (copied) {
            delay(1600)
            copied = false
        }
    }
    DisposableEffect(Unit) { onDispose { voice?.shutdown() } }
    val words = NelloText.plain(answer)
    val speak: (TextToSpeech) -> Unit = { t ->
        t.language = locale
        t.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
            override fun onStart(id: String?) = Unit
            override fun onDone(id: String?) { reading = false }

            @Deprecated("Deprecated in Java")
            override fun onError(id: String?) { reading = false }
        })
        reading = t.speak(words.replace("•", ""), TextToSpeech.QUEUE_FLUSH, null, "nello") == TextToSpeech.SUCCESS
    }
    Row(Modifier.offset(x = (-12).dp)) {
        BarKey(if (copied) R.drawable.ic_check else R.drawable.ic_copy, stringResource(if (copied) R.string.nello_copied else R.string.nello_copy)) {
            (context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager).setPrimaryClip(ClipData.newPlainText("Nello", words))
            copied = true
        }
        BarKey(if (reading) R.drawable.ic_stop else R.drawable.ic_read, stringResource(if (reading) R.string.nello_stop else R.string.nello_read)) {
            val now = voice
            when {
                reading -> {
                    now?.stop()
                    reading = false
                }
                now != null -> speak(now)
                else -> {
                    var made: TextToSpeech? = null
                    made = TextToSpeech(context) { ok -> if (ok == TextToSpeech.SUCCESS) made?.let(speak) }
                    voice = made
                }
            }
        }
        if (onAgain != null) BarKey(R.drawable.ic_again, stringResource(R.string.nello_again), onClick = onAgain)
        BarKey(R.drawable.ic_bad, stringResource(if (reported) R.string.aven_reported_short else R.string.aven_report), enabled = !reported, onClick = onReport)
    }
}

@Composable
private fun BarKey(@DrawableRes icon: Int, label: String, enabled: Boolean = true, onClick: () -> Unit) {
    Box(
        Modifier.size(44.dp).clip(CircleShape).clickable(enabled = enabled, role = Role.Button, onClick = onClick).alpha(if (enabled) 1f else 0.4f).semantics { contentDescription = label },
        contentAlignment = Alignment.Center,
    ) { Icon(painterResource(icon), contentDescription = null, tint = Schifta.colors.soft, modifier = Modifier.size(20.dp)) }
}
