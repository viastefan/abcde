package de.schifta.app.ui.aven

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import de.schifta.app.BuildConfig
import de.schifta.app.R
import de.schifta.app.core.AiActivity
import de.schifta.app.core.AiToken
import de.schifta.app.core.AiWish
import de.schifta.app.core.AiWishes
import de.schifta.app.core.Connectors
import de.schifta.app.core.Fmt
import de.schifta.app.ui.Intents
import de.schifta.app.ui.MainViewModel
import de.schifta.app.ui.UiText
import de.schifta.app.ui.components.LoadingBox
import de.schifta.app.ui.components.NameLine
import de.schifta.app.ui.components.NavRow
import de.schifta.app.ui.components.Page
import de.schifta.app.ui.components.Pill
import de.schifta.app.ui.components.PrimaryButton
import de.schifta.app.ui.components.QuietButton
import de.schifta.app.ui.components.RowGroup
import de.schifta.app.ui.components.SchiftaField
import de.schifta.app.ui.components.SchiftaSheet
import de.schifta.app.ui.components.SoftCard
import de.schifta.app.ui.components.TextKey
import de.schifta.app.ui.components.VSpace
import de.schifta.app.ui.home.StateTag
import de.schifta.app.ui.home.TagTone
import de.schifta.app.ui.home.appLocale
import de.schifta.app.ui.theme.Schifta
import de.schifta.app.ui.theme.cardGround
import de.schifta.app.ui.theme.painterResource
import kotlinx.coroutines.launch

private enum class Fold(val title: Int) {
    PROMPT(R.string.ki_prompt), ENTRIES(R.string.ki_entries), ACCESS(R.string.connect_access), KEY(R.string.ki_key), DONE(R.string.connect_activity),
}

/**
 * „KI verbinden", für jede Person mit den eigenen Rechten: Claude, ChatGPT, Gemini und Muse arbeiten über den Konnektor mit Stundello.
 * Aufbau wie am iPhone (`ConnectorsNativeView.swift`): zuerst, was auf ein Ja wartet, dann die eigene KI antippen, alles Weitere liegt
 * in fünf Zeilen dahinter. Verbunden heißt farbig mit grünem Punkt; nachgesehen wird beim Öffnen und beim Zurückkommen.
 */
@Composable
fun ConnectScreen(vm: MainViewModel, isLead: Boolean, onPlan: () -> Unit, onTasks: () -> Unit, onClose: () -> Unit) {
    val c = Schifta.colors
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val locale = appLocale()
    var data by remember { mutableStateOf<Connectors?>(null) }
    var failed by remember { mutableStateOf(false) }
    var wishes by remember { mutableStateOf<AiWishes?>(null) }
    var made by remember { mutableStateOf<String?>(null) }
    var how by remember { mutableStateOf<KiBrand?>(null) }
    var fold by rememberSaveable { mutableStateOf<Fold?>(null) }
    var proof by remember { mutableStateOf<AiActivity?>(null) }
    val ki by vm.ki.collectAsStateWithLifecycle()
    val company by vm.company.data.collectAsStateWithLifecycle()
    val me = vm.myEmail
    val load: () -> Unit = {
        scope.launch {
            failed = false
            vm.loadConnectors()?.let { data = it } ?: run { failed = data == null }
            vm.loadKi()
            vm.aiWishes()?.let { wishes = it }
        }
    }
    LifecycleResumeEffect(Unit) {
        load()
        onPauseOrDispose { }
    }
    val copy: (String, Boolean) -> Unit = { text, secret ->
        copyText(context, text, secret)
        vm.say(UiText.Res(R.string.copied))
    }

    Page(stringResource(R.string.connect_title), onClose = onClose) {
        val d = data
        if (d == null) {
            if (failed) SoftCard {
                Text(stringResource(R.string.error_network), style = MaterialTheme.typography.bodyLarge, color = c.ink)
                VSpace(16.dp)
                QuietButton(stringResource(R.string.retry), load)
            } else LoadingBox()
            return@Page
        }
        val address = d.mcpUrl ?: (BuildConfig.BASE_URL + "/api/mcp")
        wishes?.wishes.orEmpty().forEachIndexed { i, w -> WishCard(vm, w, first = i == 0) { wishes = it } }
        Text(stringResource(R.string.ki_head), style = MaterialTheme.typography.displaySmall, color = c.ink)
        Text(stringResource(R.string.ki_head_2), style = MaterialTheme.typography.bodyLarge, color = c.soft, modifier = Modifier.padding(top = 8.dp, bottom = 22.dp))
        // Verbunden: gleich ins Gespräch. Sonst das Blatt mit dem Weg für genau diese KI.
        KiTiles(ki) { b -> if (ki.link(b.key) != null) Intents.openUrl(context, b.chat) else how = b }
        VSpace(10.dp)
        Row(
            Modifier.fillMaxWidth().cardGround(RoundedCornerShape(24.dp)).clickable(role = Role.Button) { copy(address, false) }.heightIn(min = 66.dp).padding(horizontal = 18.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Column(Modifier.weight(1f)) {
                Text(stringResource(R.string.connect_copy), style = MaterialTheme.typography.titleMedium, color = c.ink)
                NameLine(address.removePrefix("https://"), MaterialTheme.typography.bodyMedium, c.soft)
            }
            Icon(painterResource(R.drawable.ic_copy), contentDescription = null, tint = c.ink, modifier = Modifier.size(20.dp))
        }
        // Planen und eintragen geht über die KI ab Plus. Das steht hier, bevor jemand es dort vergeblich versucht.
        if (isLead && (company?.company?.tarif ?: "free") == "free") Column(
            Modifier.padding(top = 18.dp).fillMaxWidth().clip(RoundedCornerShape(22.dp)).background(androidx.compose.ui.graphics.Color(if (c.isDark) 0xFF3A2F10 else 0xFFFFF7DD)).padding(16.dp),
        ) {
            StateTag(stringResource(R.string.ki_free), TagTone.YELLOW)
            Text(stringResource(R.string.ki_free_text), style = MaterialTheme.typography.bodyMedium, color = c.ink, modifier = Modifier.padding(top = 8.dp))
        }
        VSpace(26.dp)
        RowGroup {
            val active = d.tokens.count { it.active }
            NavRow(stringResource(Fold.PROMPT.title), { fold = Fold.PROMPT })
            NavRow(stringResource(Fold.ENTRIES.title), { fold = Fold.ENTRIES }, value = wishes?.let { stringResource(if (it.asks) R.string.ki_ask_first else R.string.ann_now) })
            NavRow(stringResource(Fold.ACCESS.title), { fold = Fold.ACCESS }, value = if (active == 0) null else stringResource(R.string.ki_active, active))
            NavRow(stringResource(Fold.KEY.title), { fold = Fold.KEY }, value = stringResource(when (d.aiMode) { "eigener-schluessel" -> R.string.ki_mode_own; "projekt-schluessel" -> R.string.ki_mode_app; else -> R.string.ki_mode_rules }))
            NavRow(stringResource(Fold.DONE.title), { fold = Fold.DONE })
        }
    }

    val d = data
    if (d != null) fold?.let { f ->
        SchiftaSheet(onDismiss = { fold = null }, title = stringResource(f.title)) {
            when (f) {
                Fold.PROMPT -> {
                    Text(stringResource(R.string.ki_prompt_text), style = MaterialTheme.typography.bodyLarge, color = c.soft)
                    VSpace(18.dp)
                    PrimaryButton(stringResource(R.string.connect_prompt), { d.masterPrompt?.let { copy(it, false) } }, enabled = d.masterPrompt != null)
                }
                Fold.ENTRIES -> {
                    val w = wishes
                    if (w != null) Entries(vm, w) { wishes = it }
                    else {
                        Text(stringResource(R.string.error_generic), style = MaterialTheme.typography.bodyLarge, color = c.ink)
                        VSpace(16.dp)
                        QuietButton(stringResource(R.string.retry), load)
                    }
                }
                Fold.ACCESS -> Access(vm, d, made, onMade = { made = it }, onCopy = copy) { data = it }
                Fold.KEY -> OwnKey(vm, d) { data = it }
                Fold.DONE -> {
                    val items = ki?.items.orEmpty()
                    if (items.isEmpty()) Text(stringResource(R.string.ki_done_none), style = MaterialTheme.typography.bodyLarge, color = c.soft)
                    items.take(30).forEach { x ->
                        KiRow(x, me, locale) {
                            fold = null
                            proof = x
                        }
                    }
                }
            }
        }
    }
    how?.let { b -> KiHowSheet(b, d?.mcpUrl ?: (BuildConfig.BASE_URL + "/api/mcp"), onCopy = { copy(it, false) }) { how = null } }
    proof?.let { x ->
        KiProofSheet(
            x, me, photo = { mail -> company?.members.orEmpty().firstOrNull { it.email.equals(mail, ignoreCase = true) }?.avatarUrl },
            onOpen = when (x.ref?.type) { "shift" -> onPlan; "task" -> onTasks; else -> null },
        ) { proof = null }
    }
}

/** Gilt „erst freigeben" für mich, weil ich es so will oder die Leitung es für alle eingestellt hat? */
private val AiWishes.asks: Boolean get() = own == "freigabe" || company == "freigabe"

/** Die eigene KI möchte etwas eintragen und wartet auf ein Ja. Nur die erste Karte trägt die blaue Taste. */
@Composable
fun WishCard(vm: MainViewModel, w: AiWish, first: Boolean, onNext: (AiWishes) -> Unit) {
    val c = Schifta.colors
    val scope = rememberCoroutineScope()
    var busy by remember(w.id) { mutableStateOf(false) }
    val decide: (Boolean) -> Unit = { yes ->
        if (!busy) {
            busy = true
            scope.launch {
                val next = vm.decideAiWish(w.id, yes)
                if (next != null && yes) vm.say(UiText.Res(R.string.ki_entered))
                // Schon erledigt oder ohne Netz: den echten Stand nachsehen, damit die Karte nicht stehen bleibt.
                (next ?: vm.aiWishes())?.let(onNext)
                busy = false
            }
        }
    }
    SoftCard(Modifier.padding(bottom = 16.dp)) {
        Text(stringResource(R.string.ki_wants, w.client ?: "KI"), style = MaterialTheme.typography.bodyMedium, color = c.soft)
        Text(w.title, style = MaterialTheme.typography.titleLarge, color = c.ink)
        w.lines.forEach { Text(it, style = MaterialTheme.typography.bodyMedium, color = c.ink, modifier = Modifier.padding(top = 4.dp)) }
        VSpace(14.dp)
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
            QuietButton(stringResource(R.string.ki_drop), { decide(false) }, Modifier.weight(1f), enabled = !busy)
            if (first) PrimaryButton(stringResource(R.string.ki_enter), { decide(true) }, Modifier.weight(1f), loading = busy)
            else QuietButton(stringResource(R.string.ki_enter), { decide(true) }, Modifier.weight(1f), enabled = !busy)
        }
    }
}

/** Gelten Einträge der eigenen KI sofort oder erst nach einem Ja? Die Leitung kann es für alle festlegen. */
@Composable
private fun Entries(vm: MainViewModel, w: AiWishes, onNext: (AiWishes) -> Unit) {
    val c = Schifta.colors
    val scope = rememberCoroutineScope()
    var busy by remember { mutableStateOf(false) }
    val set: (Boolean, Boolean) -> Unit = { ask, all ->
        if (!busy) {
            busy = true
            scope.launch {
                vm.setAiMode(ask, all)?.let(onNext)
                busy = false
            }
        }
    }
    val fixed = w.company == "freigabe" && !w.lead
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Pill(stringResource(R.string.ann_now), !w.asks, { if (!fixed) set(false, false) })
        Pill(stringResource(R.string.ki_ask_first), w.asks, { if (!fixed) set(true, false) })
    }
    Text(
        stringResource(if (w.company == "freigabe") R.string.ki_ask_all_on else if (w.own == "freigabe") R.string.ki_ask_on else R.string.ki_ask_off),
        style = MaterialTheme.typography.bodyMedium, color = c.soft, modifier = Modifier.padding(top = 12.dp),
    )
    if (w.lead) Row(Modifier.fillMaxWidth().padding(top = 16.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Text(stringResource(R.string.ki_ask_everyone), style = MaterialTheme.typography.titleSmall, color = c.ink, modifier = Modifier.weight(1f))
        Switch(
            checked = w.company == "freigabe", onCheckedChange = { set(it, true) }, enabled = !busy,
            colors = SwitchDefaults.colors(checkedTrackColor = c.buttonBg, uncheckedTrackColor = c.fill, uncheckedBorderColor = c.fill, uncheckedThumbColor = c.faint),
        )
    }
}

/** Zugänge für Programme ohne Anmeldung: erzeugen, einmal kopieren, jederzeit widerrufen. */
@Composable
private fun Access(vm: MainViewModel, d: Connectors, made: String?, onMade: (String?) -> Unit, onCopy: (String, Boolean) -> Unit, onData: (Connectors) -> Unit) {
    val c = Schifta.colors
    val scope = rememberCoroutineScope()
    val locale = appLocale()
    var label by rememberSaveable { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    /** Zugang, dessen Widerruf gerade bestätigt wird. */
    var revoke by remember { mutableStateOf<AiToken?>(null) }
    made?.let { token ->
        Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(22.dp)).background(c.accentSoft).padding(16.dp)) {
            Text(stringResource(R.string.connect_once), style = MaterialTheme.typography.titleSmall, color = c.ink)
            Text(token, style = MaterialTheme.typography.bodyMedium, color = c.ink, modifier = Modifier.padding(vertical = 8.dp))
            PrimaryButton(stringResource(R.string.copy), { onCopy(token, true) })
        }
        VSpace(16.dp)
    }
    d.tokens.filter { it.active }.forEach { t ->
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(t.label, style = MaterialTheme.typography.titleMedium, color = c.ink)
                val used = Fmt.localDate(t.lastUsedAt)?.let { Fmt.dateMedium(it, locale) }
                Text(if (used != null) stringResource(R.string.connect_used, used) else stringResource(R.string.connect_unused), style = MaterialTheme.typography.bodyMedium, color = c.soft)
            }
            if (revoke?.id != t.id) TextKey(stringResource(R.string.connect_revoke), { revoke = t }, color = c.danger)
        }
        // Vor dem Widerrufen wird gefragt, gleich an der Zeile: ein zweites Blatt über dem Blatt gibt es nicht.
        if (revoke?.id == t.id) {
            Text(stringResource(R.string.connect_revoke_text, t.label), style = MaterialTheme.typography.bodyMedium, color = c.ink, modifier = Modifier.padding(top = 6.dp, bottom = 10.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
                QuietButton(stringResource(R.string.cancel), { revoke = null }, Modifier.weight(1f), enabled = !busy)
                PrimaryButton(stringResource(R.string.connect_revoke), {
                    busy = true
                    scope.launch {
                        if (vm.connectorAction("token.revoke", "id", t.id) != null) vm.loadConnectors()?.let(onData)
                        vm.loadKi()
                        busy = false
                        revoke = null
                    }
                }, Modifier.weight(1f), loading = busy, danger = true)
            }
        }
        VSpace(14.dp)
    }
    SchiftaField(label, { label = it.take(40) }, stringResource(R.string.connect_name))
    VSpace(12.dp)
    QuietButton(stringResource(R.string.connect_create), {
        busy = true
        scope.launch {
            vm.connectorAction("token.create", "label", label.trim().ifBlank { "KI" })?.let {
                onMade(it.token)
                label = ""
                vm.loadConnectors()?.let(onData)
            }
            busy = false
        }
    }, Modifier.fillMaxWidth(), enabled = !busy)
}

/** Eigener Schlüssel: Nello denkt dann mit dem eigenen Zugang. Gespeichert wird er verschlüsselt, gezeigt nur das Ende. */
@Composable
private fun OwnKey(vm: MainViewModel, d: Connectors, onData: (Connectors) -> Unit) {
    val c = Schifta.colors
    val scope = rememberCoroutineScope()
    var key by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var dropping by remember { mutableStateOf(false) }
    val run: (String, String?) -> Unit = { action, value ->
        busy = true
        scope.launch {
            if (vm.connectorAction(action, if (value == null) null else "key", value) != null) {
                key = ""
                dropping = false
                vm.loadConnectors()?.let(onData)
            }
            busy = false
        }
    }
    Text(stringResource(R.string.ki_key_text), style = MaterialTheme.typography.bodyLarge, color = c.soft)
    VSpace(16.dp)
    if (d.byok?.set == true) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Text(d.byok.hint ?: "••••", style = MaterialTheme.typography.titleMedium, color = c.ink, modifier = Modifier.weight(1f))
            if (!dropping) TextKey(stringResource(R.string.ki_key_drop), { dropping = true }, color = c.danger)
        }
        if (dropping) Row(Modifier.padding(top = 10.dp), horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
            QuietButton(stringResource(R.string.cancel), { dropping = false }, Modifier.weight(1f), enabled = !busy)
            PrimaryButton(stringResource(R.string.ki_key_drop), { run("byok.delete", null) }, Modifier.weight(1f), loading = busy, danger = true)
        }
    } else {
        SchiftaField(key, { key = it.trim().take(300) }, stringResource(R.string.ki_key_field), keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password, autoCorrectEnabled = false), secret = true)
        VSpace(14.dp)
        PrimaryButton(stringResource(R.string.ki_key_save), { run("byok.set", key) }, enabled = key.length >= 20, loading = busy)
    }
}

/** [secret]: ab Android 13 zeigt die Vorschau den Inhalt dann nicht an. */
internal fun copyText(context: Context, text: String, secret: Boolean) {
    val clip = ClipData.newPlainText("Stundello", text)
    if (secret) clip.description.extras = android.os.PersistableBundle().apply { putBoolean("android.content.extra.IS_SENSITIVE", true) }
    (context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager).setPrimaryClip(clip)
}
