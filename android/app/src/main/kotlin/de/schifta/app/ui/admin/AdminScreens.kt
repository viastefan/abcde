package de.schifta.app.ui.admin

import androidx.compose.runtime.setValue
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.foundation.layout.height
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
import de.schifta.app.ui.aven.AvenBar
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
import androidx.compose.runtime.rememberCoroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.layout.heightIn
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.Role
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material3.Icon
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.sp
import androidx.compose.ui.zIndex
import de.schifta.app.ui.theme.TileGlow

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
    onPlan: () -> Unit,
    plus: @Composable () -> Unit,
) {
    val c = Schifta.colors
    val myEmail = profile.me?.email.orEmpty()
    var person by remember { mutableStateOf<Triple<String, String, String?>?>(null) }
    person?.let { (mail, who, photo) -> PersonSheet(vm, mail, who, photo, onChat = { onChat(mail) }) { person = null } }
    // Standort im Einsatz: steht unter jeder laufenden Person (am Objekt, nicht am Objekt, oder was für Live fehlt).
    var liveRows by remember { mutableStateOf(emptyList<de.schifta.app.core.LiveRow>()) }
    var allowed by remember { mutableStateOf(setOf<String>()) }
    val liveScope = rememberCoroutineScope()
    LaunchedEffect(Unit) {
        while (true) {
            liveRows = vm.adminLive()
            delay(30_000)
        }
    }
    var dayDone by rememberSaveable { mutableStateOf(false) }
    ResourceList(vm.overview, title = null, onRefresh = { vm.refreshHome(isLead = true) }) { overview ->
        item(key = "head") {
            Column(Modifier.padding(top = 12.dp, bottom = 12.dp)) { HomeHeader(vm, profile, onSettings, onInbox, plus = plus) }
        }
        // Reihenfolge wie auf dem iPhone: Heute, Aufgaben, Schnellzugriff, wer gerade arbeitet.
        item(key = "shift") { Column { ShiftSection(vm, onAddSite = { onArea(Area.OBJECTS) }, onSpecial = { onArea(Area.SPECIAL) }, onTasks = onTasks, onPlan = onPlan, onDayDone = { dayDone = it }); AvenBar(onAven, Modifier.padding(top = 10.dp)) } }
        if (!dayDone) item(key = "tasks") { Column(Modifier.padding(top = 22.dp)) { TasksPeek(vm, isLead = true, onTasks) } }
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
                liveRows.firstOrNull { it.email.equals(m.email, ignoreCase = true) }?.let { row ->
                    LiveWhereNote(row, allowed = m.email in allowed) {
                        allowed = allowed + m.email
                        liveScope.launch { if (!vm.allowLive(m.email)) allowed = allowed - m.email }
                    }
                }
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
                Text(m.name.ifBlank { m.email }, style = MaterialTheme.typography.titleSmall, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
                if (active != null) {
                    val paused = active.status == "paused"
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        if (paused) StatusDot(c.pause) else de.schifta.app.ui.theme.LiveDot(size = 10.dp)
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

/**
 * Das Team auf einen Blick, wie auf dem iPhone (Stefan, 26.12.2026, 12:33): Gesichter ohne weißen Rand, daneben ein freier Platz
 * mit Plus, der zum Einladen führt. Dahinter dieselben Fliesen wie auf der eigenen Karte in „Mehr".
 */
@Composable
private fun TeamHero(members: List<OverviewMember>, onInvite: () -> Unit) {
    val size = if (members.size > 4) 50.dp else 62.dp
    val label = stringResource(R.string.invite_people)
    Box(Modifier.fillMaxWidth().clip(RoundedCornerShape(28.dp))) {
        TileGlow(Modifier.matchParentSize())
        Column(Modifier.fillMaxWidth().padding(20.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy((-10).dp), verticalAlignment = Alignment.CenterVertically) {
                members.take(5).forEachIndexed { i, m -> Avatar(m.name.ifBlank { m.email }, Modifier.zIndex((10 - i).toFloat()), size = size, photo = m.avatarUrl) }
                Box(
                    Modifier.padding(start = if (members.isEmpty()) 0.dp else 18.dp).size(size).clip(CircleShape).background(Color.White.copy(alpha = 0.10f))
                        .clickable(role = Role.Button, onClick = onInvite).semantics { contentDescription = label }
                        .drawBehind {
                            val w = 1.5.dp.toPx()
                            drawCircle(
                                Color.White.copy(alpha = 0.55f), radius = this.size.minDimension / 2 - w,
                                style = Stroke(w, cap = StrokeCap.Round, pathEffect = PathEffect.dashPathEffect(floatArrayOf(4.dp.toPx(), 5.dp.toPx()))),
                            )
                        },
                    contentAlignment = Alignment.Center,
                ) { Icon(Icons.Filled.Add, contentDescription = null, tint = Color.White, modifier = Modifier.size(24.dp)) }
            }
            // Immer Namen statt „1 Person".
            val first = members.map { it.name.ifBlank { it.email }.trim() }
            val short = first.map { it.substringBefore(' ') }
            Text(
                when {
                    first.isEmpty() -> stringResource(R.string.team_empty_title)
                    first.size == 1 -> first[0]
                    first.size == 2 -> stringResource(R.string.team_two, short[0], short[1])
                    first.size == 3 -> stringResource(R.string.team_two, short[0] + ", " + short[1], short[2])
                    else -> stringResource(R.string.team_many, short[0] + ", " + short[1], first.size - 2)
                },
                style = MaterialTheme.typography.headlineLarge.copy(fontSize = 25.sp, lineHeight = 30.sp), color = Color.White, maxLines = 2, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(top = 16.dp),
            )
            val works = members.count { it.active != null }
            Text(
                when {
                    works > 0 -> stringResource(R.string.live_count, works)
                    members.size > 1 -> stringResource(R.string.team_people, members.size)
                    else -> stringResource(if (members.firstOrNull()?.memberRole == "worker") R.string.role_worker else R.string.role_lead)
                },
                style = MaterialTheme.typography.bodyMedium, color = Color.White.copy(alpha = 0.82f),
            )
            Row(
                Modifier.padding(top = 18.dp).clip(CircleShape).background(Color.White.copy(alpha = 0.2f)).clickable(role = Role.Button, onClick = onInvite).heightIn(min = 44.dp).padding(horizontal = 18.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Icon(painterResource(R.drawable.ic_invite), contentDescription = null, tint = Color.White, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(9.dp))
                Text(label, style = MaterialTheme.typography.titleSmall, color = Color.White, maxLines = 1)
            }
        }
    }
}

/** Team: wer arbeitet, steht oben. Antippen öffnet den Chat. */
@Composable
fun TeamScreen(vm: MainViewModel, myEmail: String, onChat: (String) -> Unit, onAnnouncements: () -> Unit, onInvite: () -> Unit, plus: @Composable () -> Unit) {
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
        action = plus,
        onRefresh = {
            vm.overview.refresh()
            vm.chats.refresh()
            vm.announcements.refresh()
        },
    ) { overview ->
        item(key = "hero") { TeamHero(overview.members, onInvite) }
        // Ansagen an alle, mit Lesebestätigung: steht über dem Team-Chat.
        ann?.takeIf { it.shown }?.let { a ->
            item(key = "ansagen") { AnnouncementsRow(a, locale, onAnnouncements) }
        }
        room?.let { r ->
            item(key = "room") {
                SoftCard(onClick = { onChat(r.person.email) }, padding = PaddingValues(horizontal = 16.dp, vertical = 14.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        de.schifta.app.ui.web.LineMark(R.drawable.i3d_chat, 28.dp)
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
fun SitesScreen(vm: MainViewModel, plus: @Composable () -> Unit, onSite: (String) -> Unit, onAll: () -> Unit, onNew: () -> Unit) {
    val team by vm.overview.data.collectAsStateWithLifecycle()
    var photoOf by rememberSaveable { mutableStateOf<String?>(null) }
    photoOf?.let { SitePhotoSheet(vm, it) { photoOf = null } }
    LaunchedEffect(Unit) { vm.looks.refresh() }
    ResourceList(vm.company, title = stringResource(R.string.sites_title), action = plus) { data ->
        val sites = data.company?.sites.orEmpty().filter { it.name.isNotBlank() }.sortedBy { it.name.lowercase() }
        if (sites.isEmpty()) {
            item(key = "empty") {
                EmptyState(stringResource(R.string.no_site_yet), icon = R.drawable.i3d_objekte)
                PrimaryButton(stringResource(R.string.add_site), onNew)
            }
        }
        items(sites.size, key = { "s-" + (sites[it].id ?: sites[it].name) }) { i ->
            val site = sites[i]
            val here = team?.members.orEmpty().filter { m -> m.active != null && (m.active.site?.name ?: m.active.label).orEmpty().trim().equals(site.name.trim(), ignoreCase = true) }
            SiteCard(site, here, onOpen = { site.id?.let(onSite) ?: onAll() }, onPhoto = { photoOf = site.name })
            Spacer(Modifier.height(6.dp))
        }
        if (sites.isNotEmpty()) item(key = "add") { QuietButton(stringResource(R.string.add_site), onNew, Modifier.fillMaxWidth().padding(top = 8.dp)) }
    }
}


/**
 * Standort im Einsatz (wie Web und iPhone, 23.12.2026): am Objekt, nicht am Objekt (10 % Rot) oder der Grund,
 * warum es keinen Live-Standort gibt, mit „Live-Standort freigeben". Live gibt es nur, wenn die Leitung freigibt
 * und die Person in ihrer App zustimmt.
 */
@Composable
private fun LiveWhereNote(row: de.schifta.app.core.LiveRow, allowed: Boolean, onAllow: () -> Unit) {
    val c = Schifta.colors
    val p = row.livePos
    fun far(m: Double): String = if (m >= 1000) String.format(java.util.Locale.getDefault(), "%.1f km", m / 1000) else "${m.toInt()} m"
    val away = p != null && p.within == false && row.status == "running"
    val startAway = p == null && row.site?.within == false
    val here = p?.within == true
    val why = if (p != null) null else if (allowed && row.liveWhy == "consent") "optin" else row.liveWhy
    if (!away && !startAway && !here && why == null) return
    Column(Modifier.padding(start = 6.dp, end = 6.dp, top = 6.dp, bottom = 4.dp)) {
        when {
            away -> RedNote(
                stringResource(R.string.lw_away),
                stringResource(R.string.lw_far, far(p?.distanceM ?: 0.0)) + (p?.awaySince?.let { ", " + stringResource(R.string.lw_since, Fmt.time(it)) } ?: ""),
            )
            startAway -> RedNote(stringResource(R.string.lw_start_away), stringResource(R.string.lw_far, far(row.site?.distanceM ?: 0.0)))
            here -> Text(stringResource(R.string.lw_here), style = MaterialTheme.typography.labelLarge, color = c.accent, modifier = Modifier.padding(horizontal = 10.dp))
        }
        if (why != null) {
            Text(
                stringResource(
                    when (why) {
                        "consent" -> R.string.lw_why_consent
                        "optin" -> R.string.lw_why_optin
                        "hidden" -> R.string.lw_why_hidden
                        else -> R.string.lw_why_stale
                    },
                ),
                style = MaterialTheme.typography.bodyMedium, color = c.soft, modifier = Modifier.padding(start = 10.dp, end = 10.dp, top = 4.dp),
            )
            if (why == "consent") {
                Row(
                    Modifier.padding(start = 10.dp, top = 8.dp).clip(CircleShape).background(c.fill).clickable(role = Role.Button, onClick = onAllow).heightIn(min = 40.dp).padding(horizontal = 16.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(stringResource(R.string.lw_allow), style = MaterialTheme.typography.labelLarge, color = c.ink)
                }
            }
        }
    }
}

@Composable
private fun RedNote(title: String, text: String) {
    val c = Schifta.colors
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(c.danger.copy(alpha = 0.10f)).padding(horizontal = 14.dp, vertical = 9.dp)) {
        Text(title, style = MaterialTheme.typography.labelLarge, color = c.danger)
        Text(text, style = MaterialTheme.typography.bodyMedium, color = c.danger)
    }
}
