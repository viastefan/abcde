package de.schifta.app.ui.home

import android.Manifest
import android.app.Activity
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateContentSize
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.core.app.ActivityCompat
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import de.schifta.app.R
import de.schifta.app.core.LocationWho
import de.schifta.app.ui.Intents
import de.schifta.app.ui.MainViewModel
import de.schifta.app.ui.UiText
import de.schifta.app.ui.components.Avatar
import de.schifta.app.ui.components.SchiftaSheet
import de.schifta.app.ui.components.SectionTitle
import de.schifta.app.ui.components.VSpace
import de.schifta.app.ui.theme.Schifta
import kotlinx.coroutines.launch

private val VIEWERS = listOf("team", "admin", "none")
private val RADII = listOf(50, 100, 150, 200, 300, 500, 1000)

/**
 * „Standort bei Schichten" (Stefan, 29.12.2026: „viel zu viel, zu unübersichtlich"), gebaut wie `LocationSheet` auf dem iPhone: oben
 * dieses Handy und wer mich sieht, darunter für die Leitung, wo eine Schicht starten darf. Team und Umkreise klappen auf.
 * Ersetzt den alten Schalter „Standort beim Schichtstart verlangen" (Prüfung 31.12.2026, 18.2 und 18.3).
 */
@Composable
fun LocationSheet(vm: MainViewModel, lead: Boolean, onDismiss: () -> Unit) {
    val c = Schifta.colors
    val scope = rememberCoroutineScope()
    val firm by vm.company.data.collectAsStateWithLifecycle()
    val company = firm?.company
    var who by remember { mutableStateOf<LocationWho?>(null) }
    var mine by remember { mutableStateOf("admin") }
    var preset by remember { mutableStateOf("admin") }
    var rule by remember(company?.startRule, company?.locationRequired) { mutableStateOf(company?.startRule ?: if (company?.locationRequired == false) "frei" else "km") }
    val radius = remember { mutableStateMapOf<String, Int>() }
    var showTeam by remember { mutableStateOf(false) }
    var showSites by remember { mutableStateOf(false) }
    var fail by remember { mutableStateOf<UiText?>(null) }
    LaunchedEffect(Unit) {
        vm.locationWho()?.let {
            who = it
            mine = it.visibility
            preset = it.companyDefault ?: "admin"
        }
    }
    // Sofort zeigen, dann sichern. Klappt es nicht, steht der alte Stand wieder da und darüber, warum.
    val save: (suspend () -> UiText?, () -> Unit) -> Unit = { send, undo ->
        fail = null
        scope.launch {
            send()?.let {
                undo()
                fail = it
            }
        }
    }

    SchiftaSheet(onDismiss = onDismiss, title = stringResource(R.string.loc_title)) {
        Text(stringResource(R.string.loc_sub), style = MaterialTheme.typography.bodyLarge, color = c.soft)
        fail?.let {
            VSpace(14.dp)
            Text(
                when (it) { is UiText.Plain -> it.text; is UiText.Res -> stringResource(it.id) },
                style = MaterialTheme.typography.bodyMedium, color = c.danger,
                modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(c.danger.copy(alpha = 0.1f)).padding(horizontal = 16.dp, vertical = 13.dp),
            )
        }
        VSpace(18.dp)
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            PhoneCard(vm, needed = company?.mustLocate == true)
            if (who?.solo == false) {
                LocCard {
                    Text(stringResource(R.string.loc_who), style = MaterialTheme.typography.titleMedium, color = c.ink)
                    VSpace(10.dp)
                    Segments(VIEWERS.map { it to viewerName(it) }, mine) { v ->
                        val before = mine
                        mine = v
                        save({ vm.setLocationViewers(v) }) { mine = before }
                    }
                    VSpace(10.dp)
                    Text(
                        stringResource(when (mine) { "team" -> R.string.loc_who_team; "none" -> R.string.loc_who_none; else -> R.string.loc_who_lead }),
                        style = MaterialTheme.typography.bodyMedium, color = c.soft,
                    )
                }
            }
        }
        if (lead && company != null) {
            SectionTitle(stringResource(R.string.loc_firm), Modifier.padding(top = 24.dp, bottom = 10.dp))
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                LocCard {
                    Text(stringResource(R.string.loc_start), style = MaterialTheme.typography.titleMedium, color = c.ink)
                    VSpace(10.dp)
                    Segments(listOf("objekt" to stringResource(R.string.loc_start_site), "km" to stringResource(R.string.loc_start_km), "frei" to stringResource(R.string.loc_start_all)), rule) { v ->
                        val before = rule
                        rule = v
                        save({ vm.setStartRule(v) }) { rule = before }
                    }
                    VSpace(10.dp)
                    Text(
                        stringResource(when (rule) { "objekt" -> R.string.loc_start_site_text; "frei" -> R.string.loc_start_all_text; else -> R.string.loc_start_km_text }),
                        style = MaterialTheme.typography.bodyMedium, color = c.soft,
                    )
                }
                if (who?.solo == false) {
                    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(24.dp)).background(c.card).animateContentSize()) {
                        PickLine(stringResource(R.string.loc_preset), stringResource(R.string.loc_preset_text), VIEWERS.map { it to viewerName(it) }, preset) { v ->
                            val before = preset
                            preset = v
                            save({ vm.setLocationPreset(v) }) { preset = before }
                        }
                        val members = who?.members.orEmpty()
                        if (members.isNotEmpty()) {
                            FoldLine(stringResource(R.string.loc_team), "${members.size}", showTeam) { showTeam = !showTeam }
                            AnimatedVisibility(showTeam) {
                                Column(Modifier.padding(bottom = 8.dp)) {
                                    members.forEach { m ->
                                        Row(Modifier.fillMaxWidth().padding(horizontal = 18.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                                            Avatar(m.name.ifBlank { m.email }, size = 32.dp, email = m.email)
                                            Spacer(Modifier.width(12.dp))
                                            Text(m.name.ifBlank { m.email }, style = MaterialTheme.typography.titleSmall, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                                            Spacer(Modifier.width(8.dp))
                                            Text(viewerName(m.visibility), style = MaterialTheme.typography.bodyMedium, color = c.soft, maxLines = 1)
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
                val sites = company.sites.orEmpty().filter { it.name.isNotBlank() }
                if (sites.isNotEmpty()) {
                    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(24.dp)).background(c.card).animateContentSize()) {
                        FoldLine(stringResource(R.string.loc_radius), "${sites.size}", showSites) { showSites = !showSites }
                        AnimatedVisibility(showSites) {
                            Column {
                                sites.forEach { s ->
                                    val now = radius[s.name] ?: (s.radiusM ?: 200.0).toInt()
                                    PickLine(s.name, null, RADII.map { "$it" to stringResource(R.string.loc_meters, it) }, "$now", shown = stringResource(R.string.loc_meters, now)) { v ->
                                        val before = radius[s.name]
                                        radius[s.name] = v.toInt()
                                        save({ vm.setSiteRadius(s.name, v.toInt()) }) { if (before == null) radius.remove(s.name) else radius[s.name] = before }
                                    }
                                }
                                Text(stringResource(R.string.loc_radius_text), style = MaterialTheme.typography.bodyMedium, color = c.soft, modifier = Modifier.padding(start = 18.dp, end = 18.dp, top = 6.dp, bottom = 16.dp))
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun viewerName(v: String): String = stringResource(when (v) { "team" -> R.string.team_title; "none" -> R.string.loc_nobody; else -> R.string.role_lead })

@Composable
private fun LocCard(content: @Composable ColumnScope.() -> Unit) =
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(24.dp)).background(Schifta.colors.card).padding(18.dp), content = content)

/** Dieses Handy: erlaubt, aus oder noch nie gefragt, daneben die eine passende Taste. */
@Composable
private fun PhoneCard(vm: MainViewModel, needed: Boolean) {
    val c = Schifta.colors
    val context = LocalContext.current
    val gate = rememberLocationGate(vm)
    // Nach der Rückkehr aus den Einstellungen des Handys den Stand neu lesen.
    var tick by remember { mutableIntStateOf(0) }
    LifecycleResumeEffect(Unit) {
        tick++
        onPauseOrDispose { }
    }
    val on = remember(tick) { vm.location.hasPermission() }
    val open = remember(tick) { vm.settings.locationChoice == "unset" }
    Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(24.dp)).background(c.card).padding(start = 18.dp, end = 14.dp, top = 14.dp, bottom = 14.dp), verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            Text(stringResource(if (on) R.string.loc_phone_on else if (open) R.string.loc_phone_open else R.string.loc_phone_off), style = MaterialTheme.typography.titleMedium, color = c.ink)
            Text(stringResource(if (on) R.string.loc_phone_on_text else if (needed) R.string.loc_phone_needed else R.string.loc_phone_free), style = MaterialTheme.typography.bodyMedium, color = c.soft)
        }
        Spacer(Modifier.width(12.dp))
        Box(
            Modifier.clip(CircleShape).background(if (on) c.ink.copy(alpha = 0.07f) else de.schifta.app.ui.components.mainKey()).clickable(role = Role.Button) {
                if (on) {
                    // Ausschalten geht nur in den Einstellungen des Handys.
                    Intents.openAppSettings(context)
                } else {
                    gate.explain(needed) { granted ->
                        tick++
                        val activity = context as? Activity
                        val canAskAgain = activity != null && ActivityCompat.shouldShowRequestPermissionRationale(activity, Manifest.permission.ACCESS_FINE_LOCATION)
                        // Android fragt nicht mehr von selbst: direkt zu den Einstellungen der App.
                        if (!granted && vm.settings.locationChoice == "yes" && !canAskAgain) Intents.openAppSettings(context)
                    }
                }
            }.heightIn(min = 40.dp).padding(horizontal = 16.dp),
            contentAlignment = Alignment.Center,
        ) { Text(stringResource(if (on) R.string.loc_change else R.string.loc_allow), style = MaterialTheme.typography.titleSmall, color = c.ink, maxLines = 1) }
    }
}

/** Drei kurze Wörter statt drei Absätze, gleich breit und niedrig. */
@Composable
private fun Segments(items: List<Pair<String, String>>, value: String, pick: (String) -> Unit) {
    val c = Schifta.colors
    Row(Modifier.fillMaxWidth().clip(CircleShape).background(c.ink.copy(alpha = 0.07f)).padding(3.dp)) {
        items.forEach { (id, name) ->
            val on = id == value
            Box(
                Modifier.weight(1f).clip(CircleShape).background(if (on) (if (c.isDark) Color(0xFF34383E) else Color.White) else Color.Transparent)
                    .clickable(role = Role.RadioButton) { if (!on) pick(id) }.semantics { selected = on }.heightIn(min = 38.dp).padding(horizontal = 4.dp),
                contentAlignment = Alignment.Center,
            ) { Text(name, style = MaterialTheme.typography.titleSmall, color = if (on) c.ink else c.soft, maxLines = 1, softWrap = false) }
        }
    }
}

/** Zeile mit Wert, ein Tipp öffnet die Auswahl des Systems. */
@Composable
private fun PickLine(title: String, text: String?, items: List<Pair<String, String>>, value: String, shown: String? = null, pick: (String) -> Unit) {
    val c = Schifta.colors
    var open by remember { mutableStateOf(false) }
    Box {
        Row(Modifier.fillMaxWidth().clickable(role = Role.DropdownList) { open = true }.heightIn(min = 52.dp).padding(horizontal = 18.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(title, style = MaterialTheme.typography.titleMedium, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
                if (text != null) Text(text, style = MaterialTheme.typography.bodyMedium, color = c.soft)
            }
            Spacer(Modifier.width(10.dp))
            Text(shown ?: items.firstOrNull { it.first == value }?.second.orEmpty(), style = MaterialTheme.typography.titleSmall, color = c.soft, maxLines = 1)
        }
        DropdownMenu(expanded = open, onDismissRequest = { open = false }, shape = RoundedCornerShape(20.dp), containerColor = c.paper) {
            items.forEach { (id, name) ->
                DropdownMenuItem(
                    text = { Text(name, style = MaterialTheme.typography.bodyLarge, color = if (id == value) c.accent else c.ink) },
                    onClick = {
                        open = false
                        if (id != value) pick(id)
                    },
                )
            }
        }
    }
}

/** Zeile, die einen Abschnitt auf- und zuklappt. */
@Composable
private fun FoldLine(title: String, value: String, open: Boolean, toggle: () -> Unit) {
    val c = Schifta.colors
    Row(Modifier.fillMaxWidth().clickable(role = Role.Button, onClick = toggle).semantics { selected = open }.heightIn(min = 52.dp).padding(horizontal = 18.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(title, style = MaterialTheme.typography.titleMedium, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
        Spacer(Modifier.width(10.dp))
        Text(value, style = MaterialTheme.typography.titleSmall, color = c.soft, maxLines = 1)
        Spacer(Modifier.width(6.dp))
        Icon(Icons.Filled.KeyboardArrowDown, contentDescription = null, tint = c.faint, modifier = Modifier.size(20.dp).rotate(if (open) 180f else 0f))
    }
}
