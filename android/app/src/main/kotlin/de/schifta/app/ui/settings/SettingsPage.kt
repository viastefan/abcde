package de.schifta.app.ui.settings

import android.Manifest
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.AlertDialog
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
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import de.schifta.app.BuildConfig
import de.schifta.app.R
import de.schifta.app.core.Countdown
import de.schifta.app.core.PrivacyOverview
import de.schifta.app.core.ProfileResponse
import de.schifta.app.ui.Intents
import de.schifta.app.ui.MainViewModel
import de.schifta.app.ui.UiText
import de.schifta.app.ui.components.AvenIris
import de.schifta.app.ui.components.CountBadge
import de.schifta.app.ui.components.NavRow
import de.schifta.app.ui.components.Page
import de.schifta.app.ui.components.RowGroup
import de.schifta.app.ui.components.SectionTitle
import de.schifta.app.ui.components.TextKey
import de.schifta.app.ui.components.VSpace
import de.schifta.app.ui.home.LocationSheet
import de.schifta.app.ui.theme.Schifta
import de.schifta.app.ui.toUiText
import de.schifta.app.ui.web.Area
import de.schifta.app.ui.web.AreaRow
import de.schifta.app.ui.web.IconRow
import de.schifta.app.ui.web.LineMark
import de.schifta.app.ui.web.SettingRow
import kotlinx.coroutines.launch

/** Diese Bereiche gehören zu einem selbst und stehen direkt in „Mehr", in der Reihenfolge des iPhones. */
private val OWN = listOf(Area.PROGRESS, Area.EARNINGS, Area.STAFF, Area.KEYS, Area.ABSENCES, Area.OBJECTS)

/**
 * „Mehr", gebaut wie `SettingsView` auf dem iPhone: oben die eigene Karte, dann die Bereiche, darunter Einstellungen, Standort, Tarif,
 * Hilfe und die eigenen Daten, ganz unten Abmelden.
 */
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
    val me = profile.me ?: return
    val firm by vm.company.data.collectAsStateWithLifecycle()
    var cardSheet by rememberSaveable { mutableStateOf(false) }

    // Verwaltung: alle Bereiche der Firma nach Gruppen, eine Ebene tiefer (wie `AdminHubView` auf dem iPhone).
    var hub by rememberSaveable { mutableStateOf(false) }
    if (hub && me.isLead) {
        BackHandler { hub = false }
        Page(stringResource(R.string.hub_title), onClose = { hub = false }, inTab = onClose == null) {
            Area.groups.forEachIndexed { i, (title, areas) ->
                Head(title, first = i == 0)
                RowGroup { areas.filter { it.query(true) != null }.forEach { area -> AreaRow(area) { onArea(area) } } }
            }
            // Land und Bundesland: danach richten sich Feiertage, Pausen und Regeln (große Räder wie am iPhone).
            var region by rememberSaveable { mutableStateOf(false) }
            VSpace(24.dp)
            RowGroup { NavRow(stringResource(R.string.region_row), { region = true }) }
            if (region) de.schifta.app.ui.admin.RegionSheet(vm, onDismiss = { region = false })
        }
        return
    }

    Page(stringResource(R.string.settings_title), onClose = onClose) {
        val tarif = firm?.company?.takeIf { !me.isClient }?.let { it.meinTarif ?: "free" }
        val role = stringResource(if (me.isClient) R.string.role_client else if (firm?.isOwner == true) R.string.role_owner else if (me.isLead) R.string.role_lead else R.string.role_worker)
        ProfileHero(
            name = me.name.ifBlank { me.email }, photo = me.avatarUrl, role = role, tarif = tarif, email = me.email,
            note = if (demo) stringResource(R.string.demo_badge) else null,
            onCard = { cardSheet = true },
        )
        if (cardSheet) MyCardSheet(vm, profile) { cardSheet = false }
        VSpace(10.dp)
        if (me.isLead) {
            ConnectCard(onConnect)
            VSpace(10.dp)
            HubCard { hub = true }
            VSpace(10.dp)
        } else if (tarif != null) {
            MyPlanCard(tarif, own = firm?.company?.tarifVon == "selbst")
            VSpace(10.dp)
        }
        if (!me.isClient && Area.MARKET.query(me.isLead) != null) {
            // Der Marktplatz ist erst einmal draußen (Stefan, 30.12.2026, 14:12): keine große Karte mehr, nur eine ruhige Zeile
            // ohne Zeichen. Ein Tipp öffnet ihn zum Ansehen.
            RowGroup { NavRow(stringResource(R.string.market_look), { onArea(Area.MARKET) }) }
            VSpace(10.dp)
        }
        // Was man für sich braucht, in einer Liste. Alles zur Firma liegt hinter „Verwaltung".
        val news = vm.inbox.data.collectAsStateWithLifecycle().value?.unread ?: 0
        RowGroup {
            IconRow(R.string.tab_inbox, onInbox, trail = { if (news > 0) CountBadge(news) }) { LineMark(R.drawable.i3d_glocke) }
            if (!me.isClient) {
                IconRow(R.drawable.i3d_uhr, R.string.timesheet_title, onTimes)
                // Objekte hat die Leitung unten in der Leiste, hier stehen sie nicht noch einmal (Stefan, 31.12.2026, 11:23).
                OWN.filter { it.query(me.isLead) != null && !(me.isLead && it == Area.OBJECTS) }.forEach { area -> AreaRow(area) { onArea(area) } }
                // Nello erkennt man überall an der Kugel, nie an einem anderen Zeichen.
                IconRow(R.string.aven_ask, onAven) { AvenIris(28.dp) }
                if (!me.isLead) IconRow(R.string.connect_title, onConnect) { LineMark(R.drawable.ic_link) }
            }
        }
        // Mitarbeitende haben keine Verwaltung: der Rest steht gleich hier, nach Gruppen.
        if (!me.isClient && !me.isLead) Area.groups.forEach { (title, areas) ->
            val shown = areas.filter { it.query(false) != null && it !in OWN && it != Area.MARKET }
            if (shown.isNotEmpty()) {
                Head(title)
                RowGroup { shown.forEach { area -> AreaRow(area) { onArea(area) } } }
            }
        }

        Head(R.string.mehr_settings)
        SettingsRows(vm, client = me.isClient, lead = me.isLead)

        if (firm?.isOwner == true && me.isLead) PlanRows(vm, firm?.company?.tarif, firm?.company?.planEnds)

        Head(R.string.mehr_help)
        HelpRows(vm)

        Head(R.string.mehr_data)
        DataRows(vm, me.email, demo, client = me.isClient, owner = firm?.isOwner == true)

        VSpace(20.dp)
        SignOutRow(vm, demo)
        VSpace(16.dp)
        Text(
            stringResource(R.string.version, BuildConfig.VERSION_NAME),
            style = MaterialTheme.typography.bodySmall,
            color = c.soft,
            textAlign = TextAlign.Center,
            modifier = Modifier.fillMaxWidth(),
        )
    }
}

@Composable
private fun Head(title: Int, first: Boolean = false) =
    SectionTitle(stringResource(title), Modifier.padding(top = if (first) 4.dp else 24.dp, bottom = 10.dp))

/** Darstellung, Countdown und Standort. */
@Composable
private fun SettingsRows(vm: MainViewModel, client: Boolean, lead: Boolean) {
    val context = LocalContext.current
    var look by rememberSaveable { mutableStateOf(false) }
    var place by rememberSaveable { mutableStateOf(false) }
    // Nach der Rückkehr aus den Android-Einstellungen den Stand neu lesen.
    var tick by remember { mutableIntStateOf(0) }
    LifecycleResumeEffect(Unit) {
        tick++
        onPauseOrDispose { }
    }
    val notesOn = remember(tick) { Countdown.allowed(context) }
    val locationOn = remember(tick) { vm.location.hasPermission() }
    // Countdown auf dem Sperrbildschirm: die Erlaubnis fragt Android erst, wenn man ihn einschaltet.
    var countdown by remember { mutableStateOf(vm.settings.countdown) }
    var notesAsked by rememberSaveable { mutableStateOf(false) }
    val askNotes = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { ok ->
        tick++
        countdown = ok
        vm.setCountdown(ok)
    }
    RowGroup {
        SettingRow(R.drawable.ic_look, stringResource(R.string.appearance), { look = true }, value = lookLine(vm))
        if (!client) {
            SettingRow(
                R.drawable.i3d_glocke, stringResource(R.string.count_setting),
                {
                    if (countdown && notesOn) {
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
            // Alles zum Standort steht in einem eigenen Blatt (LocationSheet.kt), für die Leitung mit den Regeln der Firma.
            SettingRow(R.drawable.i3d_rundgang, stringResource(R.string.loc_title), { place = true }, value = stringResource(if (locationOn) R.string.on else R.string.off))
        }
    }
    if (look) LookSheet(vm) { look = false }
    if (place) LocationSheet(vm, lead = lead) {
        place = false
        tick++
    }
}

/** Idee oder Problem geht direkt an uns, Fragen per E-Mail, dazu die beiden Pflicht-Seiten. */
@Composable
private fun HelpRows(vm: MainViewModel) {
    val context = LocalContext.current
    RowGroup {
        SettingRow(R.drawable.i3d_wunsch, stringResource(R.string.mehr_idea), vm::openProblem)
        SettingRow(
            R.drawable.i3d_chat, stringResource(R.string.mehr_contact),
            {
                val ok = Intents.mailSupport(context, "Stundello ${BuildConfig.VERSION_NAME}, Android ${android.os.Build.VERSION.RELEASE}, ${android.os.Build.MODEL}", "")
                if (!ok) vm.say(UiText.Plain(BuildConfig.SUPPORT_EMAIL))
            },
            value = BuildConfig.SUPPORT_EMAIL,
        )
        SettingRow(R.drawable.ic_lock, stringResource(R.string.privacy), { Intents.openUrl(context, Intents.PRIVACY_URL) })
        SettingRow(R.drawable.i3d_dokumente, stringResource(R.string.imprint), { Intents.openUrl(context, Intents.IMPRINT_URL) })
    }
}

/** Was über mich gespeichert ist, laden, Sprachmodell und Konto löschen. Läuft ein Lösch-Antrag, steht er hier und lässt sich zurücknehmen. */
@Composable
private fun DataRows(vm: MainViewModel, email: String, demo: Boolean, client: Boolean, owner: Boolean) {
    val c = Schifta.colors
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var stored by rememberSaveable { mutableStateOf(false) }
    var delete by rememberSaveable { mutableStateOf(false) }
    var exporting by remember { mutableStateOf(false) }
    var undoing by remember { mutableStateOf(false) }
    var privacy by remember { mutableStateOf<PrivacyOverview?>(null) }
    // Nur wer eine Firma führt, kann einen offenen Antrag haben. Für alle anderen spart das die Anfrage.
    LaunchedEffect(owner, demo) { if (owner && !demo) vm.privacy().getOrNull()?.let { privacy = it } }

    val export: () -> Unit = {
        if (!exporting) {
            exporting = true
            scope.launch {
                val result = vm.exportMyData()
                exporting = false
                val file = result.getOrNull()
                if (file != null) Intents.shareFile(context, file, "application/json", context.getString(R.string.export_data))
                else vm.say(result.exceptionOrNull()?.toUiText() ?: UiText.Res(R.string.error_generic))
            }
        }
    }
    RowGroup {
        if (!client) ModelRow(vm)
        SettingRow(R.drawable.i3d_formular, stringResource(R.string.mehr_stored), { stored = true })
        SettingRow(R.drawable.ic_download, stringResource(R.string.export_data), export, busy = exporting)
        val due = privacy?.deletionDueBy
        if (due != null) {
            DeletionPending(due, undoing) {
                undoing = true
                scope.launch {
                    if (vm.cancelDeletion()) {
                        privacy = privacy?.copy(deletionDueBy = null)
                        vm.say(UiText.Res(R.string.mehr_del_undone))
                    }
                    undoing = false
                }
            }
        } else SettingRow(R.drawable.ic_trash, stringResource(R.string.delete_account), { delete = true }, tint = c.danger)
    }
    if (stored) StoredSheet(vm, exporting, export) { stored = false }
    if (delete) DeleteAccountSheet(vm, email, demo, owner, onPending = { due -> privacy = (privacy ?: PrivacyOverview()).copy(deletionDueBy = due) }) { delete = false }
}

/** Abmelden fragt nach, wie auf dem iPhone. In der Demo geht nichts verloren, dort geht es gleich. */
@Composable
private fun SignOutRow(vm: MainViewModel, demo: Boolean) {
    val c = Schifta.colors
    var ask by remember { mutableStateOf(false) }
    RowGroup { SettingRow(R.drawable.ic_exit, stringResource(R.string.sign_out), { if (demo) vm.signOut() else ask = true }) }
    if (ask) AlertDialog(
        onDismissRequest = { ask = false }, containerColor = c.card,
        title = { Text(stringResource(R.string.mehr_out_ask), color = c.ink) },
        confirmButton = { TextKey(stringResource(R.string.sign_out), { ask = false; vm.signOut() }, color = c.danger) },
        dismissButton = { TextKey(stringResource(R.string.cancel), { ask = false }) },
    )
}
