package de.schifta.app.ui.settings

import androidx.compose.runtime.LaunchedEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.compose.ui.draw.clip
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.background
import de.schifta.app.ui.components.SectionTitle
import de.schifta.app.ui.web.Area
import de.schifta.app.ui.web.AreaRow
import de.schifta.app.ui.web.IconRow
import android.Manifest
import android.app.Activity
import androidx.appcompat.app.AppCompatDelegate
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Check
import androidx.compose.material3.Icon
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
import de.schifta.app.ui.theme.TileGlow
import de.schifta.app.ui.web.LineMark
import de.schifta.app.ui.components.CardShape
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.graphics.Color
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.clickable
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
import de.schifta.app.ui.components.Avatar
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

    Page(stringResource(R.string.settings_title), onClose = onClose) {
        val firm by vm.company.data.collectAsStateWithLifecycle()
        val plan = when (firm?.company?.meinTarif) { "ultra" -> "Ultra"; "team" -> "Plus"; else -> null }
        ProfileHero(
            name = me.name.ifBlank { me.email }, photo = me.avatarUrl,
            role = stringResource(if (me.isClient) R.string.role_client else if (me.isLead) R.string.role_lead else R.string.role_worker),
            company = profile.company?.name?.takeIf { it.isNotBlank() },
            email = me.email,
            note = if (demo) stringResource(R.string.demo_badge) else null,
            plan = plan?.takeIf { !me.isClient }?.let { if (firm?.company?.tarifVon == "firma") stringResource(R.string.plan_via_company, it) else it },
            onCard = { cardSheet = true },
        )
        // Dahinter steckt alles wie bisher: die Karte, wie andere sie sehen, und das Bearbeiten.
        if (cardSheet) {
            SchiftaSheet(onDismiss = { cardSheet = false }) {
                ProfileCard(vm, null, me.name.ifBlank { me.email }, photo = me.avatarUrl)
                VSpace(12.dp)
                ProfileEdit(vm, me.name, me.about, me.avatarUrl)
            }
        }
        VSpace(14.dp)
        RowGroup {
            IconRow(R.drawable.i3d_glocke, R.string.tab_inbox, onInbox)
            if (!me.isClient) IconRow(R.drawable.i3d_uhr, R.string.timesheet_title, onTimes)
        }
        if (!me.isClient) {
            SectionTitle(stringResource(R.string.group_ai), Modifier.padding(top = 24.dp, bottom = 10.dp))
            RowGroup {
                // Aven erkennt man überall an der Iris, nie an einem anderen Zeichen.
                IconRow(R.string.aven_ask, onAven) { AvenIris(28.dp, assemble = false) }
                if (me.isLead) IconRow(R.string.connect_title, onConnect, trail = { BrandDots() }) { LineMark(R.drawable.ic_link) }
                AvenPermission(vm)
            }
        }
        // Alle Bereiche, nach Gruppen. Jede Person sieht nur, was es für sie gibt.
        if (!me.isClient) Area.groups.forEach { (title, areas) ->
            SectionTitle(stringResource(title), Modifier.padding(top = 24.dp, bottom = 10.dp))
            RowGroup { areas.filter { it.query(me.isLead) != null }.forEach { area -> AreaRow(area) { onArea(area) } } }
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

/** Claude, ChatGPT und Gemini in überlappenden Kreisen, rechts in der Zeile. */
@Composable
private fun BrandDots() = Row(Modifier.padding(end = 4.dp), horizontalArrangement = androidx.compose.foundation.layout.Arrangement.spacedBy((-7).dp)) {
    listOf(R.drawable.brand_claude, R.drawable.brand_openai, R.drawable.brand_gemini).forEach { mark ->
        Box(
            Modifier.size(28.dp).clip(CircleShape).background(Schifta.colors.card).padding(1.5.dp).clip(CircleShape).background(Schifta.colors.fill),
            contentAlignment = Alignment.Center,
        ) {
            androidx.compose.foundation.Image(
                androidx.compose.ui.res.painterResource(mark),
                contentDescription = null,
                modifier = Modifier.size(15.dp),
                colorFilter = if (mark == R.drawable.brand_openai) androidx.compose.ui.graphics.ColorFilter.tint(Schifta.colors.ink) else null,
            )
        }
    }
}

/** Kopf von „Mehr" wie auf dem iPhone: geputzte Fliesen im Markenverlauf mit Bild, Name, Rolle und Adresse, darunter „Meine Karte". */
@Composable
private fun ProfileHero(name: String, photo: String?, role: String, company: String?, email: String, note: String?, plan: String?, onCard: () -> Unit) {
    Box(Modifier.fillMaxWidth().clip(CardShape)) { TileGlow(Modifier.matchParentSize()); Column(Modifier.fillMaxWidth().padding(18.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Avatar(name, size = 58.dp, photo = photo)
            Spacer(Modifier.width(14.dp))
            Column(Modifier.weight(1f)) {
                Text(name, style = MaterialTheme.typography.headlineSmall, color = Color.White, maxLines = 1, overflow = TextOverflow.Ellipsis)
                // Der Tarif steht ruhig in derselben Zeile, ohne Marke (Stefan, 26.12.2026, 13:33).
                Text(listOfNotNull(role, plan).joinToString(", "), style = MaterialTheme.typography.bodyMedium, color = Color.White.copy(alpha = 0.9f), maxLines = 1, overflow = TextOverflow.Ellipsis)
                // Die Firma in eigener Zeile wie auf dem iPhone: in einer Zeile war hinten alles abgeschnitten.
                if (company != null) Text(company, style = MaterialTheme.typography.bodyMedium, color = Color.White.copy(alpha = 0.72f), maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
        }
        VSpace(14.dp)
        Text(email, style = MaterialTheme.typography.bodyMedium, color = Color.White.copy(alpha = 0.9f), maxLines = 1, overflow = TextOverflow.Ellipsis)
        if (note != null) Text(note, style = MaterialTheme.typography.bodySmall, color = Color.White.copy(alpha = 0.7f))
        VSpace(14.dp)
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(
                Modifier.clip(CircleShape).background(Color.White.copy(alpha = 0.16f)).clickable(role = Role.Button, onClick = onCard).heightIn(min = 44.dp).padding(horizontal = 16.dp),
                contentAlignment = Alignment.Center,
            ) { Text(stringResource(R.string.pk_mine), style = MaterialTheme.typography.titleSmall, color = Color.White, maxLines = 1) }
        }
    } }
}
