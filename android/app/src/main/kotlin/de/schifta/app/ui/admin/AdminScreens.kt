package de.schifta.app.ui.admin

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Place
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import de.schifta.app.R
import de.schifta.app.core.Fmt
import de.schifta.app.core.JobSite
import de.schifta.app.core.Member
import de.schifta.app.core.OverviewMember
import de.schifta.app.core.ProfileResponse
import de.schifta.app.ui.MainViewModel
import de.schifta.app.ui.components.Avatar
import de.schifta.app.ui.components.EmptyState
import de.schifta.app.ui.components.NavRow
import de.schifta.app.ui.components.Page
import de.schifta.app.ui.components.ResourceList
import de.schifta.app.ui.components.RowGroup
import de.schifta.app.ui.components.SectionTitle
import de.schifta.app.ui.components.SoftCard
import de.schifta.app.ui.components.StatusDot
import de.schifta.app.ui.home.HomeHeader
import de.schifta.app.ui.theme.Schifta

/** Start der Leitung: wer arbeitet gerade (GET /api/admin/overview). */
@Composable
fun OverviewScreen(
    vm: MainViewModel,
    profile: ProfileResponse,
    onSettings: () -> Unit,
    onOwnShift: () -> Unit,
    onTeam: () -> Unit,
    onSites: () -> Unit,
    onChat: (String) -> Unit,
) {
    val c = Schifta.colors
    val myEmail = profile.me?.email.orEmpty()
    ResourceList(vm.overview, title = null, onRefresh = { vm.refreshHome(isLead = true) }) { overview ->
        item(key = "head") {
            Column(Modifier.padding(top = 16.dp, bottom = 10.dp)) {
                HomeHeader(profile.me?.name.orEmpty(), onSettings)
            }
        }
        val members = overview.members
        val present = overview.summary?.present ?: members.count { it.active != null }
        val total = overview.summary?.total ?: members.size
        item(key = "summary") {
            SoftCard(color = c.accentSoft) {
                Text(
                    stringResource(R.string.overview_present, present, total),
                    style = MaterialTheme.typography.headlineMedium,
                    color = c.ink,
                )
                Text(stringResource(R.string.overview_hint), style = MaterialTheme.typography.bodyLarge, color = c.soft)
            }
        }
        if (members.isEmpty()) {
            item(key = "empty") { EmptyState(stringResource(R.string.team_empty_title), text = stringResource(R.string.team_empty_text)) }
        }
        // Wer arbeitet, steht oben; dann Pause; dann der Rest nach Namen.
        val sorted = members.sortedWith(compareBy({ if (it.active == null) 2 else if (it.active.status == "paused") 1 else 0 }, { it.name.lowercase() }))
        items(sorted.size, key = { "m-" + sorted[it].email }) { i ->
            val m = sorted[i]
            OverviewRow(m, onClick = if (m.email.equals(myEmail, ignoreCase = true)) null else ({ onChat(m.email) }))
        }
        item(key = "links") {
            RowGroup(Modifier.padding(top = 14.dp)) {
                NavRow(stringResource(R.string.my_shift), onOwnShift, icon = Icons.Filled.PlayArrow)
                NavRow(stringResource(R.string.team_title), onTeam, icon = Icons.Filled.Person)
                NavRow(stringResource(R.string.sites_title), onSites, icon = Icons.Filled.Place)
            }
        }
    }
}

@Composable
private fun OverviewRow(m: OverviewMember, onClick: (() -> Unit)?) {
    val c = Schifta.colors
    val active = m.active
    SoftCard(onClick = onClick, padding = PaddingValues(horizontal = 16.dp, vertical = 14.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Avatar(m.name.ifBlank { m.email })
            Spacer(Modifier.width(14.dp))
            Column(Modifier.weight(1f)) {
                Text(m.name.ifBlank { m.email }, style = MaterialTheme.typography.titleMedium, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
                if (active != null) {
                    val paused = active.status == "paused"
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        StatusDot(if (paused) c.pause else c.live)
                        Spacer(Modifier.width(8.dp))
                        Text(
                            if (paused) {
                                stringResource(R.string.paused_since, Fmt.time(active.breakStartedAt ?: active.startAt))
                            } else {
                                stringResource(R.string.working_since, Fmt.time(active.startAt))
                            },
                            style = MaterialTheme.typography.bodyMedium,
                            color = c.ink,
                        )
                    }
                    val place = active.site?.name?.takeIf { it.isNotBlank() } ?: active.label?.takeIf { it.isNotBlank() }
                    if (place != null) {
                        Text(place, style = MaterialTheme.typography.bodyMedium, color = c.soft, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    }
                } else {
                    val next = m.todayPlan.minByOrNull { it.startTime }
                    val finished = m.todayShifts.lastOrNull { it.endAt != null }
                    Text(
                        when {
                            finished != null -> stringResource(R.string.finished_at, Fmt.time(finished.endAt))
                            next != null && !next.endTime.isNullOrBlank() ->
                                stringResource(R.string.planned_range, next.startTime, next.endTime)
                            next != null -> stringResource(R.string.planned_from, next.startTime)
                            else -> stringResource(R.string.not_working)
                        },
                        style = MaterialTheme.typography.bodyMedium,
                        color = c.soft,
                    )
                }
            }
        }
    }
}

@Composable
private fun roleLabel(m: Member): String = stringResource(
    when {
        m.memberRole == "admin" || m.role == "lead" -> R.string.role_lead
        m.memberRole == "client" -> R.string.role_client
        else -> R.string.role_worker
    },
)

/** Team: alle Personen der Firma (GET /api/company). Antippen öffnet den Chat. */
@Composable
fun TeamPage(vm: MainViewModel, myEmail: String, onClose: () -> Unit, onChat: (String) -> Unit) {
    val c = Schifta.colors
    Page(stringResource(R.string.team_title), onClose = onClose, scroll = false) {
        ResourceList(vm.company, title = null, statusBarInset = false) { company ->
            if (company.members.isEmpty()) {
                item(key = "empty") { EmptyState(stringResource(R.string.team_empty_title), text = stringResource(R.string.team_empty_text)) }
            }
            items(company.members.size, key = { "tm-" + company.members[it].email }) { i ->
                val m = company.members[i]
                val self = m.email.equals(myEmail, ignoreCase = true)
                SoftCard(onClick = if (self) null else ({ onChat(m.email) }), padding = PaddingValues(horizontal = 16.dp, vertical = 14.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Avatar(m.name.ifBlank { m.email })
                        Spacer(Modifier.width(14.dp))
                        Column(Modifier.weight(1f)) {
                            Text(m.name.ifBlank { m.email }, style = MaterialTheme.typography.titleMedium, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            Text(roleLabel(m), style = MaterialTheme.typography.bodyMedium, color = c.soft)
                            Text(m.email, style = MaterialTheme.typography.bodyMedium, color = c.soft, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        }
                    }
                }
            }
        }
    }
}

/** Objekte: Einsatzorte der Firma (GET /api/company, ergänzt um GET /api/sites). */
@Composable
fun SitesPage(vm: MainViewModel, onClose: () -> Unit) {
    val c = Schifta.colors
    val extra by vm.sites.data.collectAsStateWithLifecycle()
    Page(stringResource(R.string.sites_title), onClose = onClose, scroll = false) {
        ResourceList(vm.company, title = null, statusBarInset = false, onRefresh = { vm.company.refresh(); vm.sites.refresh() }) { company ->
            // Zwei Quellen, ein Objekt: Radius und Adresse aus der Firma, Notiz aus der Objekt-Akte.
            val byName = LinkedHashMap<String, JobSite>()
            company.company?.sites.orEmpty().forEach { byName[it.name.trim().lowercase()] = it }
            extra.orEmpty().forEach { s ->
                val key = s.name.trim().lowercase()
                val known = byName[key]
                byName[key] = if (known == null) s else known.copy(address = known.address ?: s.address, note = known.note ?: s.note)
            }
            val sites = byName.values.filter { it.name.isNotBlank() }.sortedBy { it.name.lowercase() }
            if (sites.isEmpty()) {
                item(key = "empty") { EmptyState(stringResource(R.string.sites_empty_title), text = stringResource(R.string.sites_empty_text)) }
            }
            items(sites.size, key = { "s-" + sites[it].name }) { i ->
                val s = sites[i]
                SoftCard(padding = PaddingValues(horizontal = 20.dp, vertical = 16.dp)) {
                    Text(s.name, style = MaterialTheme.typography.titleMedium, color = c.ink)
                    s.address?.takeIf { it.isNotBlank() }?.let {
                        Text(it, style = MaterialTheme.typography.bodyMedium, color = c.soft)
                    }
                    s.radiusM?.takeIf { it > 0 }?.let {
                        Text(stringResource(R.string.site_radius, Math.round(it).toInt()), style = MaterialTheme.typography.bodyMedium, color = c.soft)
                    }
                    s.note?.takeIf { it.isNotBlank() }?.let {
                        Text(it, style = MaterialTheme.typography.bodyMedium, color = c.soft)
                    }
                }
            }
        }
    }
}
