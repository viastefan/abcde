package de.schifta.app.ui.aven

import android.net.Uri
import androidx.annotation.DrawableRes
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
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
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.ColorMatrix
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import de.schifta.app.R
import de.schifta.app.core.AiActivities
import de.schifta.app.core.AiActivity
import de.schifta.app.core.AiLink
import de.schifta.app.core.Fmt
import de.schifta.app.ui.Intents
import de.schifta.app.ui.components.Avatar
import de.schifta.app.ui.components.AvenIris
import de.schifta.app.ui.components.NameLine
import de.schifta.app.ui.components.PrimaryButton
import de.schifta.app.ui.components.QuietButton
import de.schifta.app.ui.components.SchiftaSheet
import de.schifta.app.ui.components.VSpace
import de.schifta.app.ui.components.isCalm
import de.schifta.app.ui.home.appLocale
import de.schifta.app.ui.theme.LiveGreen
import de.schifta.app.ui.theme.Schifta
import de.schifta.app.ui.theme.cardGround
import de.schifta.app.ui.theme.painterResource
import java.util.Locale

// Die eigene KI an Stundello, wie `KiLink.swift` auf dem iPhone (Stefan, 31.12.2026, 10:54): verbunden heißt farbig mit grünem Punkt,
// nicht verbunden heißt blass. Was sie einträgt, hat einen Nachweis: angelegt, verschickt, Nummer im Schichtprotokoll.

/** Eine KI, die sich verbinden lässt. [setup]: dort wird der Konnektor eingetragen. [chat]: neues Gespräch; [takesText]: der Satz geht gleich mit. */
class KiBrand(val key: String, val name: String, @param:DrawableRes val mark: Int, val setup: String, val chat: String, val takesText: Boolean, val inked: Boolean = false) {
    fun address(text: String): String = if (takesText) Uri.parse(chat).buildUpon().appendQueryParameter("q", text).build().toString() else chat

    companion object {
        val all = listOf(
            KiBrand("claude", "Claude", R.drawable.brand_claude, "https://claude.ai/customize/connectors", "https://claude.ai/new", true),
            KiBrand("chatgpt", "ChatGPT", R.drawable.brand_openai, "https://chatgpt.com/plugins", "https://chatgpt.com/", true, inked = true),
            KiBrand("gemini", "Gemini", R.drawable.brand_gemini, "https://gemini.google.com/", "https://gemini.google.com/app", false),
            KiBrand("muse", "Muse", R.drawable.brand_meta, "https://muse.ai/", "https://muse.ai/", false),
            KiBrand("cursor", "Cursor", R.drawable.brand_cursor, "https://cursor.com/settings", "https://cursor.com/", false, inked = true),
        )

        fun of(key: String?): KiBrand? = key?.lowercase()?.let { k -> all.firstOrNull { it.key == if (k == "codex") "chatgpt" else k } }

        /** Aus einem freien Namen, solange der Server das Kürzel noch nicht mitschickt. */
        fun guess(text: String): String {
            val s = text.lowercase()
            return when {
                "muse" in s || "meta" in s -> "muse"
                "claude" in s || "anthropic" in s -> "claude"
                "chatgpt" in s || "openai" in s || "codex" in s -> "chatgpt"
                "cursor" in s -> "cursor"
                "gemini" in s || "google" in s -> "gemini"
                else -> "ki"
            }
        }
    }
}

private val AiLink.brand: String get() = (key ?: KiBrand.guess("${client.orEmpty()} ${label.orEmpty()}")).let { if (it == "codex") "chatgpt" else it }

/** Nur eigene Verbindungen färben: die eines Kollegen nützt dieser Person nichts. */
fun AiActivities?.link(key: String): AiLink? = this?.connections.orEmpty().filter { it.mine && it.brand == key }.maxByOrNull { it.lastUsedAt.orEmpty() }

/** Das Zeichen einer KI. Schwarze Zeichen nehmen die Schriftfarbe an (Stefan, 28.12.2026, 10:01); [on] aus heißt blass und grau. */
@Composable
fun KiLogo(key: String?, size: Dp = 20.dp, on: Boolean = true) {
    val c = Schifta.colors
    val b = KiBrand.of(key)
    val dim = Modifier.size(size).alpha(if (on) 1f else 0.32f)
    if (b == null) Icon(painterResource(R.drawable.ic_link), contentDescription = null, tint = c.ink, modifier = dim)
    else Image(
        painterResource(b.mark), contentDescription = null, modifier = dim,
        colorFilter = if (b.inked) ColorFilter.tint(c.ink) else if (on) null else ColorFilter.colorMatrix(ColorMatrix().apply { setToSaturation(0f) }),
    )
}

/** Grüner Punkt mit ruhigem Atem. */
@Composable
private fun KiDot() {
    val calm = isCalm()
    val run = rememberInfiniteTransition(label = "ki")
    val at by run.animateFloat(1f, 0.45f, infiniteRepeatable(tween(1_100), RepeatMode.Reverse), label = "atem")
    Box(Modifier.size(9.dp).alpha(if (calm) 1f else at).clip(CircleShape).background(LiveGreen))
}

/** Vier KIs als Kacheln: blass, solange nichts verbunden ist; farbig mit grünem Punkt, sobald die Verbindung steht. */
@Composable
fun KiTiles(ki: AiActivities?, onTap: (KiBrand) -> Unit) {
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        KiBrand.all.take(4).chunked(2).forEach { pair ->
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) { pair.forEach { b -> KiTile(b, ki.link(b.key), Modifier.weight(1f)) { onTap(b) } } }
        }
    }
}

@Composable
private fun KiTile(b: KiBrand, link: AiLink?, modifier: Modifier, onTap: () -> Unit) {
    val c = Schifta.colors
    val on = link != null
    val state = when {
        link == null -> stringResource(R.string.ki_connect)
        Fmt.localDate(link.lastUsedAt) == Fmt.today() -> stringResource(R.string.ki_connected) + ", " + Fmt.time(link.lastUsedAt)
        else -> stringResource(R.string.ki_connected)
    }
    Column(modifier.cardGround(RoundedCornerShape(24.dp)).clickable(role = Role.Button, onClick = onTap).heightIn(min = 118.dp).padding(16.dp)) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.Top) {
            KiLogo(b.key, 32.dp, on)
            Spacer(Modifier.weight(1f))
            if (on) KiDot()
        }
        VSpace(14.dp)
        Text(b.name, style = MaterialTheme.typography.titleMedium, color = c.ink, maxLines = 1)
        NameLine(state, MaterialTheme.typography.bodyMedium, if (on) (if (c.isDark) Color(0xFF8FE3A8) else Color(0xFF176B34)) else c.soft)
    }
}

/**
 * Jede KI hat ihren eigenen Weg, und nicht jede lässt es überall zu. Das steht hier in drei Schritten, bevor jemand vergeblich sucht
 * (Stand der Anbieter: 31.12.2026). ChatGPT, Gemini und Cursor nehmen eigene Verbindungen nur am Rechner an.
 */
@Composable
fun KiHowSheet(b: KiBrand, address: String, onCopy: (String) -> Unit, onDismiss: () -> Unit) {
    val c = Schifta.colors
    val context = LocalContext.current
    val last = stringResource(R.string.ki_how_last)
    val steps = when (b.key) {
        "claude" -> listOf(stringResource(R.string.ki_how_claude_1), stringResource(R.string.ki_how_claude_2), last)
        "chatgpt" -> listOf(stringResource(R.string.ki_how_gpt_1), stringResource(R.string.ki_how_gpt_2), last)
        "gemini" -> listOf(stringResource(R.string.ki_how_gemini_1), stringResource(R.string.ki_how_gemini_2), last)
        "muse" -> listOf(stringResource(R.string.ki_how_muse_1), stringResource(R.string.ki_how_muse_2), last)
        else -> listOf(stringResource(R.string.ki_how_any_1), stringResource(R.string.ki_how_any_2), last)
    }
    val note = when (b.key) {
        "claude" -> stringResource(R.string.ki_note_claude)
        "chatgpt" -> stringResource(R.string.ki_note_gpt)
        "gemini" -> stringResource(R.string.ki_note_gemini)
        else -> null
    }
    val words = if (b.key == "muse") stringResource(R.string.ki_muse_words, address) else address
    SchiftaSheet(onDismiss = onDismiss, title = stringResource(R.string.ki_how_title, b.name)) {
        steps.forEachIndexed { i, s ->
            Row(Modifier.padding(bottom = 14.dp), horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                Text("${i + 1}", style = MaterialTheme.typography.titleLarge, color = c.faint, modifier = Modifier.width(16.dp))
                Text(s, style = MaterialTheme.typography.bodyLarge, color = c.ink, modifier = Modifier.weight(1f).padding(top = 1.dp))
            }
        }
        if (note != null) Text(note, style = MaterialTheme.typography.bodyMedium, color = c.soft)
        VSpace(20.dp)
        if (b.key in setOf("chatgpt", "gemini", "cursor")) {
            PrimaryButton(stringResource(R.string.ki_send_me), { Intents.shareText(context, address) })
            VSpace(10.dp)
            QuietButton(stringResource(R.string.connect_copy), {
                onCopy(address)
                onDismiss()
            }, Modifier.fillMaxWidth())
        } else PrimaryButton(stringResource(if (b.key == "muse") R.string.ki_copy_words else R.string.ki_copy_open), {
            onCopy(words)
            onDismiss()
            Intents.openUrl(context, b.setup)
        })
    }
}

/** Kurz, was geschehen ist, ohne den Satz des Servers. */
@Composable
fun AiActivity.did(): String = stringResource(
    if (failed) R.string.ki_did_failed else when (tool) {
        "schifta_schedule_create" -> R.string.ki_did_shift
        "schifta_schedule_move" -> R.string.ki_did_move
        "schifta_plan_auto", "schifta_plan_propose" -> R.string.ki_did_plan
        "schifta_material_order" -> R.string.ki_did_material
        "schifta_absence_request" -> R.string.ki_did_absence
        "schifta_site_create" -> R.string.ki_did_site
        "schifta_correction_create" -> R.string.ki_did_correction
        "schifta_complaint_create" -> R.string.ki_did_complaint
        "schifta_announcement_create" -> R.string.ki_did_announce
        "schifta_note_create" -> R.string.ki_did_note
        "schifta_task_create" -> R.string.ki_did_task
        "schifta_chat_send" -> R.string.ki_did_chat
        else -> if (ref?.type == "task") R.string.ki_did_task_change else if (ref != null) R.string.ki_did_move else R.string.ki_did_any
    },
)

/** Vorname (oder „Ich") und Ort; ohne Verweis der Satz des Servers. */
@Composable
private fun AiActivity.line(me: String): String {
    val r = ref ?: return title
    val who = if (r.email.equals(me, ignoreCase = true)) stringResource(R.string.nello_me) else r.first
    return listOf(who, r.place.orEmpty()).filter { it.isNotBlank() }.joinToString(", ").ifBlank { title }
}

/** Ein Eintrag der eigenen KI als Zeile: ihr Zeichen, was sie getan hat, für wen und wo. Ein Tipp zeigt den Nachweis. */
@Composable
fun KiRow(x: AiActivity, me: String, locale: Locale, modifier: Modifier = Modifier, onClick: () -> Unit) {
    val c = Schifta.colors
    val date = Fmt.localDate(x.at)
    Row(
        modifier.fillMaxWidth().clip(RoundedCornerShape(18.dp)).clickable(role = Role.Button, onClick = onClick).heightIn(min = 60.dp).padding(horizontal = 8.dp, vertical = 6.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Box(Modifier.size(40.dp).clip(CircleShape).background(c.fill), contentAlignment = Alignment.Center) { KiLogo(x.clientKey ?: KiBrand.guess(x.client.orEmpty()), 24.dp) }
        Column(Modifier.weight(1f)) {
            NameLine(x.did(), MaterialTheme.typography.titleMedium, if (x.failed) c.danger else c.ink)
            NameLine(x.line(me), MaterialTheme.typography.bodyMedium, c.soft)
        }
        if (date != null) Text(if (date == Fmt.today()) Fmt.time(x.at) else Fmt.dayShort(date, locale), style = MaterialTheme.typography.bodySmall, color = c.soft, maxLines = 1)
    }
}

/** Beweis, dass es angekommen ist: von welcher KI, für wen, verschickt, im Plan, Nummer im Protokoll. */
@Composable
fun KiProofSheet(x: AiActivity, me: String, photo: (String) -> String?, onOpen: (() -> Unit)?, onDismiss: () -> Unit) {
    val c = Schifta.colors
    val locale = appLocale()
    val at = Fmt.localDate(x.at)
    SchiftaSheet(onDismiss = onDismiss, title = x.did()) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            KiLogo(x.clientKey ?: KiBrand.guess(x.client.orEmpty()), 24.dp)
            Text(
                (KiBrand.of(x.clientKey)?.name ?: x.client ?: "KI") + if (at == null) "" else ", " + Fmt.dayShort(at, locale) + " " + Fmt.time(x.at),
                style = MaterialTheme.typography.bodyMedium, color = c.soft,
            )
        }
        VSpace(16.dp)
        val r = x.ref
        if (r != null) Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(22.dp)).background(c.fill).padding(14.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            val mine = r.email.equals(me, ignoreCase = true)
            Avatar(r.name ?: r.email, size = 48.dp, photo = photo(r.email), email = r.email)
            Column(Modifier.weight(1f)) {
                NameLine(if (mine) stringResource(R.string.nello_me) else r.name?.takeIf { it.isNotBlank() } ?: r.email, MaterialTheme.typography.titleMedium, c.ink)
                if (!r.place.isNullOrBlank()) NameLine(r.place, MaterialTheme.typography.bodyMedium, c.soft)
            }
            Column(horizontalAlignment = Alignment.End) {
                Fmt.parseDay(r.date)?.let { Text(Fmt.dayShort(it, locale), style = MaterialTheme.typography.titleSmall, color = c.ink, maxLines = 1) }
                val span = listOfNotNull(r.startTime, r.endTime).filter { it.isNotBlank() }.joinToString(" – ")
                if (span.isNotEmpty()) Text(span, style = MaterialTheme.typography.bodyMedium, color = c.soft, maxLines = 1)
            }
        } else Text(x.title, style = MaterialTheme.typography.bodyLarge, color = c.ink)
        if (!x.failed) {
            VSpace(16.dp)
            Check(stringResource(if (r?.type == "task") R.string.ki_in_tasks else if (r != null) R.string.ki_in_plan else R.string.ki_in_app), Fmt.time(x.at))
            if (r?.told == true && r.first.isNotBlank()) Check(stringResource(R.string.ki_told, r.first), Fmt.time(x.at))
            x.proof?.let { Check(stringResource(R.string.ki_proof, it.no), it.sum) }
        }
        if (onOpen != null && r != null) {
            VSpace(18.dp)
            QuietButton(stringResource(if (r.type == "task") R.string.ki_open_tasks else R.string.ki_open_plan), {
                onDismiss()
                onOpen()
            }, Modifier.fillMaxWidth())
        }
    }
}

@Composable
private fun Check(text: String, value: String) {
    val c = Schifta.colors
    Row(Modifier.fillMaxWidth().padding(vertical = 6.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Icon(painterResource(R.drawable.ic_check), contentDescription = null, tint = if (c.isDark) Color(0xFF8FE3A8) else Color(0xFF176B34), modifier = Modifier.size(20.dp))
        NameLine(text, MaterialTheme.typography.bodyLarge, c.ink, Modifier.weight(1f))
        Text(value, style = MaterialTheme.typography.bodyMedium, color = c.soft, maxLines = 1)
    }
}

/** In Nello: das Zeichen der verbundenen KI. Gewählt, geht der nächste Satz an sie, und was sie einträgt, kommt hierher zurück. Ohne Verbindung steht hier nichts. */
@Composable
fun KiSwitch(ki: AiActivities?, via: String?, onPick: (String?) -> Unit, modifier: Modifier = Modifier) {
    val c = Schifta.colors
    val linked = KiBrand.all.filter { ki.link(it.key) != null }
    if (linked.isEmpty()) return
    Row(modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
        val pick: @Composable (String?, String, @Composable () -> Unit) -> Unit = { key, name, mark ->
            Box(
                Modifier.size(44.dp).clip(CircleShape).background(if (via == key) c.buttonBg.copy(alpha = 0.16f) else Color.Transparent).selectable(selected = via == key, role = Role.RadioButton) { onPick(key) }.semantics { contentDescription = name },
                contentAlignment = Alignment.Center,
            ) { mark() }
        }
        pick(null, "Nello") { AvenIris(24.dp) }
        linked.forEach { b -> pick(b.key, b.name) { KiLogo(b.key, 20.dp, on = via == b.key) } }
        Text(stringResource(R.string.ki_goes_to, KiBrand.of(via)?.name ?: "Nello"), style = MaterialTheme.typography.bodySmall, color = c.soft, maxLines = 1, modifier = Modifier.padding(start = 6.dp))
    }
}
