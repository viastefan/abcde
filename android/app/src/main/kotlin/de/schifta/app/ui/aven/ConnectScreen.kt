package de.schifta.app.ui.aven

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import androidx.annotation.DrawableRes
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.platform.LocalContext
import de.schifta.app.ui.theme.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import de.schifta.app.R
import de.schifta.app.core.AiActivity
import de.schifta.app.core.AiToken
import de.schifta.app.core.Connectors
import de.schifta.app.core.Fmt
import de.schifta.app.ui.Intents
import de.schifta.app.ui.MainViewModel
import de.schifta.app.ui.UiText
import de.schifta.app.ui.components.LoadingBox
import de.schifta.app.ui.components.Page
import de.schifta.app.ui.components.PrimaryButton
import de.schifta.app.ui.components.QuietButton
import de.schifta.app.ui.components.SchiftaField
import de.schifta.app.ui.components.SchiftaSheet
import de.schifta.app.ui.components.SectionTitle
import de.schifta.app.ui.components.SoftCard
import de.schifta.app.ui.components.TextKey
import de.schifta.app.ui.components.VSpace
import de.schifta.app.ui.home.appLocale
import de.schifta.app.ui.theme.Schifta
import kotlinx.coroutines.launch

/** „KI verbinden" für die Leitung: Claude, ChatGPT und Gemini arbeiten über den Konnektor mit Stundello. */
@Composable
fun ConnectScreen(vm: MainViewModel, onClose: () -> Unit) {
    val c = Schifta.colors
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var data by remember { mutableStateOf<Connectors?>(null) }
    var activity by remember { mutableStateOf(emptyList<AiActivity>()) }
    var label by remember { mutableStateOf("") }
    var made by remember { mutableStateOf<String?>(null) }
    var revoke by remember { mutableStateOf<AiToken?>(null) }
    var busy by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) {
        data = vm.loadConnectors()
        activity = vm.aiActivity()
    }
    val locale = appLocale()
    val day: (String) -> String = { iso -> Fmt.localDate(iso)?.let { Fmt.dateMedium(it, locale) }.orEmpty() }
    val copy: (String, Boolean) -> Unit = { text, secret ->
        copyText(context, text, secret)
        vm.say(UiText.Res(R.string.copied))
    }

    Page(stringResource(R.string.connect_title), onClose = onClose) {
        val d = data
        if (d == null) {
            LoadingBox()
            return@Page
        }
        Text(stringResource(R.string.connect_head), style = MaterialTheme.typography.headlineSmall, color = c.ink)
        VSpace(16.dp)
        // 1. Adresse kopieren
        SoftCard {
            Step(1, stringResource(R.string.connect_step_copy))
            VSpace(12.dp)
            Text(d.mcpUrl.orEmpty(), style = MaterialTheme.typography.titleMedium, color = c.ink)
            VSpace(16.dp)
            PrimaryButton(stringResource(R.string.connect_copy), { d.mcpUrl?.let { copy(it, false) } })
        }
        VSpace(12.dp)
        // 2. In der eigenen KI eintragen
        SoftCard {
            Step(2, stringResource(R.string.connect_step_open))
            VSpace(14.dp)
            Client("Claude", R.drawable.brand_claude) { Intents.openUrl(context, "https://claude.ai/settings/connectors") }
            Client("ChatGPT", R.drawable.brand_openai) { Intents.openUrl(context, "https://chatgpt.com/#settings/Connectors") }
            Client("Gemini", R.drawable.brand_gemini) { Intents.openUrl(context, "https://gemini.google.com/") }
        }
        VSpace(12.dp)
        // 3. Anmelden, dann weiß die KI mit dem Text unten, was sie darf
        SoftCard {
            Step(3, stringResource(R.string.connect_step_allow))
            VSpace(16.dp)
            QuietButton(stringResource(R.string.connect_prompt), { d.masterPrompt?.let { copy(it, false) } }, Modifier.fillMaxWidth())
        }

        SectionTitle(stringResource(R.string.connect_access), Modifier.padding(top = 30.dp, bottom = 12.dp))
        made?.let { token ->
            SoftCard(color = c.accentSoft) {
                Text(stringResource(R.string.connect_once), style = MaterialTheme.typography.titleMedium, color = c.ink)
                VSpace(8.dp)
                Text(token, style = MaterialTheme.typography.bodyMedium, color = c.ink)
                VSpace(14.dp)
                PrimaryButton(stringResource(R.string.copy), { copy(token, true) })
            }
            VSpace(12.dp)
        }
        SoftCard {
            d.tokens.filter { it.active }.forEach { t ->
                Row(Modifier.fillMaxWidth().padding(bottom = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(t.label, style = MaterialTheme.typography.titleMedium, color = c.ink)
                        Text(
                            t.lastUsedAt?.let { stringResource(R.string.connect_used, day(it)) } ?: stringResource(R.string.connect_unused),
                            style = MaterialTheme.typography.bodyMedium,
                            color = c.soft,
                        )
                    }
                    TextKey(stringResource(R.string.connect_revoke), { revoke = t }, color = c.danger)
                }
            }
            SchiftaField(label, { label = it.take(40) }, stringResource(R.string.connect_name))
            VSpace(12.dp)
            QuietButton(
                stringResource(R.string.connect_create),
                {
                    busy = true
                    scope.launch {
                        vm.connectorAction("token.create", "label", label.trim().ifBlank { "KI" })?.let {
                            made = it.token
                            label = ""
                            data = vm.loadConnectors() ?: data
                        }
                        busy = false
                    }
                },
                Modifier.fillMaxWidth(),
                enabled = !busy,
            )
        }
        if (activity.isNotEmpty()) {
            SectionTitle(stringResource(R.string.connect_activity), Modifier.padding(top = 30.dp, bottom = 12.dp))
            SoftCard {
                activity.take(12).forEachIndexed { i, a ->
                    if (i > 0) VSpace(14.dp)
                    Text(a.title, style = MaterialTheme.typography.titleMedium, color = if (a.status == "fehler") c.danger else c.ink)
                    val sub = listOfNotNull(a.client, a.updatedAt?.let { day(it) + ", " + Fmt.time(it) }).joinToString(", ")
                    if (sub.isNotBlank()) Text(sub, style = MaterialTheme.typography.bodyMedium, color = c.soft)
                }
            }
        }
    }

    revoke?.let { t ->
        SchiftaSheet(onDismiss = { if (!busy) revoke = null }, title = stringResource(R.string.connect_revoke_title)) {
            Text(stringResource(R.string.connect_revoke_text, t.label), style = MaterialTheme.typography.titleLarge, color = c.soft)
            VSpace(20.dp)
            PrimaryButton(stringResource(R.string.connect_revoke), {
                busy = true
                scope.launch {
                    if (vm.connectorAction("token.revoke", "id", t.id) != null) data = vm.loadConnectors() ?: data
                    busy = false
                    revoke = null
                }
            }, loading = busy, danger = true)
        }
    }
}

@Composable
private fun Step(number: Int, text: String) {
    val c = Schifta.colors
    Row(verticalAlignment = Alignment.CenterVertically) {
        Box(Modifier.size(34.dp).clip(CircleShape).background(c.buttonBg), contentAlignment = Alignment.Center) {
            Text("$number", style = MaterialTheme.typography.titleSmall, color = c.buttonFg)
        }
        Spacer(Modifier.width(12.dp))
        Text(text, style = MaterialTheme.typography.titleLarge, color = c.ink)
    }
}

@Composable
private fun Client(name: String, @DrawableRes mark: Int, onClick: () -> Unit) {
    val c = Schifta.colors
    Row(
        Modifier.padding(bottom = 8.dp).fillMaxWidth().clip(RoundedCornerShape(26.dp)).background(c.paper).clickable(role = Role.Button, onClick = onClick).heightIn(min = 68.dp).padding(start = 12.dp, end = 18.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(Modifier.size(46.dp).clip(CircleShape).background(if (c.isDark) Color(0xFF22252A) else Color.White), contentAlignment = Alignment.Center) {
            // Das schwarze ChatGPT-Zeichen nimmt die Schriftfarbe an, sonst verschwindet es im Dunkeln (Stefan, 28.12.2026, 10:01).
            Image(painterResource(mark), contentDescription = null, modifier = Modifier.size(27.dp), colorFilter = if (mark == R.drawable.brand_openai) ColorFilter.tint(c.ink) else null)
        }
        Spacer(Modifier.width(14.dp))
        Text(name, style = MaterialTheme.typography.titleMedium, color = c.ink, modifier = Modifier.weight(1f))
        Text(stringResource(R.string.open), style = MaterialTheme.typography.titleSmall, color = c.soft)
    }
}

/** [secret]: ab Android 13 zeigt die Vorschau den Inhalt dann nicht an. */
private fun copyText(context: Context, text: String, secret: Boolean) {
    val clip = ClipData.newPlainText("Stundello", text)
    if (secret) clip.description.extras = android.os.PersistableBundle().apply { putBoolean("android.content.extra.IS_SENSITIVE", true) }
    (context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager).setPrimaryClip(clip)
}
