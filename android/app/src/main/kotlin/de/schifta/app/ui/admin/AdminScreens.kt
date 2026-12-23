package de.schifta.app.ui.admin

import androidx.compose.runtime.setValue
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import de.schifta.app.ui.theme.painterResource
import de.schifta.app.ui.components.PrimaryButton
import de.schifta.app.ui.components.QuietButton
import de.schifta.app.ui.home.QuickAccess
import de.schifta.app.ui.home.ShiftSection
import de.schifta.app.ui.home.TasksPeek
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import de.schifta.app.ui.components.PersonSheet
import androidx.compose.runtime.remember
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import de.schifta.app.R
import de.schifta.app.core.Fmt
import de.schifta.app.core.OverviewMember
import de.schifta.app.core.ProfileResponse
import de.schifta.app.ui.MainViewModel
import de.schifta.app.ui.chat.AnnouncementsRow
import de.schifta.app.ui.components.Avatar
import de.schifta.app.ui.components.EmptyState
import de.schifta.app.ui.components.ResourceList
import de.schifta.app.ui.components.SectionTitle
import de.schifta.app.ui.components.SoftCard
import de.schifta.app.ui.components.StatusDot
import de.schifta.app.ui.home.HomeHeader
import de.schifta.app.ui.home.appLocale
import de.schifta.app.ui.theme.Schifta
import de.schifta.app.ui.web.Area

/** Start der Leitung: wer arbeitet gerade (GET /api/admin/overview). */
@Composable
fun OverviewScreen(
    vm: MainViewModel,
    profile: ProfileResponse,
    onSettings: () -> Unit,
    onInbox: () -> Unit,
    onTasks: () -> Unit,
    onArea: (Area) -> Unit,
    onChat: (String) -> Unit,
    onAven: () -> Unit,
) {
    val c = Schifta.colors
    val myEmail = profile.me?.email.orEmpty()
    var person by remember { mutableStateOf<Triple<String, String, String?>?>(null) }
    person?.let { (mail, who, photo) -> PersonSheet(vm, mail, who, photo, onChat = { onChat(mail) }) { person = null } }
    ResourceList(vm.overview, title = null, onRefresh = { vm.refreshHome(isLead = true) }) { overview ->
        item(key = "head") {
            Column(Modifier.padding(top = 12.dp, bottom = 12.dp)) { HomeHeader(vm, profile, onSettings, onInbox, onAven) }
        }
        // Reihenfolge wie auf dem iPhone: Heute, Aufgaben, Schnellzugriff, wer gerade arbeitet.
        item(key = "shift") { Column { ShiftSection(vm, onAddSite = { onArea(Area.OBJECTS) }, onSpecial = { onArea(Area.SPECIAL) }) } }
        item(key = "tasks") { Column(Modifier.padding(top = 22.dp)) { TasksPeek(vm, isLead = true, onTasks) } }
        item(key = "quick") {
            Column(Modifier.padding(top = 22.dp)) {
                QuickAccess(listOf(Area.WALK, Area.ABSENCES, Area.MATERIALS, Area.INCIDENTS, Area.COMPLAINTS, Area.FORMS, Area.PLANNING, Area.APPROVALS, Area.CONTRACTS, Area.INVOICES, Area.DOCUMENTS, Area.EARNINGS, Area.INSPECTIONS, Area.KEYS), onArea)
            }
        }
        val working = overview.members.filter { it.active != null }.sortedWith(compareBy({ if (it.active?.status == "paused") 1 else 0 }, { it.name.lowercase() }))
        if (working.isNotEmpty()) {
            item(key = "working") { SectionTitle(stringResource(R.string.working_now), Modifier.padding(top = 24.dp, bottom = 4.dp)) }
            items(working.size, key = { "m-" + working[it].email }) { i ->
                val m = working[i]
                OverviewRow(m, onClick = if (m.email.equals(myEmail, ignoreCase = true)) null else ({ person = Triple(m.email, m.name, m.avatarUrl) }))
            }
        }
    }
}

@Composable
private fun OverviewRow(m: OverviewMember, news: Boolean = false, onClick: (() -> Unit)?) {
    val c = Schifta.colors
    val active = m.active
    SoftCard(onClick = onClick, padding = PaddingValues(horizontal = 16.dp, vertical = 14.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Avatar(m.name.ifBlank { m.email }, photo = m.avatarUrl)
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
            if (news) StatusDot(c.accent, size = 12.dp)
        }
    }
}

/** Team: wer arbeitet, steht oben. Antippen öffnet den Chat. */
@Composable
fun TeamScreen(vm: MainViewModel, myEmail: String, onChat: (String) -> Unit, onAnnouncements: () -> Unit) {
    val c = Schifta.colors
    val locale = appLocale()
    val chats by vm.chats.data.collectAsStateWithLifecycle()
    val ann by vm.announcements.data.collectAsStateWithLifecycle()
    val unread = chats?.conversations.orEmpty().associate { it.person.email.lowercase() to it.unread }
    val room = chats?.conversations.orEmpty().firstOrNull { it.person.email.startsWith("room:") }
    var person by remember { mutableStateOf<Triple<String, String, String?>?>(null) }
    person?.let { (mail, who, photo) -> PersonSheet(vm, mail, who, photo, onChat = { onChat(mail) }) { person = null } }
    ResourceList(
        vm.overview,
        title = stringResource(R.string.team_title),
        onRefresh = {
            vm.overview.refresh()
            vm.chats.refresh()
            vm.announcements.refresh()
        },
    ) { overview ->
        // Ansagen an alle, mit Lesebestätigung: steht über dem Team-Chat.
        ann?.takeIf { it.shown }?.let { a ->
            item(key = "ansagen") { AnnouncementsRow(a, locale, onAnnouncements) }
        }
        room?.let { r ->
            item(key = "room") {
                SoftCard(onClick = { onChat(r.person.email) }, padding = PaddingValues(horizontal = 16.dp, vertical = 14.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Image(painterResource(R.drawable.i3d_chat), contentDescription = null, modifier = Modifier.size(48.dp))
                        Spacer(Modifier.width(14.dp))
                        Column(Modifier.weight(1f)) {
                            Text(r.person.name, style = MaterialTheme.typography.titleMedium, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            Text(r.lastMessage?.body ?: stringResource(R.string.chat_no_messages), style = MaterialTheme.typography.bodyMedium, color = c.soft, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        }
                        if (r.unread > 0) StatusDot(c.accent, size = 12.dp)
                    }
                }
            }
        }
        val people = overview.members.sortedWith(compareBy({ if (it.active == null) 2 else if (it.active.status == "paused") 1 else 0 }, { it.name.lowercase() }))
        if (people.isEmpty()) {
            item(key = "empty") { EmptyState(stringResource(R.string.team_empty_title), text = stringResource(R.string.team_empty_text), icon = R.drawable.i3d_team) }
        }
        items(people.size, key = { "tm-" + people[it].email }) { i ->
            val m = people[i]
            OverviewRow(m, news = (unread[m.email.lowercase()] ?: 0) > 0, onClick = if (m.email.equals(myEmail, ignoreCase = true)) null else ({ person = Triple(m.email, m.name, m.avatarUrl) }))
        }
    }
}

/** Objekte: sofort da, auch ohne Netz. Ein Tipp öffnet das Objekt. */
@Composable
fun SitesScreen(vm: MainViewModel, onSite: (String) -> Unit, onAll: () -> Unit) {
    val team by vm.overview.data.collectAsStateWithLifecycle()
    var photoOf by rememberSaveable { mutableStateOf<String?>(null) }
    photoOf?.let { SitePhotoSheet(vm, it) { photoOf = null } }
    LaunchedEffect(Unit) { vm.looks.refresh() }
    ResourceList(vm.company, title = stringResource(R.string.sites_title)) { data ->
        val sites = data.company?.sites.orEmpty().filter { it.name.isNotBlank() }.sortedBy { it.name.lowercase() }
        if (sites.isEmpty()) {
            item(key = "empty") {
                EmptyState(stringResource(R.string.no_site_yet), icon = R.drawable.i3d_objekte)
                PrimaryButton(stringResource(R.string.add_site), onAll)
            }
        }
        items(sites.size, key = { "s-" + (sites[it].id ?: sites[it].name) }) { i ->
            val site = sites[i]
            val here = team?.members.orEmpty().filter { m -> m.active != null && (m.active.site?.name ?: m.active.label).orEmpty().trim().equals(site.name.trim(), ignoreCase = true) }
            SiteCard(site, here, onOpen = { site.id?.let(onSite) ?: onAll() }, onPhoto = { photoOf = site.name })
            Spacer(Modifier.height(6.dp))
        }
        if (sites.isNotEmpty()) item(key = "add") { QuietButton(stringResource(R.string.add_site), onAll, Modifier.fillMaxWidth().padding(top = 8.dp)) }
    }
}
