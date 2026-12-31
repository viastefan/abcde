package de.schifta.app.ui.settings

import androidx.compose.runtime.LaunchedEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import de.schifta.app.ui.components.SectionTitle
import de.schifta.app.ui.web.Area
import de.schifta.app.ui.web.AreaRow
import de.schifta.app.ui.web.IconRow
import android.Manifest
import android.app.Activity
import androidx.appcompat.app.AppCompatDelegate
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Check
import androidx.compose.material3.Icon
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import de.schifta.app.ui.web.LineMark
import androidx.core.app.ActivityCompat
import androidx.core.os.LocaleListCompat
import androidx.lifecycle.compose.LifecycleResumeEffect
import de.schifta.app.BuildConfig
import de.schifta.app.R
import de.schifta.app.ui.components.ProfileCard
import de.schifta.app.ui.components.ProfileEdit
import de.schifta.app.core.ProfileResponse
import de.schifta.app.core.Countdown
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import de.schifta.app.ui.Intents
import de.schifta.app.ui.MainViewModel
import de.schifta.app.ui.UiText
import de.schifta.app.ui.components.AvenIris
import de.schifta.app.ui.components.NavRow
import de.schifta.app.ui.components.Page
import de.schifta.app.ui.components.PrimaryButton
import de.schifta.app.ui.components.QuietButton
import de.schifta.app.ui.components.RowGroup
import de.schifta.app.ui.components.SchiftaField
import de.schifta.app.ui.components.SchiftaSheet
import de.schifta.app.ui.components.TextKey
import de.schifta.app.ui.components.VSpace
import de.schifta.app.ui.components.text
import de.schifta.app.ui.home.rememberLocationGate
import de.schifta.app.ui.theme.Schifta
import de.schifta.app.ui.toUiText
import kotlinx.coroutines.launch

private val LANGUAGES = listOf("de" to "Deutsch", "en" to "English", "pl" to "Polski", "ru" to "Русский")

/** Diese Bereiche gehören zu einem selbst und stehen direkt in „Mehr", in der Reihenfolge des iPhones. */
private val OWN = listOf(Area.PROGRESS, Area.EARNINGS, Area.KEYS, Area.ABSENCES, Area.OBJECTS)

private fun plan(tarif: String?): String? = when (tarif) { "ultra" -> "Ultra"; "team" -> "Plus"; else -> null }

/** „Mehr": Konto, Stundenzettel, Sprache, Darstellung, Standort, Rechtliches, Daten, Konto löschen, Abmelden. */
@Composable
fun SettingsPage(
    vm: MainViewModel,
    profile: ProfileResponse,
    demo: Boolean,
    onClose: (() -> Unit)?,
    onTimes: () -> Unit,
    onInbox: () -> Unit,
    onArea: (Area) -> Unit,
    onAven: () -> Unit = {},
    onConnect: () -> Unit = {},
) {
    val c = Schifta.colors
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val me = profile.me ?: return
    val gate = rememberLocationGate(vm)

    var languageSheet by rememberSaveable { mutableStateOf(false) }
    var cardSheet by rememberSaveable { mutableStateOf(false) }
    var themeSheet by rememberSaveable { mutableStateOf(false) }
    var deleteSheet by rememberSaveable { mutableStateOf(false) }
    var exporting by remember { mutableStateOf(false) }
    // Nach der Rückkehr aus den Android-Einstellungen den Standort-Stand neu lesen.
    var tick by remember { mutableIntStateOf(0) }
    LifecycleResumeEffect(Unit) {
        tick++
        onPauseOrDispose { }
    }
    val notesOn = remember(tick) { Countdown.allowed(context) }
    val locationOn = remember(tick) { vm.location.hasPermission() }

    val appLocales = AppCompatDelegate.getApplicationLocales()
    val languageTag = if (appLocales.isEmpty) "" else appLocales[0]?.language.orEmpty()
    val languageName = LANGUAGES.firstOrNull { it.first == languageTag }?.second ?: stringResource(R.string.language_system)
    var theme by remember { mutableStateOf(vm.settings.theme) }
    // Countdown auf dem Sperrbildschirm: die Erlaubnis fragt Android erst, wenn man ihn einschaltet.
    var countdown by remember { mutableStateOf(vm.settings.countdown) }
    var notesAsked by rememberSaveable { mutableStateOf(false) }
    val askNotes = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { ok ->
        tick++
        countdown = ok
        vm.setCountdown(ok)
    }
    var icons3d by remember { mutableStateOf(vm.settings.icons3d) }
    val companyInfo = vm.company.data.collectAsStateWithLifecycle().value?.company
    var locationRequired by remember(companyInfo?.locationRequired) { mutableStateOf(companyInfo?.locationRequired ?: true) }

    // Verwaltung: alle Bereiche der Firma nach Gruppen, eine Ebene tiefer (wie `AdminHubView` auf dem iPhone).
    var hub by rememberSaveable { mutableStateOf(false) }
    val onHub: (Boolean) -> Unit = { hub = it }
    if (hub && me.isLead) {
        androidx.activity.compose.BackHandler { hub = false }
        Page(stringResource(R.string.hub_title), onClose = { hub = false }, inTab = true) {
            Area.groups.forEachIndexed { i, (title, areas) ->
                SectionTitle(stringResource(title), Modifier.padding(top = if (i == 0) 4.dp else 24.dp, bottom = 10.dp))
                RowGroup { areas.filter { it.query(true) != null }.forEach { area -> AreaRow(area) { onArea(area) } } }
            }
        }
        return
    }

    Page(stringResource(R.string.settings_title), onClose = onClose) {
        val firm by vm.company.data.collectAsStateWithLifecycle()
        val tarif = firm?.company?.takeIf { !me.isClient }?.let { it.meinTarif ?: "free" }
        val role = stringResource(if (me.isClient) R.string.role_client else if (firm?.isOwner == true) R.string.role_owner else if (me.isLead) R.string.role_lead else R.string.role_worker)
        val house = profile.company?.name?.takeIf { it.isNotBlank() }
        ProfileHero(
            name = me.name.ifBlank { me.email }, photo = me.avatarUrl, role = role, tarif = tarif, email = me.email,
            company = if (plan(firm?.company?.meinTarif) != null && firm?.company?.tarifVon == "firma") stringResource(R.string.plan_via_company, plan(firm?.company?.meinTarif).orEmpty()) else null,
            note = if (demo) stringResource(R.string.demo_badge) else null,
            onCard = { cardSheet = true },
        )
        // Die Karte wie ein Ausweis mit Archiv, darunter wie andere sie sehen und das Bearbeiten.
        if (cardSheet) {
            var preview by rememberSaveable { mutableStateOf(false) }
            var facing by remember { mutableStateOf(false) }
            if (facing) de.schifta.app.ui.avatar.FaceSheet(vm, me.name, me.avatarUrl, lead = me.isLead, onDismiss = { facing = false })
            SchiftaSheet(onDismiss = { cardSheet = false }, title = stringResource(R.string.pk_mine)) {
                IdentityCard(vm, me.name.ifBlank { me.email }, role, house, tarif, me.avatarUrl) { facing = true }
                VSpace(12.dp)
                QuietButton(stringResource(R.string.preview), { preview = !preview }, Modifier.fillMaxWidth())
                androidx.compose.animation.AnimatedVisibility(preview) {
                    androidx.compose.foundation.layout.Column { VSpace(12.dp); ProfileCard(vm, null, me.name.ifBlank { me.email }, photo = me.avatarUrl) }
                }
                VSpace(12.dp)
                ProfileEdit(vm, me.name, me.about, me.avatarUrl)
            }
        }
        VSpace(10.dp)
        if (me.isLead) {
            ConnectCard(onConnect)
            VSpace(10.dp)
            HubCard { onHub(true) }
            VSpace(10.dp)
        }
        if (!me.isClient && Area.MARKET.query(me.isLead) != null) {
            // Der Marktplatz ist erst einmal draußen (Stefan, 30.12.2026, 14:12): keine große Karte mehr, nur eine ruhige Zeile
            // ohne Zeichen. Ein Tipp öffnet ihn zum Ansehen.
            RowGroup { de.schifta.app.ui.components.NavRow(stringResource(R.string.market_look), { onArea(Area.MARKET) }) }
            VSpace(10.dp)
        }
        // Was man für sich braucht, in einer Liste. Alles zur Firma liegt hinter „Verwaltung".
        val news = vm.inbox.data.collectAsStateWithLifecycle().value?.unread ?: 0
        RowGroup {
            IconRow(R.string.tab_inbox, onInbox, trail = { if (news > 0) de.schifta.app.ui.components.CountBadge(news) }) { LineMark(R.drawable.i3d_glocke) }
            if (!me.isClient) {
                IconRow(R.drawable.i3d_uhr, R.string.timesheet_title, onTimes)
                OWN.filter { it.query(me.isLead) != null }.forEach { area -> AreaRow(area) { onArea(area) } }
                // Nello erkennt man überall an der Kugel, nie an einem anderen Zeichen.
                IconRow(R.string.aven_ask, onAven) { AvenIris(28.dp) }
                if (!me.isLead) IconRow(R.string.connect_title, onConnect) { LineMark(R.drawable.ic_link) }
            }
        }
        // Mitarbeitende haben keine Verwaltung: der Rest steht gleich hier, nach Gruppen.
        if (!me.isClient && !me.isLead) Area.groups.forEach { (title, areas) ->
            val shown = areas.filter { it.query(false) != null && it !in OWN && it != Area.MARKET }
            if (shown.isNotEmpty()) {
                SectionTitle(stringResource(title), Modifier.padding(top = 24.dp, bottom = 10.dp))
                RowGroup { shown.forEach { area -> AreaRow(area) { onArea(area) } } }
            }
        }
        SectionTitle(stringResource(R.string.app_section), Modifier.padding(top = 24.dp, bottom = 10.dp))
        RowGroup {
            NavRow(stringResource(R.string.language), { languageSheet = true }, value = languageName)
            NavRow(
                stringResource(R.string.appearance),
                { themeSheet = true },
                value = stringResource(
                    when (theme) {
                        "light" -> R.string.theme_light
                        "dark" -> R.string.theme_dark
                        else -> R.string.theme_system
                    },
                ),
            )
            // Leitung: Standort beim Schichtstart von Angestellten verlangen (Vorgabe an).
            if (me.isLead && companyInfo != null) {
                NavRow(
                    stringResource(R.string.location_required_setting),
                    { locationRequired = !locationRequired; vm.setLocationRequired(locationRequired) },
                    value = stringResource(if (locationRequired) R.string.setting_on else R.string.setting_off),
                )
            }
            if (!me.isClient) {
                NavRow(
                    stringResource(R.string.count_setting),
                    {
                        if (countdown) {
                            countdown = false
                            vm.setCountdown(false)
                        } else if (Countdown.allowed(context)) {
                            countdown = true
                            vm.setCountdown(true)
                        } else if (android.os.Build.VERSION.SDK_INT >= 33 && !notesAsked) {
                            notesAsked = true
                            askNotes.launch(Manifest.permission.POST_NOTIFICATIONS)
                        } else {
                            // Android fragt nicht mehr von selbst: direkt zu den Einstellungen der App.
                            Intents.openAppSettings(context)
                        }
                    },
                    value = stringResource(if (countdown && notesOn) R.string.on else R.string.off),
                )
            }
            if (!me.isClient) AvenPermission(vm)
            NavRow(
                stringResource(R.string.icons_setting),
                { icons3d = !icons3d; vm.settings.icons3d = icons3d },
                value = stringResource(if (icons3d) R.string.icons_3d else R.string.icons_line),
            )
            NavRow(
                stringResource(R.string.location_setting),
                {
                    if (locationOn) {
                        // Ausschalten geht nur in den Android-Einstellungen der App.
                        Intents.openAppSettings(context)
                    } else {
                        gate.explain { granted ->
                            tick++
                            val activity = context as? Activity
                            val canAskAgain = activity != null &&
                                ActivityCompat.shouldShowRequestPermissionRationale(activity, Manifest.permission.ACCESS_FINE_LOCATION)
                            if (!granted && vm.settings.locationChoice == "yes" && !canAskAgain) {
                                // Android fragt nicht mehr von selbst: direkt zu den Einstellungen der App.
                                Intents.openAppSettings(context)
                            }
                        }
                    }
                },
                value = stringResource(if (locationOn) R.string.on else R.string.off),
            )
        }
        VSpace(8.dp)
        Text(
            stringResource(R.string.location_setting_hint),
            style = MaterialTheme.typography.bodySmall,
            color = c.soft,
            modifier = Modifier.padding(horizontal = 20.dp),
        )
        // Kündigen in der App: nur die Inhaberin einer Firma mit Plus oder Ultra (Stefan, 30.12.2026, 03:01).
        val firmNow = vm.company.data.collectAsStateWithLifecycle().value
        val paid = firmNow?.company?.tarif?.takeIf { it == "team" || it == "ultra" }
        var askCancel by remember { mutableStateOf(false) }
        if (firmNow?.isOwner == true && paid != null && me.isLead) {
            val planName = if (paid == "ultra") "Ultra" else "Plus"
            VSpace(14.dp)
            RowGroup { NavRow(stringResource(R.string.plan_cancel, planName), { askCancel = true }) }
            if (askCancel) AlertDialog(
                onDismissRequest = { askCancel = false }, containerColor = c.card,
                title = { Text(stringResource(R.string.plan_cancel_ask, planName), color = c.ink) },
                text = { Text(stringResource(R.string.plan_cancel_text), color = c.soft) },
                confirmButton = { TextKey(stringResource(R.string.plan_cancel_go), { askCancel = false; vm.cancelPlan() }, color = c.danger) },
                dismissButton = { TextKey(stringResource(R.string.cancel), { askCancel = false }) },
            )
        }
        VSpace(14.dp)
        RowGroup {
            NavRow(
                stringResource(R.string.help),
                {
                    val ok = Intents.mailSupport(context, "Stundello ${BuildConfig.VERSION_NAME}, Android ${android.os.Build.VERSION.RELEASE}, ${android.os.Build.MODEL}", "")
                    if (!ok) vm.say(UiText.Plain(BuildConfig.SUPPORT_EMAIL))
                },
            )
            NavRow(stringResource(R.string.privacy), { Intents.openUrl(context, Intents.PRIVACY_URL) })
            NavRow(stringResource(R.string.imprint), { Intents.openUrl(context, Intents.IMPRINT_URL) })
            NavRow(
                stringResource(R.string.export_data),
                {
                    if (!exporting) {
                        exporting = true
                        scope.launch {
                            val result = vm.exportMyData()
                            exporting = false
                            val file = result.getOrNull()
                            if (file != null) {
                                Intents.shareFile(context, file, "application/json", context.getString(R.string.export_data))
                            } else {
                                vm.say(result.exceptionOrNull()?.toUiText() ?: UiText.Res(R.string.error_generic))
                            }
                        }
                    }
                },
                value = if (exporting) stringResource(R.string.loading) else null,
            )
            NavRow(stringResource(R.string.delete_account), { deleteSheet = true }, titleColor = c.danger)
        }
        VSpace(8.dp)
        Text(
            stringResource(R.string.plan_managed),
            style = MaterialTheme.typography.bodySmall,
            color = c.soft,
            modifier = Modifier.padding(horizontal = 20.dp),
        )
        VSpace(20.dp)
        QuietButton(stringResource(R.string.sign_out), vm::signOut, Modifier.fillMaxWidth())
        VSpace(16.dp)
        Text(
            stringResource(R.string.version, BuildConfig.VERSION_NAME),
            style = MaterialTheme.typography.bodySmall,
            color = c.soft,
            textAlign = TextAlign.Center,
            modifier = Modifier.fillMaxWidth(),
        )
    }

    if (languageSheet) {
        SchiftaSheet(onDismiss = { languageSheet = false }, title = stringResource(R.string.language)) {
            RowGroup {
                ChoiceRow(stringResource(R.string.language_system), languageTag.isEmpty()) {
                    languageSheet = false
                    AppCompatDelegate.setApplicationLocales(LocaleListCompat.getEmptyLocaleList())
                }
                LANGUAGES.forEach { (tag, name) ->
                    ChoiceRow(name, languageTag == tag) {
                        languageSheet = false
                        AppCompatDelegate.setApplicationLocales(LocaleListCompat.forLanguageTags(tag))
                    }
                }
            }
        }
    }

    if (themeSheet) {
        SchiftaSheet(onDismiss = { themeSheet = false }, title = stringResource(R.string.appearance)) {
            RowGroup {
                listOf("system" to R.string.theme_system, "light" to R.string.theme_light, "dark" to R.string.theme_dark).forEach { (value, label) ->
                    ChoiceRow(stringResource(label), theme == value) {
                        themeSheet = false
                        theme = value
                        vm.settings.theme = value
                    }
                }
            }
        }
    }

    if (deleteSheet) {
        DeleteAccountSheet(vm, email = me.email, demo = demo, onDismiss = { deleteSheet = false })
    }
}

@Composable
private fun ChoiceRow(title: String, selected: Boolean, onClick: () -> Unit) {
    val c = Schifta.colors
    Row(verticalAlignment = Alignment.CenterVertically) {
        NavRow(title, onClick, modifier = Modifier.weight(1f), showArrow = false)
        if (selected) {
            Icon(Icons.Filled.Check, contentDescription = stringResource(R.string.selected), tint = c.accent, modifier = Modifier.padding(end = 20.dp))
        }
    }
}

/**
 * Konto in der App löschen (POST /api/privacy { action: "deleteAccount", confirm }).
 * Zur Bestätigung wird die eigene E-Mail-Adresse eingetippt — so verlangt es der Server.
 */
@Composable
private fun DeleteAccountSheet(vm: MainViewModel, email: String, demo: Boolean, onDismiss: () -> Unit) {
    val c = Schifta.colors
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var typed by rememberSaveable { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<UiText?>(null) }

    SchiftaSheet(onDismiss = { if (!busy) onDismiss() }, title = stringResource(R.string.delete_account)) {
        Text(stringResource(R.string.delete_what), style = MaterialTheme.typography.bodyLarge, color = c.ink)
        VSpace(12.dp)
        Text(stringResource(R.string.delete_kept), style = MaterialTheme.typography.bodyLarge, color = c.soft)
        VSpace(20.dp)
        if (demo) {
            // Das Demo-Konto teilen sich alle, die die Demo ansehen — es wird nicht gelöscht.
            Text(stringResource(R.string.delete_demo), style = MaterialTheme.typography.bodyLarge, color = c.ink)
            VSpace(20.dp)
            PrimaryButton(stringResource(R.string.demo_end), { onDismiss(); vm.signOut() })
        } else {
            Text(stringResource(R.string.delete_confirm_hint, email), style = MaterialTheme.typography.bodyMedium, color = c.soft)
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
                Text(it.text(), style = MaterialTheme.typography.bodyMedium, color = c.danger)
            }
            VSpace(20.dp)
            PrimaryButton(
                stringResource(R.string.delete_now),
                {
                    busy = true
                    error = null
                    scope.launch {
                        // Bei Erfolg meldet das ViewModel ab; die Ansicht verschwindet von selbst.
                        error = vm.deleteAccount(typed.trim())
                        busy = false
                    }
                },
                enabled = typed.trim().equals(email, ignoreCase = true),
                loading = busy,
                danger = true,
            )
        }
        VSpace(4.dp)
        TextKey(stringResource(R.string.delete_on_web), { Intents.openUrl(context, Intents.DELETE_URL) }, Modifier.fillMaxWidth(), color = c.soft)
    }
}

/** Die Erlaubnis für das Sprachmodell lässt sich hier jederzeit zurücknehmen. */
@Composable
private fun AvenPermission(vm: MainViewModel) {
    val status by vm.aiStatus.collectAsStateWithLifecycle()
    val scope = rememberCoroutineScope()
    var busy by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) { vm.openAven() }
    val s = status ?: return
    // Weder Modell noch Frage: Aven antwortet hier mit festen Regeln, es gibt nichts zu erlauben.
    if (!s.model && !s.askConsent) return
    NavRow(
        stringResource(R.string.aven_permission),
        {
            if (!busy) {
                busy = true
                scope.launch {
                    vm.allowAven(!s.model)
                    busy = false
                }
            }
        },
        value = stringResource(if (s.model) R.string.on else R.string.off),
        showArrow = false,
    )
}
