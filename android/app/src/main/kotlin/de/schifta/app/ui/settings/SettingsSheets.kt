package de.schifta.app.ui.settings

import androidx.appcompat.app.AppCompatDelegate
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Check
import androidx.compose.material3.AlertDialog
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
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.core.os.LocaleListCompat
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import de.schifta.app.R
import de.schifta.app.core.Fmt
import de.schifta.app.core.PrivacyOverview
import de.schifta.app.ui.Intents
import de.schifta.app.ui.MainViewModel
import de.schifta.app.ui.UiText
import de.schifta.app.ui.components.PrimaryButton
import de.schifta.app.ui.components.QuietButton
import de.schifta.app.ui.components.RowGroup
import de.schifta.app.ui.components.SchiftaField
import de.schifta.app.ui.components.SchiftaSheet
import de.schifta.app.ui.components.SegmentBar
import de.schifta.app.ui.components.TextKey
import de.schifta.app.ui.components.VSpace
import de.schifta.app.ui.components.text
import de.schifta.app.ui.home.appLocale
import de.schifta.app.ui.theme.Schifta
import de.schifta.app.ui.toUiText
import de.schifta.app.ui.web.LineMark
import de.schifta.app.ui.web.SettingRow
import kotlinx.coroutines.launch

// Die Blätter hinter den Zeilen in „Mehr": Darstellung, gespeicherte Daten, Konto löschen, Tarif.

private val LANGUAGES = listOf("de" to "Deutsch", "en" to "English", "pl" to "Polski", "ru" to "Русский")
private val THEMES = listOf("light" to R.string.theme_light, "dark" to R.string.theme_dark, "system" to R.string.theme_system)

private fun languageTag(): String = AppCompatDelegate.getApplicationLocales().let { if (it.isEmpty) "" else it[0]?.language.orEmpty() }

/** Stand unter „Darstellung": Helligkeit und Sprache. */
@Composable
fun lookLine(vm: MainViewModel): String {
    val theme = THEMES.firstOrNull { it.first == vm.settings.theme }?.second ?: R.string.theme_system
    val tag = languageTag()
    return stringResource(theme) + ", " + (LANGUAGES.firstOrNull { it.first == tag }?.second ?: stringResource(R.string.language_system))
}

/**
 * „Darstellung" als ein Blatt wie `AppearanceSheet` auf dem iPhone: Hell und Dunkel als kleine Bilder der App, darunter Zeichen und
 * Sprache. Vorher waren das drei Zeilen in „Mehr".
 */
@Composable
fun LookSheet(vm: MainViewModel, onDismiss: () -> Unit) {
    var theme by remember { mutableStateOf(vm.settings.theme) }
    var icons3d by remember { mutableStateOf(vm.settings.icons3d) }
    val tag = languageTag()
    SchiftaSheet(onDismiss = onDismiss, title = stringResource(R.string.appearance)) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            THEMES.forEach { (value, label) ->
                ThemeTile(value, stringResource(label), theme == value) {
                    theme = value
                    vm.settings.theme = value
                }
            }
        }
        VSpace(20.dp)
        SegmentBar(listOf(stringResource(R.string.mehr_icons_line), stringResource(R.string.mehr_icons_3d)), if (icons3d) 1 else 0) {
            icons3d = it == 1
            vm.settings.icons3d = icons3d
        }
        VSpace(20.dp)
        RowGroup {
            Choice(stringResource(R.string.language_system), tag.isEmpty()) { AppCompatDelegate.setApplicationLocales(LocaleListCompat.getEmptyLocaleList()) }
            LANGUAGES.forEach { (code, name) -> Choice(name, tag == code) { AppCompatDelegate.setApplicationLocales(LocaleListCompat.forLanguageTags(code)) } }
        }
    }
}

/** Ein kleines Bild der App in Hell, Dunkel oder zur Hälfte beides. */
@Composable
private fun RowScope.ThemeTile(theme: String, label: String, on: Boolean, onPick: () -> Unit) {
    val c = Schifta.colors
    Column(
        Modifier.weight(1f).clickable(interactionSource = remember { MutableInteractionSource() }, indication = null, role = Role.RadioButton, onClick = onPick).semantics { selected = on },
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Box(Modifier.fillMaxWidth().border(BorderStroke(2.5.dp, if (on) c.buttonBg else Color.Transparent), RoundedCornerShape(26.dp)).padding(5.dp).height(116.dp).clip(RoundedCornerShape(21.dp))) {
            MiniApp(theme == "dark")
            // „Wie das Gerät": die untere Hälfte schräg abgeschnitten in Dunkel.
            if (theme == "system") Box(
                Modifier.fillMaxSize().drawWithContent {
                    val cut = Path().apply { moveTo(size.width, 0f); lineTo(size.width, size.height); lineTo(0f, size.height); close() }
                    clipPath(cut) { this@drawWithContent.drawContent() }
                },
            ) { MiniApp(true) }
        }
        Text(label, style = MaterialTheme.typography.bodySmall, color = if (on) c.ink else c.soft, maxLines = 1, modifier = Modifier.padding(top = 8.dp))
    }
}

@Composable
private fun MiniApp(dark: Boolean) {
    val card = if (dark) Color(0xFF1C1F23) else Color.White
    val ink = if (dark) Color(0xFFF4F5F6) else Color(0xFF141414)
    Column(Modifier.fillMaxSize().background(if (dark) Color(0xFF050607) else Color(0xFFEDEDED)).padding(horizontal = 11.dp, vertical = 14.dp), verticalArrangement = Arrangement.spacedBy(7.dp)) {
        Box(Modifier.size(width = 34.dp, height = 6.dp).clip(CircleShape).background(ink.copy(alpha = 0.85f)))
        Box(Modifier.fillMaxWidth().height(24.dp).clip(RoundedCornerShape(9.dp)).background(Color(0xFF1F7AF0)))
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) { repeat(2) { Box(Modifier.weight(1f).height(22.dp).clip(RoundedCornerShape(8.dp)).background(card)) } }
        Box(Modifier.fillMaxWidth().height(26.dp).clip(RoundedCornerShape(8.dp)).background(card))
    }
}

@Composable
private fun Choice(title: String, on: Boolean, onClick: () -> Unit) {
    val c = Schifta.colors
    Row(
        Modifier.fillMaxWidth().clickable(role = Role.RadioButton, onClick = onClick).semantics { selected = on }.defaultMinSize(minHeight = 50.dp).padding(horizontal = 18.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(title, style = MaterialTheme.typography.titleSmall, color = c.ink, modifier = Modifier.weight(1f))
        if (on) Icon(Icons.Filled.Check, contentDescription = null, tint = c.accent)
    }
}

/** Erlaubnis für das Sprachmodell. Einschalten sagt erst, was dabei geschieht; ausschalten geht sofort. */
@Composable
fun ModelRow(vm: MainViewModel) {
    val c = Schifta.colors
    val status by vm.aiStatus.collectAsStateWithLifecycle()
    val scope = rememberCoroutineScope()
    var busy by remember { mutableStateOf(false) }
    var ask by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) { if (vm.aiStatus.value == null) vm.openAven() }
    val s = status ?: return
    // Weder Modell noch Frage: Nello antwortet hier mit festen Regeln, es gibt nichts zu erlauben.
    if (!s.model && !s.askConsent) return
    val set: (Boolean) -> Unit = { on ->
        busy = true
        scope.launch {
            vm.allowAven(on)
            busy = false
        }
    }
    SettingRow(R.drawable.i3d_kontrolle, stringResource(R.string.mehr_model), { if (s.model) set(false) else ask = true }, value = stringResource(if (s.model) R.string.on else R.string.off), busy = busy)
    if (ask) AlertDialog(
        onDismissRequest = { ask = false }, containerColor = c.card,
        title = { Text(stringResource(R.string.aven_consent_title), color = c.ink) },
        text = { Text(stringResource(R.string.aven_consent_text), color = c.soft) },
        confirmButton = { TextKey(stringResource(R.string.aven_allow), { ask = false; set(true) }, color = c.accent) },
        dismissButton = { TextKey(stringResource(R.string.cancel), { ask = false }) },
    )
}

// ── Deine Daten ─────────────────────────────────────────────────────────

/** „Über dich gespeichert" (Prüfung 7.11): dieselbe Übersicht wie im Browser, aus `GET /api/privacy`. */
@Composable
fun StoredSheet(vm: MainViewModel, exporting: Boolean, onExport: () -> Unit, onDismiss: () -> Unit) {
    val c = Schifta.colors
    val locale = appLocale()
    var data by remember { mutableStateOf<PrivacyOverview?>(null) }
    var error by remember { mutableStateOf<UiText?>(null) }
    var again by remember { mutableIntStateOf(0) }
    LaunchedEffect(again) {
        error = null
        vm.privacy().onSuccess { data = it }.onFailure { error = it.toUiText() }
    }
    SchiftaSheet(onDismiss = onDismiss, title = stringResource(R.string.mehr_stored)) {
        val d = data
        val e = error
        if (d != null) {
            RowGroup {
                Fmt.localDate(d.account.createdAt)?.let { Fact(stringResource(R.string.mehr_stored_since), Fmt.dateMedium(it, locale)) }
                Fact(stringResource(R.string.mehr_stored_shifts), d.counts.shifts.toString())
                Fact(stringResource(R.string.tab_tasks), d.counts.tasks.toString())
                Fact(stringResource(R.string.tab_inbox), d.counts.notifications.toString())
                Fact(stringResource(R.string.mehr_stored_devices), d.counts.pushDevices.toString())
            }
            VSpace(14.dp)
            Text(stringResource(R.string.mehr_stored_place), style = MaterialTheme.typography.bodyMedium, color = c.soft)
            VSpace(20.dp)
            PrimaryButton(stringResource(R.string.export_data), onExport, loading = exporting)
        } else if (e != null) {
            ErrorNote(e.text())
            VSpace(14.dp)
            QuietButton(stringResource(R.string.retry), { again++ }, Modifier.fillMaxWidth())
        } else Box(Modifier.fillMaxWidth().padding(vertical = 40.dp), contentAlignment = Alignment.Center) {
            CircularProgressIndicator(Modifier.size(26.dp), color = c.faint, strokeWidth = 2.5.dp)
        }
    }
}

@Composable
private fun Fact(title: String, value: String) {
    val c = Schifta.colors
    Row(Modifier.fillMaxWidth().defaultMinSize(minHeight = 46.dp).padding(horizontal = 18.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(title, style = MaterialTheme.typography.titleSmall, color = c.ink, modifier = Modifier.weight(1f))
        Spacer(Modifier.width(12.dp))
        Text(value, style = MaterialTheme.typography.bodyMedium, color = c.soft)
    }
}

/** Fehler stehen überall gleich: roter Text auf zehn Prozent Rot. */
@Composable
private fun ErrorNote(text: String) {
    val c = Schifta.colors
    Text(
        text, style = MaterialTheme.typography.bodyMedium, color = c.danger,
        modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(c.danger.copy(alpha = 0.1f)).padding(horizontal = 16.dp, vertical = 13.dp),
    )
}

/** Ein Lösch-Antrag läuft (Prüfung 7.8): bis wann, und der Weg zurück. */
@Composable
fun DeletionPending(dueBy: String, busy: Boolean, onUndo: () -> Unit) {
    val c = Schifta.colors
    val day = Fmt.localDate(dueBy)?.let { Fmt.dateMedium(it, appLocale()) }.orEmpty()
    Column(Modifier.fillMaxWidth().padding(horizontal = 18.dp, vertical = 12.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            LineMark(R.drawable.ic_trash, tint = c.danger)
            Spacer(Modifier.width(14.dp))
            Column(Modifier.weight(1f)) {
                Text(stringResource(R.string.mehr_del_pending), style = MaterialTheme.typography.titleSmall, color = c.danger)
                Text(stringResource(R.string.mehr_del_until, day), style = MaterialTheme.typography.bodySmall, color = c.soft)
            }
        }
        VSpace(12.dp)
        QuietButton(stringResource(R.string.mehr_del_undo), onUndo, Modifier.fillMaxWidth(), enabled = !busy)
    }
}

/**
 * Konto in der App löschen (POST /api/privacy { action: "deleteAccount", confirm }). Zur Bestätigung wird die eigene Adresse eingetippt,
 * so verlangt es der Server, danach fragt die App noch einmal. Wer eine Firma führt, stellt nur einen Antrag (30 Tage, zurücknehmbar).
 */
@Composable
fun DeleteAccountSheet(vm: MainViewModel, email: String, demo: Boolean, owner: Boolean, onPending: (String?) -> Unit, onDismiss: () -> Unit) {
    val c = Schifta.colors
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val locale = appLocale()
    var typed by rememberSaveable { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var sure by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<UiText?>(null) }
    var pending by rememberSaveable { mutableStateOf<String?>(null) }

    val asked = pending
    SchiftaSheet(onDismiss = { if (!busy) onDismiss() }, title = stringResource(if (asked != null) R.string.mehr_del_pending else R.string.delete_account)) {
        if (asked != null) {
            Text(stringResource(R.string.mehr_del_done, Fmt.localDate(asked)?.let { Fmt.dateMedium(it, locale) }.orEmpty()), style = MaterialTheme.typography.bodyLarge, color = c.soft)
            VSpace(20.dp)
            PrimaryButton(stringResource(R.string.problem_close), onDismiss)
            return@SchiftaSheet
        }
        if (demo) {
            // Das Demo-Konto teilen sich alle, die die Demo ansehen: es wird nicht gelöscht.
            Text(stringResource(R.string.mehr_del_demo), style = MaterialTheme.typography.bodyLarge, color = c.soft)
            VSpace(20.dp)
            PrimaryButton(stringResource(R.string.demo_end), { onDismiss(); vm.signOut() })
            return@SchiftaSheet
        }
        Text(stringResource(if (owner) R.string.mehr_del_owner else R.string.mehr_del_worker), style = MaterialTheme.typography.bodyLarge, color = c.soft)
        VSpace(18.dp)
        Text(stringResource(R.string.mehr_del_type, email), style = MaterialTheme.typography.bodyMedium, color = c.soft)
        VSpace(10.dp)
        SchiftaField(
            value = typed,
            onValueChange = { typed = it.take(254); error = null },
            label = stringResource(R.string.email),
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email, autoCorrectEnabled = false),
            enabled = !busy,
        )
        error?.let {
            VSpace(12.dp)
            ErrorNote(it.text())
        }
        VSpace(20.dp)
        PrimaryButton(stringResource(if (owner) R.string.mehr_del_request else R.string.delete_now), { sure = true }, enabled = typed.trim().equals(email, ignoreCase = true), loading = busy, danger = true)
        VSpace(4.dp)
        TextKey(stringResource(R.string.delete_on_web), { Intents.openUrl(context, Intents.DELETE_URL) }, Modifier.fillMaxWidth(), color = c.soft)
        if (sure) AlertDialog(
            onDismissRequest = { sure = false }, containerColor = c.card,
            title = { Text(stringResource(R.string.mehr_del_sure), color = c.ink) },
            confirmButton = {
                TextKey(stringResource(if (owner) R.string.mehr_del_request else R.string.delete_now), {
                    sure = false
                    busy = true
                    error = null
                    scope.launch {
                        when (val r = vm.deleteAccount(typed.trim())) {
                            // Sofort gelöscht: das ViewModel meldet ab, die Ansicht verschwindet von selbst.
                            MainViewModel.DeleteResult.Gone -> Unit
                            is MainViewModel.DeleteResult.Pending -> {
                                pending = r.dueBy ?: java.time.Instant.now().plusSeconds(30L * 86_400).toString()
                                onPending(pending)
                            }
                            is MainViewModel.DeleteResult.Failed -> error = r.message
                        }
                        busy = false
                    }
                }, color = c.danger)
            },
            dismissButton = { TextKey(stringResource(R.string.cancel), { sure = false }) },
        )
    }
}

// ── Tarif ───────────────────────────────────────────────────────────────

private fun planName(tarif: String?): String = if (tarif == "ultra") "Ultra" else if (tarif == "team") "Plus" else "Free"

/** Der Tarif aus Sicht der Mitarbeitenden: sie sind automatisch dabei. Ohne Preise und ohne Kauf (beide Stores). */
@Composable
fun MyPlanCard(tarif: String, own: Boolean) {
    val c = Schifta.colors
    val paid = tarif == "ultra" || tarif == "team"
    var open by rememberSaveable { mutableStateOf(false) }
    RowGroup {
        Column(Modifier.fillMaxWidth().clickable(enabled = paid, role = Role.Button) { open = true }.padding(horizontal = 20.dp, vertical = 14.dp)) {
            Text(if (paid) stringResource(R.string.mehr_plan_you, planName(tarif)) else stringResource(R.string.mehr_plan_free), style = MaterialTheme.typography.titleLarge, color = c.ink)
            if (!own) Text(stringResource(if (paid) R.string.mehr_plan_company else R.string.mehr_plan_free_text), style = MaterialTheme.typography.bodyMedium, color = c.soft, modifier = Modifier.padding(top = 2.dp))
        }
    }
    if (open) PlanWhatSheet(tarif) { open = false }
}

/** Was im Tarif steckt, kurz und ohne Preise (wie `PlanWhatSheet` auf dem iPhone). */
@Composable
fun PlanWhatSheet(tarif: String, onDismiss: () -> Unit) {
    val c = Schifta.colors
    val rows = listOf(
        R.drawable.i3d_kalender to R.string.mehr_what_plan,
        R.drawable.i3d_aufgaben to R.string.mehr_what_tasks,
        R.drawable.i3d_uhr to R.string.mehr_what_times,
        R.drawable.i3d_chat to R.string.mehr_what_chat,
    ) + if (tarif == "ultra") listOf(R.drawable.i3d_wunsch to R.string.mehr_what_nello, R.drawable.ic_link to R.string.mehr_what_ai) else emptyList()
    SchiftaSheet(onDismiss = onDismiss, title = stringResource(R.string.mehr_what, planName(tarif))) {
        RowGroup {
            rows.forEach { (icon, text) ->
                Row(Modifier.fillMaxWidth().padding(horizontal = 18.dp, vertical = 11.dp), verticalAlignment = Alignment.CenterVertically) {
                    LineMark(icon)
                    Spacer(Modifier.width(14.dp))
                    Text(stringResource(text), style = MaterialTheme.typography.bodyMedium, color = c.ink)
                }
            }
        }
    }
}

/**
 * Tarif und Kündigen für die Inhaberin (Stefan, 30.12.2026, 03:01: „Kündigen in der App muss gehen"). Ist schon gekündigt, steht da,
 * bis wann der Tarif noch gilt, und die Kündigung lässt sich zurücknehmen. Gebucht wird in der App nichts.
 */
@Composable
fun PlanRows(vm: MainViewModel, tarif: String?, endsAt: String?) {
    if (tarif != "team" && tarif != "ultra") return
    val scope = rememberCoroutineScope()
    val name = planName(tarif)
    var what by rememberSaveable { mutableStateOf(false) }
    var ask by rememberSaveable { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    val send: (suspend () -> Boolean) -> Unit = { call ->
        if (!busy) {
            busy = true
            scope.launch {
                if (call()) ask = false
                busy = false
            }
        }
    }
    val ends = endsAt?.let { Fmt.localDate(it) }
    VSpace(10.dp)
    RowGroup {
        SettingRow(R.drawable.i3d_preise, stringResource(R.string.mehr_plan), { what = true }, value = if (ends != null) stringResource(R.string.mehr_plan_ends, name, Fmt.dateMedium(ends, appLocale())) else name)
        if (ends != null) SettingRow(R.drawable.ic_again, stringResource(R.string.mehr_plan_keep), { send(vm::keepPlan) }, busy = busy)
        else SettingRow(R.drawable.ic_end, stringResource(R.string.plan_cancel, name), { ask = true })
    }
    if (what) PlanWhatSheet(tarif) { what = false }
    if (ask) SchiftaSheet(onDismiss = { if (!busy) ask = false }, title = stringResource(R.string.plan_cancel_ask, name)) {
        listOf(R.string.mehr_cancel_all, R.string.mehr_cancel_paid, R.string.mehr_cancel_then).forEach { Point(stringResource(it)) }
        VSpace(18.dp)
        PrimaryButton(stringResource(R.string.plan_cancel_go), { send(vm::cancelPlan) }, loading = busy)
        VSpace(8.dp)
        QuietButton(stringResource(R.string.cancel), { ask = false }, Modifier.fillMaxWidth(), enabled = !busy)
    }
}

@Composable
private fun Point(text: String) {
    val c = Schifta.colors
    Row(Modifier.padding(vertical = 5.dp), verticalAlignment = Alignment.CenterVertically) {
        Box(Modifier.size(7.dp).clip(CircleShape).background(c.ink.copy(alpha = 0.35f)))
        Spacer(Modifier.width(12.dp))
        Text(text, style = MaterialTheme.typography.bodyLarge, color = c.ink)
    }
}
