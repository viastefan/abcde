package de.schifta.app.ui.admin

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.repeatOnLifecycle
import de.schifta.app.R
import de.schifta.app.core.DayRow
import de.schifta.app.core.DayRows
import de.schifta.app.core.Fmt
import de.schifta.app.core.OverviewMember
import de.schifta.app.core.ProfileResponse
import de.schifta.app.core.ServerClock
import de.schifta.app.ui.home.AusfallSection
import de.schifta.app.ui.home.DayCard
import de.schifta.app.ui.home.DayWell
import de.schifta.app.ui.home.PlannedDayCard
import de.schifta.app.ui.MainViewModel
import de.schifta.app.ui.aven.AvenBar
import de.schifta.app.ui.chat.ChatListScreen
import de.schifta.app.ui.components.LocalNello
import de.schifta.app.ui.components.NelloWay
import de.schifta.app.ui.components.Avatar
import de.schifta.app.ui.components.CardShape
import de.schifta.app.ui.components.EmptyState
import de.schifta.app.ui.components.LocalProfileDoor
import de.schifta.app.ui.components.PrimaryButton
import de.schifta.app.ui.components.QuietButton
import de.schifta.app.ui.components.ResourceList
import de.schifta.app.ui.components.ScreenPadding
import de.schifta.app.ui.components.ScreenTitle
import de.schifta.app.ui.components.SectionTitle
import de.schifta.app.ui.home.HomeHeader
import de.schifta.app.ui.home.QuickAccess
import de.schifta.app.ui.home.ShiftSection
import de.schifta.app.ui.home.TasksPeek
import de.schifta.app.ui.theme.LiveGreen
import de.schifta.app.ui.theme.Schifta
import de.schifta.app.ui.theme.cardGround
import de.schifta.app.ui.web.Area
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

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
    onTeam: () -> Unit,
    plus: @Composable () -> Unit,
) {
    val c = Schifta.colors
    val myEmail = profile.me?.email.orEmpty()
    // Standort im Einsatz: steht unter jeder laufenden Person (am Objekt, nicht am Objekt, oder was für Live fehlt).
    var liveRows by remember { mutableStateOf(emptyList<de.schifta.app.core.LiveRow>()) }
    var allowed by remember { mutableStateOf(setOf<String>()) }
    val liveScope = rememberCoroutineScope()
    // Nur solange die App offen ist: im Hintergrund fragte sie sonst jede Minute weiter (Kosten, 30.12.2026).
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    LaunchedEffect(Unit) {
        lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) {
            while (true) {
                vm.adminLive()?.let { liveRows = it }
                delay(60_000)
            }
        }
    }
    ResourceList(vm.overview, title = null, onRefresh = { vm.refreshHome(isLead = true) }) { overview ->
        item(key = "head") {
            Column(Modifier.padding(top = 12.dp, bottom = 12.dp)) { HomeHeader(vm, profile, onSettings, onInbox, plus = plus) }
        }
        // Reihenfolge wie auf dem iPhone: Heute, Aufgaben, Schnellzugriff, wer gerade arbeitet.
        // Wer fehlt oder abgesagt hat, steht vor allem anderen (Stefan, 31.12.2026, 10:48).
        item(key = "ausfall") { AusfallSection(vm, onChat) }
        item(key = "shift") { Column { ShiftSection(vm, onAddSite = { onArea(Area.OBJECTS) }, onSpecial = { onArea(Area.SPECIAL) }, onPlan = onPlan); AvenBar(onAven, Modifier.padding(top = 10.dp)) } }
        item(key = "tasks") { Column(Modifier.padding(top = 22.dp)) { TasksPeek(vm, isLead = true, onTasks) } }
        item(key = "quick") {
            Column(Modifier.padding(top = 22.dp)) {
                QuickAccess(listOf(Area.WALK, Area.ABSENCES, Area.MATERIALS, Area.INCIDENTS, Area.COMPLAINTS, Area.FORMS, Area.PLANNING, Area.APPROVALS, Area.CONTRACTS, Area.INVOICES, Area.DOCUMENTS, Area.EARNINGS, Area.INSPECTIONS, Area.KEYS), onArea)
            }
        }
        item(key = "team") {
            TeamToday(
                vm, overview.members, liveRows, allowed, myEmail,
                onAllow = { mail ->
                    allowed = allowed + mail
                    liveScope.launch { if (vm.allowLive(mail)) vm.adminLive()?.let { liveRows = it } else allowed = allowed - mail }
                },
                onPerson = { m -> onChat(m.email) },
                onTeam = onTeam,
            )
        }
        item(key = "planned") { PlannedDayCard(overview.members, myEmail, onPlan) }
    }
}

/** Ein Mensch, eine Zeile: alle Schichten des Tages zusammen. */
private data class TodayPerson(val email: String, val name: String, val photo: String?, val live: Boolean, val paused: Boolean, val minutes: Int, val places: List<String>, val rows: List<DayRow>, val member: OverviewMember?)

/** Grüner Schein hinter dem Gesicht: diese Person arbeitet gerade. */
@Composable
private fun Modifier.liveHalo(on: Boolean): Modifier {
    val green = LiveGreen
    return if (!on) this else drawBehind {
        val r = size.minDimension * 0.74f
        drawCircle(Brush.radialGradient(listOf(green.copy(alpha = 0.62f), green.copy(alpha = 0.40f), green.copy(alpha = 0f)), radius = r), radius = r)
    }
}

/**
 * „Team heute" wie auf dem iPhone (Stefan, 26.12.2026, 23:38): jede Person einmal, erst wer arbeitet, mit Ort und Dauer. Ein Tipp zeigt die
 * einzelnen Schichten und den Weg zur Person. Darunter, wer noch nicht dabei war, und was der Tag kostet.
 */
@Composable
private fun TeamToday(
    vm: MainViewModel, members: List<OverviewMember>, live: List<de.schifta.app.core.LiveRow>, allowed: Set<String>, myEmail: String,
    onAllow: (String) -> Unit, onPerson: (OverviewMember) -> Unit, onTeam: () -> Unit,
) {
    val c = Schifta.colors
    val running = members.filter { it.active != null }
    val key = running.map { it.email + it.active?.status }.sorted().joinToString()
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    val data by produceState<DayRows?>(null, key) {
        lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) {
            while (true) {
                vm.dayRows()?.let { value = it }
                delay(60_000)
            }
        }
    }
    var now by remember { mutableLongStateOf(ServerClock.now()) }
    LaunchedEffect(Unit) { while (true) { delay(30_000); now = ServerClock.now() } }
    var open by rememberSaveable { mutableStateOf("") }

    // Auf „Heute" zählt nur Arbeit an einem Objekt: ein Probelauf ohne Objekt ist kein Arbeitstag.
    val rows = data?.rows.orEmpty().filter { r -> r.status != "done" || (r.minutes > 0 && !r.label.isNullOrBlank()) }
    val people = buildList<TodayPerson> {
        rows.groupBy { it.email.lowercase() }.forEach { (mail, list) ->
            val m = members.firstOrNull { it.email.equals(mail, ignoreCase = true) }
            val on = list.any { it.status != "done" }
            val from = if (on) list.filter { it.status != "done" } else list
            add(TodayPerson(mail, list.first().name.ifBlank { m?.name.orEmpty() }, m?.avatarUrl, on, m?.active?.status == "paused", list.sumOf { it.all }, from.mapNotNull { it.label?.trim()?.takeIf { l -> l.isNotEmpty() } }.distinct(), list, m))
        }
        // Gerade erst angefangen und noch nicht in der Tagesliste.
        running.filter { m -> none { it.email.equals(m.email, ignoreCase = true) } }.forEach { m ->
            val since = Fmt.millis(m.active?.startAt) ?: now
            add(TodayPerson(m.email.lowercase(), m.name.ifBlank { m.email }, m.avatarUrl, true, m.active?.status == "paused", ((now - since) / 60_000L).toInt().coerceAtLeast(0) - (m.active?.breakMinutes ?: 0).coerceAtLeast(0), listOfNotNull((m.active?.site?.name ?: m.active?.label)?.trim()?.takeIf { it.isNotEmpty() }), emptyList(), m))
        }
    }.sortedBy { if (it.live) 0 else 1 }
    if (people.isEmpty()) return
    val rest = members.filter { m -> people.none { it.email.equals(m.email, ignoreCase = true) } }

    Column(Modifier.padding(top = 22.dp)) {
        SectionTitle(stringResource(R.string.team_today), Modifier.clip(CircleShape).clickable(role = Role.Button, onClick = onTeam).padding(end = 10.dp, top = 6.dp, bottom = 6.dp))
        Spacer(Modifier.size(4.dp))
        val worked = people.sumOf { it.minutes.coerceAtLeast(0) }
        val busyNow = people.count { it.live }
        DayCard(
            line = if (busyNow == 0) stringResource(R.string.nobody_on_duty) else stringResource(R.string.on_duty, busyNow, maxOf(members.size, busyNow)),
            number = if (worked >= 60) String.format(java.util.Locale.ROOT, "%d:%02d", worked / 60, worked % 60) else "$worked",
            word = stringResource(if (worked >= 60) R.string.hours_worked else R.string.minutes_worked), icon = R.drawable.i3d_team,
        ) {
            DayWell { Spacer(Modifier.size(4.dp)); people.forEach { p ->
                val on = open == p.email
                val row = live.firstOrNull { it.email.equals(p.email, ignoreCase = true) }
                Row(
                    Modifier.fillMaxWidth().clip(RoundedCornerShape(20.dp)).clickable(role = Role.Button) { open = if (on) "" else p.email }.padding(start = 10.dp, end = 16.dp, top = 8.dp, bottom = 8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Box(Modifier.liveHalo(p.live && !p.paused)) { Avatar(p.name, size = 40.dp, photo = p.photo, email = p.email) }
                    Spacer(Modifier.width(12.dp))
                    Column(Modifier.weight(1f)) {
                        Text(if (p.email.equals(myEmail, ignoreCase = true)) stringResource(R.string.you_word) else p.name, style = MaterialTheme.typography.titleSmall, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        val place = if (p.places.size > 1) stringResource(R.string.places_count, p.places.size) else p.places.firstOrNull()
                        if (place != null) Text(place, style = MaterialTheme.typography.bodySmall, color = c.soft, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    }
                    Spacer(Modifier.width(8.dp))
                    Text(if (p.paused) stringResource(R.string.pause) else de.schifta.app.ui.home.briefSpan(p.minutes.coerceAtLeast(0)), style = MaterialTheme.typography.titleSmall, color = c.ink, maxLines = 1, softWrap = false)
                }
                // Nicht am Objekt: das steht immer da. Alles andere erst nach dem Antippen.
                if (row != null && (on || (row.livePos?.within == false && row.status == "running") || (row.livePos == null && row.site?.within == false))) LiveWhereNote(row, allowed = p.email in allowed) { onAllow(p.email) }
                AnimatedVisibility(on) {
                    Column(Modifier.fillMaxWidth().padding(start = 62.dp, end = 16.dp, bottom = 8.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        p.rows.forEach { r ->
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Column(Modifier.weight(1f)) {
                                    Text(r.label?.takeIf { it.isNotBlank() } ?: stringResource(R.string.without_site), style = MaterialTheme.typography.titleSmall, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    Text(Fmt.time(r.startAt) + " – " + (r.endAt?.let { Fmt.time(it) } ?: stringResource(R.string.now_word)), style = MaterialTheme.typography.bodySmall, color = c.soft, maxLines = 1)
                                }
                                Text(r.wage?.let { euro(it) } ?: Fmt.duration(r.all * 60_000L), style = MaterialTheme.typography.titleSmall, color = c.ink, maxLines = 1, softWrap = false)
                            }
                        }
                        p.member?.takeIf { !it.email.equals(myEmail, ignoreCase = true) }?.let { m ->
                            // Das Bild öffnet das Profil, die Taste gleich das Gespräch.
                            Box(
                                Modifier.clip(CircleShape).background(c.fill).clickable(role = Role.Button) { onPerson(m) }.heightIn(min = 40.dp).padding(horizontal = 16.dp),
                                contentAlignment = Alignment.Center,
                            ) { Text(stringResource(R.string.pk_message), style = MaterialTheme.typography.titleSmall, color = c.ink, maxLines = 1) }
                        }
                    }
                }
            }
            Spacer(Modifier.size(4.dp)) }
            // Wer noch fehlt: links die Namen auf derselben Kante wie die Gesichter darüber, rechts ihre Bilder.
            if (rest.isNotEmpty()) DayWell {
                Row(Modifier.fillMaxWidth().padding(start = 16.dp, end = 14.dp, top = 11.dp, bottom = 11.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        val names = rest.map { it.name.ifBlank { it.email }.trim().substringBefore(' ') }
                        Text(if (names.size > 3) names.take(2).joinToString(", ") + " " + stringResource(R.string.rooms_more, names.size - 2) else names.joinToString(", "), style = MaterialTheme.typography.titleSmall, color = c.ink, maxLines = 2, overflow = TextOverflow.Ellipsis)
                        Text(stringResource(R.string.not_yet_working), style = MaterialTheme.typography.bodySmall, color = c.soft, maxLines = 1)
                    }
                    Spacer(Modifier.width(12.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy((-9).dp)) { rest.take(3).forEach { m -> Avatar(m.name.ifBlank { m.email }, size = 34.dp, photo = m.avatarUrl, email = m.email) } }
                }
            }
            data?.total?.takeIf { it > 0 }?.let { total ->
                Row(Modifier.fillMaxWidth().padding(start = 6.dp, end = 16.dp, top = 6.dp, bottom = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(stringResource(R.string.wage_today), style = MaterialTheme.typography.bodyMedium, color = c.soft, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                    Text(euro(total), style = MaterialTheme.typography.titleMedium.copy(fontFeatureSettings = "tnum"), color = c.ink, maxLines = 1, softWrap = false)
                }
            }
        }
    }
}

private fun euro(v: Double): String = java.text.NumberFormat.getCurrencyInstance(java.util.Locale.getDefault()).apply { currency = java.util.Currency.getInstance("EUR") }.format(v)

/**
 * Team wie auf dem iPhone: oben „Team" und „Chat" in einer Auswahl. „Team" zeigt jeden Menschen einmal, erst wer arbeitet; Gruppen und
 * Ansagen stehen im Chat.
 */
@Composable
fun TeamScreen(vm: MainViewModel, myEmail: String, onChat: (String) -> Unit, onAnnouncements: () -> Unit, onInvite: () -> Unit, plus: @Composable () -> Unit) {
    val c = Schifta.colors
    val chats by vm.chats.data.collectAsStateWithLifecycle()
    val news = chats?.totalUnread ?: 0
    var chat by rememberSaveable { mutableStateOf(false) }
    val door = LocalProfileDoor.current
    Column(Modifier.fillMaxSize().windowInsetsPadding(WindowInsets.statusBars)) {
        Row(Modifier.fillMaxWidth().padding(start = ScreenPadding, end = ScreenPadding, top = 16.dp, bottom = 8.dp), verticalAlignment = Alignment.CenterVertically) {
            ScreenTitle(stringResource(R.string.team_title), Modifier.weight(1f))
            plus()
        }
        Row(Modifier.padding(horizontal = ScreenPadding).fillMaxWidth().clip(CircleShape).background(c.ink.copy(alpha = 0.08f)).padding(3.dp)) {
            listOf(false to stringResource(R.string.team_title), true to stringResource(R.string.tab_chat) + if (news > 0) " ($news)" else "").forEach { (id, text) ->
                Box(
                    Modifier.weight(1f).clip(CircleShape).background(if (chat == id) (if (c.isDark) Color(0xFF2C3036) else Color.White) else Color.Transparent)
                        .clickable(role = Role.Tab) { chat = id }.heightIn(min = 38.dp),
                    contentAlignment = Alignment.Center,
                ) { Text(text, style = MaterialTheme.typography.titleSmall, color = c.ink, maxLines = 1) }
            }
        }
        if (chat) ChatListScreen(vm, isLead = true, onChat = onChat, onAnnouncements = onAnnouncements, head = false)
        else ResourceList(vm.overview, title = null, statusBarInset = false, onRefresh = { vm.overview.refresh(); vm.chats.refresh() }) { overview ->
            val busy = overview.members.filter { it.active != null }.sortedWith(compareBy({ if (it.active?.status == "paused") 1 else 0 }, { it.name.lowercase() }))
            val rest = overview.members.filter { it.active == null }.sortedBy { it.name.lowercase() }
            // Ein Tipp öffnet das Profil, auf mich selbst die eigene Karte.
            val open: (OverviewMember) -> (() -> Unit)? = { m -> door?.let { go -> { go(m.email, m.name.ifBlank { m.email }, m.avatarUrl) } } }
            if (busy.isNotEmpty()) item(key = "busy") {
                Column(Modifier.padding(top = 14.dp)) {
                    SectionTitle(stringResource(R.string.team_working))
                    PeopleCard { busy.forEach { m -> PersonRow(m, m.email.equals(myEmail, ignoreCase = true), open(m)) } }
                }
            }
            item(key = "rest") {
                Column(Modifier.padding(top = 14.dp)) {
                    SectionTitle(if (busy.isEmpty()) pluralStringResource(R.plurals.team_count, overview.members.size, overview.members.size) else stringResource(R.string.team_off))
                    PeopleCard {
                        rest.forEach { m -> PersonRow(m, m.email.equals(myEmail, ignoreCase = true), open(m)) }
                        Row(
                            Modifier.fillMaxWidth().clip(RoundedCornerShape(20.dp)).clickable(role = Role.Button, onClick = onInvite).padding(horizontal = 12.dp, vertical = 9.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Box(Modifier.size(48.dp).clip(CircleShape).background(c.fill), contentAlignment = Alignment.Center) { Icon(Icons.Filled.Add, contentDescription = null, tint = c.ink, modifier = Modifier.size(22.dp)) }
                            Spacer(Modifier.width(14.dp))
                            Text(stringResource(R.string.invite_people), style = MaterialTheme.typography.titleMedium, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun PeopleCard(content: @Composable ColumnScope.() -> Unit) = Column(Modifier.padding(top = 10.dp).fillMaxWidth().cardGround(CardShape).padding(6.dp), content = content)

/** Ein Mensch in einer ruhigen Zeile: Gesicht, Name, darunter wo oder „Leitung", rechts seit wann. */
@Composable
private fun PersonRow(m: OverviewMember, me: Boolean, onClick: (() -> Unit)?) {
    val c = Schifta.colors
    val name = m.name.ifBlank { m.email }
    val active = m.active
    val paused = active?.status == "paused"
    Row(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(20.dp)).then(if (onClick != null) Modifier.clickable(role = Role.Button, onClick = onClick) else Modifier).padding(horizontal = 12.dp, vertical = 9.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(Modifier.liveHalo(active != null && !paused)) { Avatar(name, size = 48.dp, photo = m.avatarUrl, email = m.email) }
        Spacer(Modifier.width(14.dp))
        Column(Modifier.weight(1f)) {
            Text(if (me) stringResource(R.string.you_word) else name, style = MaterialTheme.typography.titleMedium, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
            val place = (active?.site?.name ?: active?.label)?.takeIf { it.isNotBlank() }
            val sub = if (active != null) place else if (m.memberRole == "admin" || m.memberRole == "owner" || m.memberRole == "lead") stringResource(R.string.role_lead) else null
            if (sub != null) Text(sub, style = MaterialTheme.typography.bodyMedium, color = c.soft, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        if (active != null) {
            Spacer(Modifier.width(8.dp))
            Text(if (paused) stringResource(R.string.pause) else stringResource(R.string.since_clock, Fmt.time(active.startAt)), style = MaterialTheme.typography.bodyMedium, color = c.soft, maxLines = 1, softWrap = false)
        }
    }
}

/** Objekte: sofort da, auch ohne Netz. Ein Tipp öffnet das Objekt. */
@Composable
fun SitesScreen(vm: MainViewModel, myEmail: String, plus: @Composable () -> Unit, onSite: (String) -> Unit, onAll: () -> Unit, onNew: () -> Unit) {
    val team by vm.overview.data.collectAsStateWithLifecycle()
    val tasks by vm.tasks.data.collectAsStateWithLifecycle()
    val today = Fmt.dayKey(Fmt.today())
    var photoOf by rememberSaveable { mutableStateOf<String?>(null) }
    photoOf?.let { SitePhotoSheet(vm, it) { photoOf = null } }
    LaunchedEffect(Unit) { vm.looks.refresh() }
    ResourceList(vm.company, title = stringResource(R.string.sites_title), action = plus) { data ->
        val sites = data.company?.sites.orEmpty().filter { it.name.isNotBlank() }.sortedBy { it.name.lowercase() }
        if (sites.isEmpty()) {
            item(key = "empty") {
                val nello = LocalNello.current
                val say = stringResource(R.string.say_site)
                EmptyState(
                    stringResource(R.string.no_site_yet),
                    ways = listOfNotNull(NelloWay(stringResource(R.string.add_site), onNew), nello?.let { open -> NelloWay(stringResource(R.string.way_nello)) { open(say) } }),
                )
            }
        }
        items(sites.size, key = { "s-" + (sites[it].id ?: sites[it].name) }) { i ->
            val site = sites[i]
            val here = team?.members.orEmpty().filter { m -> m.active != null && (m.active.site?.name ?: m.active.label).orEmpty().trim().equals(site.name.trim(), ignoreCase = true) }
            val open = tasks.orEmpty().filter { it.siteName?.trim().equals(site.name.trim(), ignoreCase = true) && it.date <= today }
            SiteCard(site, here, open, myEmail = myEmail, onOpen = { site.id?.let(onSite) ?: onAll() }, onPhoto = { photoOf = site.name })
        }
        if (sites.isNotEmpty()) item(key = "add") { QuietButton(stringResource(R.string.add_site), onNew, Modifier.fillMaxWidth().padding(top = 8.dp)) }
    }
}


/**
 * Standort im Einsatz (wie Web und iPhone): am Objekt, nicht am Objekt (10 % Rot) oder der Grund, warum es keinen Live-Standort gibt.
 * Niemand schaltet ihn für andere an (Stefan, 30.12.2026, 14:21): die Person bittet selbst darum, die Leitung bestätigt nur ("asked").
 */
@Composable
private fun LiveWhereNote(row: de.schifta.app.core.LiveRow, allowed: Boolean, onAllow: () -> Unit) {
    val c = Schifta.colors
    val p = row.livePos
    fun far(m: Double): String = if (m >= 1000) String.format(java.util.Locale.getDefault(), "%.1f km", m / 1000) else "${m.toInt()} m"
    val away = p != null && p.within == false && row.status == "running"
    val startAway = p == null && row.site?.within == false
    val here = p?.within == true
    val why = if (p != null) null else if (allowed && row.liveWhy == "asked") "optin" else row.liveWhy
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
                        "consent" -> R.string.lw_no_ask
                        "asked" -> R.string.lw_asked
                        "optin" -> R.string.lw_why_optin
                        "hidden" -> R.string.lw_why_hidden
                        else -> R.string.lw_why_stale
                    },
                ),
                style = MaterialTheme.typography.bodyMedium, color = c.soft, modifier = Modifier.padding(start = 10.dp, end = 10.dp, top = 4.dp),
            )
            if (why == "asked") {
                Row(
                    Modifier.padding(start = 10.dp, top = 8.dp).clip(CircleShape).background(c.fill).clickable(role = Role.Button, onClick = onAllow).heightIn(min = 40.dp).padding(horizontal = 16.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(stringResource(R.string.lw_confirm), style = MaterialTheme.typography.labelLarge, color = c.ink)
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
