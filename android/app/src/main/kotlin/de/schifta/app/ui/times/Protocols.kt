package de.schifta.app.ui.times

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import de.schifta.app.R
import de.schifta.app.core.Fmt
import de.schifta.app.core.Shift
import de.schifta.app.core.TeamTime
import de.schifta.app.ui.MainViewModel
import de.schifta.app.ui.components.EmptyState
import de.schifta.app.ui.components.RowGroup
import de.schifta.app.ui.components.SectionTitle
import de.schifta.app.ui.home.appLocale
import de.schifta.app.ui.theme.Schifta
import de.schifta.app.ui.web.LineMark
import java.time.YearMonth
import java.time.format.DateTimeFormatter

/**
 * Je Schicht ein Protokoll mit Zertifikat, nach Monaten (wie `ShiftProtocols` auf dem iPhone, Stefan, 31.12.2026, 02:39: „unter Filter
 * Protokolle"). Die Leitung sieht die Schichten des ganzen Teams, alle anderen ihre eigenen. Ein Tipp lädt die PDF.
 */
@Composable
fun Protocols(vm: MainViewModel, own: List<Shift>, isLead: Boolean, loadingId: String?, onLoad: (id: String, email: String?) -> Unit) {
    val locale = appLocale()
    var team by remember { mutableStateOf<List<TeamTime>>(emptyList()) }
    if (isLead) LaunchedEffect(Unit) { vm.teamTimes()?.let { team = it } }
    val mine = own.filter { !it.isActive && it.endAt != null }.map { TeamTime(id = it.id, startAt = it.startAt, endAt = it.endAt, label = it.label) }
    val lines = (if (isLead && team.isNotEmpty()) team.filter { it.endAt != null } else mine).sortedByDescending { it.startAt }.take(120)
    if (lines.isEmpty()) {
        EmptyState(stringResource(R.string.mehr_log_none), icon = R.drawable.i3d_dokumente)
        return
    }
    val months = lines.groupBy { line -> Fmt.localDate(line.startAt)?.let { YearMonth.from(it) } }
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        months.entries.forEachIndexed { i, (month, list) ->
            if (month != null) SectionTitle(Fmt.month(month.atDay(1), locale), Modifier.padding(top = if (i == 0) 0.dp else 14.dp))
            RowGroup { list.forEach { line -> ProtocolRow(line, busy = loadingId == line.id, free = loadingId == null) { onLoad(line.id, line.userEmail.ifBlank { null }) } } }
        }
    }
}

@Composable
private fun ProtocolRow(line: TeamTime, busy: Boolean, free: Boolean, onClick: () -> Unit) {
    val c = Schifta.colors
    val day = Fmt.localDate(line.startAt)
    val span = Fmt.time(line.startAt) + " – " + Fmt.time(line.endAt)
    Row(
        Modifier.fillMaxWidth().clickable(enabled = free, role = Role.Button, onClickLabel = stringResource(R.string.protocol_pdf), onClick = onClick).defaultMinSize(minHeight = 62.dp).padding(horizontal = 16.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.width(38.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Text(day?.format(DateTimeFormatter.ofPattern("EEE", appLocale())).orEmpty().trimEnd('.'), style = MaterialTheme.typography.bodySmall, color = c.soft, maxLines = 1)
            Text(day?.dayOfMonth?.toString().orEmpty(), style = MaterialTheme.typography.titleLarge, color = c.ink, maxLines = 1)
        }
        Spacer(Modifier.width(12.dp))
        Column(Modifier.weight(1f)) {
            Text(line.label?.takeIf { it.isNotBlank() } ?: stringResource(R.string.without_site), style = MaterialTheme.typography.titleSmall, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(listOf(span, line.userName).filter { it.isNotBlank() }.joinToString(", "), style = MaterialTheme.typography.bodySmall, color = c.soft, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        Spacer(Modifier.width(10.dp))
        Box(Modifier.size(24.dp), contentAlignment = Alignment.Center) {
            if (busy) CircularProgressIndicator(Modifier.size(20.dp), color = c.faint, strokeWidth = 2.dp) else LineMark(R.drawable.ic_download, 21.dp)
        }
    }
}
