package de.schifta.app.ui.times

import androidx.compose.foundation.layout.Box
import de.schifta.app.ui.components.QuietButton
import androidx.compose.foundation.shape.CircleShape
import de.schifta.app.ui.theme.SunkGround
import androidx.compose.material3.Icon
import androidx.compose.ui.semantics.Role
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.ui.draw.clip
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowLeft
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.filled.Share
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import de.schifta.app.R
import de.schifta.app.core.Fmt
import de.schifta.app.ui.Intents
import de.schifta.app.ui.MainViewModel
import de.schifta.app.ui.UiText
import de.schifta.app.ui.components.EmptyState
import de.schifta.app.ui.components.LoadingBox
import de.schifta.app.ui.components.Page
import de.schifta.app.ui.components.PrimaryButton
import de.schifta.app.ui.components.FileSheet
import de.schifta.app.ui.components.SegmentBar
import de.schifta.app.ui.components.SoftCard
import de.schifta.app.ui.components.text
import de.schifta.app.ui.web.LineMark
import de.schifta.app.core.ApiException
import de.schifta.app.ui.components.VSpace
import de.schifta.app.ui.home.ShiftCard
import de.schifta.app.ui.home.appLocale
import de.schifta.app.ui.theme.Schifta
import de.schifta.app.ui.toUiText
import kotlinx.coroutines.launch
import java.io.File
import java.time.YearMonth

private const val PDF = "application/pdf"

/**
 * Stundenzettel, gebaut wie `TimesheetView` auf dem iPhone: ein Umschalter (Zeiten, Protokolle), der Monat mit Summe (GET /api/shifts) und
 * das PDF vom Server (GET /api/export/pdf?kind=times). Jede PDF lässt sich öffnen und über alle Wege des Geräts teilen (FileProvider,
 * keine Speicher-Rechte).
 */
@Composable
fun TimesheetPage(vm: MainViewModel, isLead: Boolean = false, onClose: () -> Unit) {
    val c = Schifta.colors
    val locale = appLocale()
    val scope = rememberCoroutineScope()
    val shifts by vm.shifts.data.collectAsStateWithLifecycle()
    val problem by vm.shifts.error.collectAsStateWithLifecycle()
    val context = LocalContext.current
    var back by rememberSaveable { mutableIntStateOf(0) }
    var part by rememberSaveable { mutableIntStateOf(0) }
    var busy by remember { mutableStateOf(false) }
    var menu by remember { mutableStateOf(false) }
    var ready by remember { mutableStateOf<File?>(null) }

    LaunchedEffect(Unit) { vm.shifts.refresh() }

    val month = YearMonth.now().minusMonths(back.toLong())
    val from = month.atDay(1)
    val to = if (back == 0) Fmt.today() else month.atEndOfMonth()
    val inMonth = shifts.orEmpty()
        .filter { !it.isActive }
        .filter { s -> Fmt.localDate(s.startAt)?.let { YearMonth.from(it) == month } == true }
        .sortedByDescending { it.startAt }
    val total = inMonth.sumOf { it.netMs() }

    val pdf: (Boolean) -> Unit = { share ->
        if (!busy) {
            busy = true
            scope.launch {
                val result = vm.timesheetPdf(from, to)
                busy = false
                val file = result.getOrNull()
                if (file == null) {
                    vm.say(result.exceptionOrNull()?.toUiText() ?: UiText.Res(R.string.error_generic))
                } else if (share || !Intents.openFile(context, file, PDF)) {
                    // Keine PDF-App auf dem Gerät: dann über das Teilen-Menü.
                    Intents.shareFile(context, file, PDF, context.getString(R.string.share_pdf))
                }
            }
        }
    }

    var opened by rememberSaveable { mutableStateOf<String?>(null) }
    var loadingId by remember { mutableStateOf<String?>(null) }
    val protocol: (String, String?) -> Unit = { id, email ->
        if (loadingId == null) {
            loadingId = id
            scope.launch {
                val who = if (email == null) "" else "&email=" + android.net.Uri.encode(email)
                val result = vm.downloadFile("api/shifts/protocol?id=" + android.net.Uri.encode(id) + who)
                loadingId = null
                val file = result.getOrNull()
                val no = result.exceptionOrNull() as? ApiException
                when {
                    file != null -> ready = file
                    // Alter Stand des Servers: den Weg gibt es dort noch nicht.
                    no != null && no.serverMessage == null && (no.status == 404 || no.status == 405) -> vm.say(UiText.Res(R.string.protocol_later))
                    else -> vm.say(result.exceptionOrNull()?.toUiText() ?: UiText.Res(R.string.error_generic))
                }
            }
        }
    }
    ready?.let { file -> FileSheet(file) { ready = null } }
    val turning: @Composable () -> Unit = { CircularProgressIndicator(Modifier.size(18.dp), color = c.faint, strokeWidth = 2.dp) }

    Page(stringResource(R.string.timesheet_title), onClose = onClose) {
        SegmentBar(listOf(stringResource(R.string.mehr_times), stringResource(R.string.mehr_logs)), part) { part = it }
        VSpace(20.dp)
        val failed = problem
        when {
            shifts == null && failed != null -> SoftCard {
                // Ohne Netz und ohne letzten Stand: sagen, was ist, statt ewig zu laden.
                Text(failed.text(), style = MaterialTheme.typography.bodyLarge, color = c.ink)
                VSpace(16.dp)
                QuietButton(stringResource(R.string.retry), { vm.shifts.refresh() })
            }
            shifts == null -> LoadingBox()
            part == 1 -> Protocols(vm, shifts.orEmpty(), isLead, loadingId, protocol)
            else -> {
                // Ein Kopf, weiß eingelassen, wie auf dem iPhone (26.12.2026, 12:51): blättern, die Summe groß, jeder Tag als Spalte aus Punkten.
                val hours = inMonth.groupBy { Fmt.localDate(it.startAt)?.dayOfMonth ?: 0 }.mapValues { (_, l) -> l.sumOf { it.netMs() } / 3_600_000f }
                Box(Modifier.fillMaxWidth().clip(RoundedCornerShape(26.dp))) {
                    SunkGround(Modifier.matchParentSize())
                    Column(Modifier.padding(20.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text(Fmt.month(from, locale), style = MaterialTheme.typography.titleMedium, color = c.ink, maxLines = 1, modifier = Modifier.weight(1f))
                            Turn(Icons.AutoMirrored.Filled.KeyboardArrowLeft, stringResource(R.string.month_prev), back < 24) { back += 1 }
                            Turn(Icons.AutoMirrored.Filled.KeyboardArrowRight, stringResource(R.string.month_next), back > 0) { back -= 1 }
                        }
                        Text(Fmt.duration(total), style = MaterialTheme.typography.displayMedium, color = c.ink, maxLines = 1, modifier = Modifier.padding(top = 6.dp))
                        Text(pluralStringResource(R.plurals.shift_count, inMonth.size, inMonth.size), style = MaterialTheme.typography.bodyLarge, color = c.soft)
                        DotDays(from, hours, locale, Modifier.padding(top = 18.dp))
                        // Eine Taste, dahinter öffnen oder teilen (wie „PDF laden" auf dem iPhone).
                        if (inMonth.isNotEmpty()) Box(Modifier.fillMaxWidth().padding(top = 18.dp)) {
                            PrimaryButton(stringResource(R.string.mehr_pdf), { menu = true }, loading = busy)
                            DropdownMenu(expanded = menu, onDismissRequest = { menu = false }, shape = RoundedCornerShape(20.dp), containerColor = c.card) {
                                DropdownMenuItem(
                                    text = { Text(stringResource(R.string.open_pdf), style = MaterialTheme.typography.bodyLarge, color = c.ink) },
                                    leadingIcon = { LineMark(R.drawable.i3d_dokumente, 22.dp) },
                                    onClick = { menu = false; pdf(false) },
                                )
                                DropdownMenuItem(
                                    text = { Text(stringResource(R.string.share_pdf), style = MaterialTheme.typography.bodyLarge, color = c.ink) },
                                    leadingIcon = { Icon(Icons.Filled.Share, contentDescription = null, tint = c.ink, modifier = Modifier.size(20.dp)) },
                                    onClick = { menu = false; pdf(true) },
                                )
                            }
                        }
                    }
                }
                VSpace(12.dp)
                if (inMonth.isEmpty()) EmptyState(stringResource(R.string.timesheet_empty), icon = R.drawable.i3d_uhr)
                else Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    inMonth.forEach { s ->
                        // Ein Tipp öffnet die Schicht: darunter das Protokoll mit Prüfzeichen als PDF (Stefan, 31.12.2026, 02:39), wie am iPhone.
                        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Box(Modifier.clip(RoundedCornerShape(22.dp)).clickable(role = Role.Button) { opened = if (opened == s.id) null else s.id }) {
                                ShiftCard(s, showDay = Fmt.localDate(s.startAt)?.let { Fmt.dayShort(it, locale) })
                            }
                            if (opened == s.id) {
                                QuietButton(
                                    stringResource(R.string.protocol_pdf), { protocol(s.id, null) }, Modifier.fillMaxWidth(), enabled = loadingId == null,
                                    leading = turning.takeIf { loadingId == s.id },
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

/** Runde Taste zum Blättern auf dem farbigen Kopf. */
@Composable
private fun Turn(icon: androidx.compose.ui.graphics.vector.ImageVector, label: String, on: Boolean, onClick: () -> Unit) {
    Box(
        Modifier.size(48.dp).clip(CircleShape).clickable(enabled = on, role = Role.Button, onClickLabel = label, onClick = onClick),
        contentAlignment = Alignment.Center,
    ) {
        Box(Modifier.size(38.dp).clip(CircleShape).background(Schifta.colors.ink.copy(alpha = if (on) 0.07f else 0.03f)), contentAlignment = Alignment.Center) {
            Icon(icon, contentDescription = label, tint = Schifta.colors.ink.copy(alpha = if (on) 1f else 0.35f))
        }
    }
}
