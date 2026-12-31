package de.schifta.app.ui

import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.ui.unit.sp
import de.schifta.app.ui.home.SiteLooks
import de.schifta.app.ui.home.LocalSites
import de.schifta.app.core.Me
import androidx.navigation.NavHostController
import androidx.activity.compose.BackHandler
import androidx.compose.animation.animateColorAsState
import androidx.compose.foundation.layout.widthIn
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import de.schifta.app.ui.theme.painterResource
import de.schifta.app.ui.admin.SitesScreen
import de.schifta.app.ui.admin.TeamScreen
import de.schifta.app.ui.components.LocalPhotos
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Snackbar
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import de.schifta.app.ui.components.CountBadge
import de.schifta.app.core.Fmt
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import de.schifta.app.R
import de.schifta.app.core.ProfileResponse
import de.schifta.app.ui.admin.OverviewScreen
import de.schifta.app.ui.auth.AuthFlow
import de.schifta.app.ui.aven.AvenScreen
import de.schifta.app.ui.aven.ConnectScreen
import de.schifta.app.ui.chat.AnnouncementsPage
import de.schifta.app.ui.chat.ChatListScreen
import de.schifta.app.ui.chat.ChatThreadPage
import de.schifta.app.ui.components.LocalNello
import de.schifta.app.ui.components.LocalProfileDoor
import de.schifta.app.ui.components.Page
import de.schifta.app.ui.components.PersonSheet
import de.schifta.app.ui.components.RowGroup
import de.schifta.app.ui.components.PrimaryButton
import de.schifta.app.ui.components.ScreenPadding
import de.schifta.app.ui.home.FarStartSheet
import de.schifta.app.ui.home.HomeHeader
import de.schifta.app.ui.home.SignFirstSheet
import de.schifta.app.ui.home.TodayScreen
import de.schifta.app.ui.inbox.InboxScreen
import de.schifta.app.ui.inbox.NoteGoal
import de.schifta.app.ui.plan.PlanScreen
import de.schifta.app.ui.settings.MyCardSheet
import de.schifta.app.ui.settings.SettingsPage
import de.schifta.app.ui.tasks.TasksScreen
import de.schifta.app.ui.theme.Schifta
import de.schifta.app.ui.times.TimesheetPage
import de.schifta.app.ui.web.Area
import de.schifta.app.ui.web.AreaRow
import de.schifta.app.ui.web.WebAreaPage
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.spring
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import de.schifta.app.ui.admin.InviteSheet
import de.schifta.app.ui.components.PlusMenu
import de.schifta.app.ui.components.PlusTile
import kotlinx.coroutines.launch
import kotlin.math.roundToInt

@Composable
fun SchiftaRoot(vm: MainViewModel) {
    val c = Schifta.colors
    val session by vm.session.collectAsStateWithLifecycle()
    val snackbar = remember { SnackbarHostState() }
    val context = LocalContext.current

    LaunchedEffect(vm) {
        vm.messages.collect { message ->
            val text = when (message) {
                is UiText.Plain -> message.text
                is UiText.Res -> context.getString(message.id)
            }
            snackbar.showSnackbar(text)
        }
    }

    Surface(color = c.paper, contentColor = c.ink, modifier = Modifier.fillMaxSize()) {
        CompositionLocalProvider(LocalPhotos provides vm.images) { Box(Modifier.fillMaxSize()) {
            when (val s = session) {
                SessionState.Loading -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    // Start: das S steht ruhig, unten klein der Name, fast im Grund (wie auf dem iPhone).
                    de.schifta.app.ui.components.SunkMark(112.dp)
                    androidx.compose.material3.Text(
                        "STUNDELLO", color = if (c.isDark) androidx.compose.ui.graphics.Color(0xFF3A3B3C) else androidx.compose.ui.graphics.Color(0xFFD2D2D2),
                        fontSize = 10.sp, letterSpacing = 3.2.sp, fontWeight = androidx.compose.ui.text.font.FontWeight.Bold,
                        modifier = Modifier.align(Alignment.BottomCenter).navigationBarsPadding().padding(bottom = 40.dp),
                    )
                }
                SessionState.SignedOut -> AuthFlow(vm)
                SessionState.Unreachable -> UnreachableScreen(onRetry = vm::retryStart, onSignOut = vm::signOut)
                is SessionState.SignedIn -> SignedIn(vm, s.profile, s.demo)
            }
            SnackbarHost(
                hostState = snackbar,
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .windowInsetsPadding(WindowInsets.safeDrawing)
                    .imePadding()
                    .padding(bottom = 64.dp),
            ) { data ->
                Snackbar(
                    modifier = Modifier.padding(horizontal = 16.dp),
                    shape = RoundedCornerShape(22.dp),
                    containerColor = c.ink,
                    contentColor = c.paper,
                ) {
                    Text(data.visuals.message, style = MaterialTheme.typography.bodyMedium)
                }
            }
        } }
    }
}

@Composable
private fun UnreachableScreen(onRetry: () -> Unit, onSignOut: () -> Unit) {
    val c = Schifta.colors
    Column(
        modifier = Modifier.fillMaxSize().windowInsetsPadding(WindowInsets.safeDrawing).padding(ScreenPadding),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text(stringResource(R.string.unreachable_title), style = MaterialTheme.typography.headlineMedium, color = c.ink, textAlign = TextAlign.Center)
        Text(
            stringResource(R.string.unreachable_text),
            style = MaterialTheme.typography.bodyLarge,
            color = c.soft,
            textAlign = TextAlign.Center,
            modifier = Modifier.padding(top = 12.dp, bottom = 28.dp),
        )
        PrimaryButton(stringResource(R.string.retry), onRetry)
        de.schifta.app.ui.components.TextKey(stringResource(R.string.sign_out), onSignOut, Modifier.padding(top = 8.dp))
    }
}

private object Routes {
    const val MAIN = "main"
    const val SETTINGS = "settings"
    const val INBOX = "inbox"
    const val SITE = "site/{id}"
    fun site(id: String) = "site/" + android.net.Uri.encode(id)
    const val TIMES = "times"
    const val AVEN = "aven"
    const val CONNECT = "connect"
    const val TASKS = "tasks"
    const val AREA = "area/{key}"
    fun area(area: Area) = "area/" + area.key
    const val CHAT = "chat/{email}"
    fun chat(email: String) = "chat/" + android.net.Uri.encode(email)
    const val NEW = "neu/{kind}"
    fun new(kind: New) = "neu/" + kind.name
    const val ANNOUNCEMENTS = "ansagen"
    const val SIGN = "raum/{code}"
    fun sign(code: String) = "raum/$code"
}

/** Was das Plus direkt anlegt: die Web-Seite öffnet dabei gleich ihr Formular (`neu=` in AppShell.tsx). */
private enum class New(val title: Int, val query: String) {
    SITE(R.string.plus_site, "ansicht=objekte&neu=project"),
    TASK(R.string.plus_task, "section=tasks&neu=task"),
    SHIFT(R.string.plus_shift, "tab=schedule&neu=shift"),
    MATERIAL(R.string.area_materials, "section=materials"),
    IMPORT(R.string.plus_import, "ansicht=objekte&neu=import"),
}

@Composable
private fun SignedIn(vm: MainViewModel, profile: ProfileResponse, demo: Boolean) {
    val nav = rememberNavController()
    val me = profile.me ?: return
    val close: () -> Unit = { nav.popBackStack() }
    val go: (String) -> Unit = { route -> nav.navigate(route) { launchSingleTop = true } }

    val looks by vm.looks.data.collectAsStateWithLifecycle()
    // Jedes Bild einer Person führt in ihr Profil, das eigene auf die eigene Karte (Stefan, 30.12.2026, 03:16). Auftraggeber sehen kein Team.
    var person by remember { mutableStateOf<Triple<String, String, String?>?>(null) }
    var mine by rememberSaveable { mutableStateOf(false) }
    val door: (String, String, String?) -> Unit = remember(me.email) {
        { mail, name, photo ->
            if (mail.equals(me.email, ignoreCase = true)) { mine = true } else { person = Triple(mail, name, photo) }
        }
    }
    val say: (String) -> Unit = remember(nav) { { text -> vm.suggest(text); nav.navigate(Routes.AVEN) { launchSingleTop = true } } }
    CompositionLocalProvider(LocalSites provides remember(looks) { SiteLooks(looks.orEmpty()) }, LocalProfileDoor provides (if (me.isClient) null else door), LocalNello provides (if (me.isClient) null else say)) {
        Pages(vm, profile, demo, nav, me, close, go)
    }
    person?.let { (mail, name, photo) -> PersonSheet(vm, mail, name, photo, onChat = { go(Routes.chat(mail)) }) { person = null } }
    if (mine) MyCardSheet(vm, profile) { mine = false }
    val sign by vm.sign.collectAsStateWithLifecycle()
    androidx.compose.runtime.LaunchedEffect(sign) {
        sign?.let {
            go(Routes.sign(it))
            vm.signShown()
        }
    }
    // Kommt der Start von außen, liegt vielleicht noch eine Seite über „Heute".
    val start by vm.startWanted.collectAsStateWithLifecycle()
    androidx.compose.runtime.LaunchedEffect(start) { if (start != null && nav.currentDestination != null) nav.popBackStack(Routes.MAIN, inclusive = false) }
    ShakeForHelp(vm::openProblem)
    // Nicht am Objekt: das Blatt fragt, was los ist (lib/startgate).
    val farStart by vm.farStart.collectAsStateWithLifecycle()
    farStart?.let { info -> FarStartSheet(vm, info, onPickSite = {
        nav.popBackStack(Routes.MAIN, inclusive = false)
        vm.askSite(true)
    }) }
    val signFirst by vm.signFirst.collectAsStateWithLifecycle()
    if (signFirst) SignFirstSheet(onOpen = { go(Routes.area(Area.EARNINGS)) }, onDismiss = vm::signFirstShown)
    val problem by vm.problem.collectAsStateWithLifecycle()
    problem?.let { p ->
        ProblemSheet(vm, p, onNello = { q ->
            go(Routes.AVEN)
            vm.openAven()
            vm.askAven(q)
        })
    }
}

@Composable
private fun Pages(vm: MainViewModel, profile: ProfileResponse, demo: Boolean, nav: NavHostController, me: Me, close: () -> Unit, go: (String) -> Unit) {
    // Zu einem Reiter der Leiste unten: alles darüber schließt sich.
    val tab: (String) -> Unit = { name ->
        vm.wantTab(name)
        nav.popBackStack(Routes.MAIN, inclusive = false)
    }
    val goal: (NoteGoal) -> Unit = { to ->
        when (to) {
            is NoteGoal.Tab -> tab(to.name)
            is NoteGoal.Chat -> go(Routes.chat(to.email))
            is NoteGoal.Web -> go(Routes.area(to.area))
            // Mitarbeitende haben den Chat unten in der Leiste, die Leitung findet ihn im Team.
            NoteGoal.Chats -> tab(if (me.isLead) "TEAM" else "CHAT")
            NoteGoal.Tasks -> go(Routes.TASKS)
            NoteGoal.Times -> go(Routes.TIMES)
            NoteGoal.Connect -> go(Routes.CONNECT)
        }
    }
    NavHost(navController = nav, startDestination = Routes.MAIN, modifier = Modifier.fillMaxSize()) {
        composable(Routes.MAIN) {
            MainTabs(vm, profile, demo, go)
        }
        composable(Routes.INBOX) {
            Page(stringResource(R.string.tab_inbox), onClose = close, scroll = false) {
                InboxScreen(vm, isLead = me.isLead, isClient = me.isClient, page = true, onGo = goal)
            }
        }
        composable(Routes.SITE, arguments = listOf(navArgument("id") { type = NavType.StringType })) { entry ->
            val id = entry.arguments?.getString("id").orEmpty()
            val company by vm.company.data.collectAsStateWithLifecycle()
            val name = company?.company?.sites.orEmpty().firstOrNull { it.id == id }?.name
            WebAreaPage(vm, name ?: stringResource(R.string.sites_title), "objekt=" + android.net.Uri.encode(id), onClose = close)
        }
        composable(Routes.AREA, arguments = listOf(navArgument("key") { type = NavType.StringType })) { entry ->
            val area = Area.byKey(entry.arguments?.getString("key"))
            // Auftraggeber sehen im Web nur ihre eigene Ansicht, dort gilt immer das Ziel für Mitarbeitende.
            val query = area?.query(me.isLead) ?: area?.lead
            if (area != null && query != null) WebAreaPage(vm, stringResource(area.title), query, onClose = close)
        }
        composable(Routes.SETTINGS) {
            SettingsPage(vm, profile, demo, onClose = close, onTimes = { go(Routes.TIMES) }, onInbox = { go(Routes.INBOX) }, onArea = { area -> go(Routes.area(area)) })
        }
        composable(Routes.TASKS) {
            Page(stringResource(R.string.tab_tasks), onClose = close, scroll = false) { TasksScreen(vm, isLead = me.isLead, page = true) }
        }
        composable(Routes.AVEN) { AvenScreen(vm, isLead = me.isLead, isClient = me.isClient, onTasks = { go(Routes.TASKS) }, onPlan = { tab("PLAN") }, onClose = close) }
        composable(Routes.CONNECT) { ConnectScreen(vm, isLead = me.isLead, onPlan = { tab("PLAN") }, onTasks = { go(Routes.TASKS) }, onClose = close) }
        composable(Routes.TIMES) { TimesheetPage(vm, isLead = me.isLead, onClose = close) }
        composable(Routes.CHAT, arguments = listOf(navArgument("email") { type = NavType.StringType })) { entry ->
            val email = entry.arguments?.getString("email").orEmpty()
            ChatThreadPage(vm, email = email, myEmail = me.email, onClose = close)
        }
        composable(Routes.NEW, arguments = listOf(navArgument("kind") { type = NavType.StringType })) { entry ->
            New.entries.firstOrNull { it.name == entry.arguments?.getString("kind") }?.let { WebAreaPage(vm, stringResource(it.title), it.query, onClose = close) }
        }
        composable(Routes.SIGN, arguments = listOf(navArgument("code") { type = NavType.StringType })) { entry ->
            WebAreaPage(vm, stringResource(R.string.room_sign), "schild=" + entry.arguments?.getString("code").orEmpty(), onClose = close)
        }
        composable(Routes.ANNOUNCEMENTS) { AnnouncementsPage(vm, onClose = close) }
    }
}

/** Auftraggeber: nur ihre Kontrollen und freigegebenen Dokumente, keine Schicht, kein Team. */
@Composable
private fun ClientHome(vm: MainViewModel, profile: ProfileResponse, onInbox: () -> Unit, onSettings: () -> Unit, onAven: () -> Unit, onArea: (Area) -> Unit) {
    Column(
        Modifier
            .fillMaxSize()
            .windowInsetsPadding(WindowInsets.safeDrawing)
            .verticalScroll(rememberScrollState())
            .padding(horizontal = ScreenPadding, vertical = 16.dp),
        verticalArrangement = Arrangement.spacedBy(20.dp),
    ) {
        // Auch Auftraggeber fragen Nello (Stefan, 30.12.2026, 04:26); er kennt dort nur ihre eigenen Objekte.
        HomeHeader(vm, profile, onSettings, onInbox, onAven = onAven)
        RowGroup {
            AreaRow(Area.INSPECTIONS) { onArea(Area.INSPECTIONS) }
            AreaRow(Area.RATINGS) { onArea(Area.RATINGS) }
            AreaRow(Area.DOCUMENTS) { onArea(Area.DOCUMENTS) }
        }
    }
}

private enum class Tab(val icon: Int, val label: Int) {
    TODAY(R.drawable.tab_sun, R.string.tab_today),
    TASKS(R.drawable.tab_check, R.string.tab_tasks),
    TEAM(R.drawable.tab_team, R.string.team_title),
    SITES(R.drawable.tab_house, R.string.sites_title),
    PLAN(R.drawable.tab_calendar, R.string.tab_plan),
    CHAT(R.drawable.tab_chat, R.string.tab_chat),
    MORE(R.drawable.tab_more, R.string.settings_title),
}

/** Dieselben Reiter wie auf dem iPhone (MainTabView.swift): Leitung und Team sehen je ihre fünf. */
@Composable
private fun MainTabs(vm: MainViewModel, profile: ProfileResponse, demo: Boolean, go: (String) -> Unit) {
    val c = Schifta.colors
    val me = profile.me ?: return
    val onArea: (Area) -> Unit = { area -> go(Routes.area(area)) }
    val onInbox = { go(Routes.INBOX) }
    val onChat: (String) -> Unit = { email -> go(Routes.chat(email)) }
    if (me.isClient) {
        ClientHome(vm, profile, onInbox = onInbox, onSettings = { go(Routes.SETTINGS) }, onAven = { go(Routes.AVEN) }, onArea = onArea)
        return
    }
    val tabs = if (me.isLead) listOf(Tab.TODAY, Tab.TEAM, Tab.SITES, Tab.PLAN, Tab.MORE) else listOf(Tab.TODAY, Tab.TASKS, Tab.PLAN, Tab.CHAT, Tab.MORE)
    var name by rememberSaveable { mutableStateOf(Tab.TODAY.name) }
    val tab = tabs.firstOrNull { it.name == name } ?: Tab.TODAY
    val show: (Tab) -> Unit = { name = it.name }
    // „Schicht starten" vom Sperrbildschirm oder Widget und „Anderes Objekt wählen": die Frage steht auf „Heute".
    val wanted by vm.startWanted.collectAsStateWithLifecycle()
    val asking by vm.siteAsk.collectAsStateWithLifecycle()
    androidx.compose.runtime.LaunchedEffect(wanted, asking) { if (wanted != null || asking) show(Tab.TODAY) }
    // Aus einer Nachricht oder aus Nello: gleich der richtige Reiter.
    val wantedTab by vm.tabWanted.collectAsStateWithLifecycle()
    LaunchedEffect(wantedTab) {
        wantedTab?.let { w ->
            tabs.firstOrNull { it.name == w }?.let(show)
            vm.tabShown()
        }
    }
    BackHandler(enabled = tab != Tab.TODAY) { show(Tab.TODAY) }
    val chats by vm.chats.data.collectAsStateWithLifecycle()
    val inbox by vm.inbox.data.collectAsStateWithLifecycle()
    val tasks by vm.tasks.data.collectAsStateWithLifecycle()
    val todayKey = Fmt.dayKey(Fmt.today())
    // Zahl am Zeichen: offene Aufgaben, ungelesene Nachrichten, Neues im Eingang.
    val news = { t: Tab ->
        when (t) {
            Tab.TASKS -> tasks.orEmpty().count { it.date <= todayKey && it.completedAt == null && !it.isComplete }
            Tab.CHAT, Tab.TEAM -> chats?.totalUnread ?: 0
            Tab.MORE -> inbox?.unread ?: 0
            else -> 0
        }
    }
    // Das Plus oben rechts zeigt je Seite nur, was dort hingehört, dieselbe Auswahl wie auf dem iPhone.
    var inviting by rememberSaveable { mutableStateOf(false) }
    if (inviting) InviteSheet(vm) { inviting = false }
    val company by vm.company.data.collectAsStateWithLifecycle()
    val plus: @Composable (Tab) -> Unit = { place ->
        val open: (New) -> Unit = { go(Routes.new(it)) }
        val site = PlusTile(R.drawable.i3d_objekte, stringResource(R.string.plus_site)) { open(New.SITE) }
        val task = PlusTile(R.drawable.i3d_aufgaben, stringResource(R.string.plus_task)) { open(New.TASK) }
        val shift = PlusTile(R.drawable.i3d_kalender, stringResource(R.string.plus_shift)) { open(New.SHIFT) }
        val invite = PlusTile(R.drawable.ic_invite, stringResource(R.string.plus_invite)) { inviting = true }
        val away = PlusTile(R.drawable.i3d_sanduhr, stringResource(R.string.area_absences)) { onArea(Area.ABSENCES) }
        val material = PlusTile(R.drawable.i3d_putzmittel, stringResource(R.string.area_materials)) { onArea(Area.MATERIALS) }
        val news = PlusTile(R.drawable.i3d_chat, stringResource(R.string.ann_title)) { go(Routes.ANNOUNCEMENTS) }
        val aven = { go(Routes.AVEN) }
        val empty = company?.company?.sites.isNullOrEmpty()
        if (place == Tab.SITES) {
            PlusMenu(
                stringResource(R.string.plus_nello_site), aven,
                if (empty) listOf(site) else listOf(site, task, PlusTile(R.drawable.i3d_kontrolle, stringResource(R.string.area_inspections)) { onArea(Area.INSPECTIONS) }),
                stringResource(R.string.plus_from),
                listOf(
                    PlusTile(R.drawable.ic_import, stringResource(R.string.plus_import)) { open(New.IMPORT) },
                    PlusTile(R.drawable.ic_link, stringResource(R.string.plus_ai)) { go(Routes.CONNECT) },
                ),
            )
        } else {
            val tiles = when {
                !me.isLead -> if (place == Tab.PLAN) listOf(away) else listOf(away, material)
                place == Tab.TEAM -> listOf(invite, away, news)
                place == Tab.PLAN -> listOf(shift, away)
                empty -> listOf(site, invite)
                else -> listOf(task, shift, site, invite)
            }
            PlusMenu(stringResource(R.string.plus_nello), aven, tiles)
        }
    }
    // Jeder Reiter merkt sich, wie weit man gescrollt hat.
    val keep = rememberSaveableStateHolder()

    // Quer liegen Kamera-Ausschnitt und Navigationsleiste an der Seite.
    Column(
        Modifier
            .fillMaxSize()
            .background(c.paper)
            .windowInsetsPadding(WindowInsets.safeDrawing.only(WindowInsetsSides.Horizontal)),
    ) {
        Box(
            Modifier.weight(1f).fillMaxWidth().drawWithContent {
                drawContent()
                // Der Inhalt läuft über der Leiste weich aus.
                val h = 26.dp.toPx()
                drawRect(Brush.verticalGradient(listOf(c.paper.copy(alpha = 0f), c.paper), startY = size.height - h, endY = size.height), topLeft = Offset(0f, size.height - h), size = Size(size.width, h))
            },
        ) {
            keep.SaveableStateProvider(tab.name) {
                when (tab) {
                    Tab.TODAY -> if (me.isLead) {
                        OverviewScreen(vm, profile, onSettings = { show(Tab.MORE) }, onInbox = onInbox, onTasks = { go(Routes.TASKS) }, onArea = onArea, onChat = onChat, onAven = { go(Routes.AVEN) }, onPlan = { show(Tab.PLAN) }, onTeam = { show(Tab.TEAM) }, plus = { plus(Tab.TODAY) })
                    } else {
                        TodayScreen(vm, profile, onSettings = { show(Tab.MORE) }, onInbox = onInbox, onTasks = { show(Tab.TASKS) }, onArea = onArea, onAven = { go(Routes.AVEN) }, onPlan = { show(Tab.PLAN) }, plus = { plus(Tab.TODAY) })
                    }
                    Tab.TASKS -> TasksScreen(vm, isLead = me.isLead)
                    Tab.TEAM -> TeamScreen(vm, myEmail = me.email, onChat = onChat, onAnnouncements = { go(Routes.ANNOUNCEMENTS) }, onInvite = { inviting = true }, plus = { plus(Tab.TEAM) })
                    Tab.SITES -> SitesScreen(vm, myEmail = me.email, plus = { plus(Tab.SITES) }, onSite = { id -> go(Routes.site(id)) }, onAll = { onArea(Area.OBJECTS) }, onNew = { go(Routes.new(New.SITE)) })
                    Tab.PLAN -> PlanScreen(vm, isLead = me.isLead, onPlanning = { onArea(Area.PLANNING) }, plus = { plus(Tab.PLAN) })
                    Tab.CHAT -> ChatListScreen(vm, isLead = me.isLead, onChat = onChat, onAnnouncements = { go(Routes.ANNOUNCEMENTS) })
                    Tab.MORE -> SettingsPage(vm, profile, demo, onClose = null, onTimes = { go(Routes.TIMES) }, onInbox = onInbox, onArea = onArea, onAven = { go(Routes.AVEN) }, onConnect = { go(Routes.CONNECT) })
                }
            }
        }
        FlatBar(tabs, tab, news, show)
    }
}

/**
 * Untere Leiste wie auf dem iPhone (26.12.2026, 12:07): nur Zeichen, frei auf dem Grund. Eine einzige helle Glas-Kapsel liegt
 * hinter dem gewählten Reiter. Sie folgt dem Finger beim Wischen und rastet beim Loslassen ein, erst dann wechselt die Seite.
 */
@Composable
private fun ColumnScope.FlatBar(tabs: List<Tab>, tab: Tab, news: (Tab) -> Int, show: (Tab) -> Unit) {
    val c = Schifta.colors
    val haptic = LocalHapticFeedback.current
    val scope = rememberCoroutineScope()
    val here = tabs.indexOf(tab).coerceAtLeast(0)
    val spot = remember { Animatable(here.toFloat()) }
    var held by remember { mutableStateOf<Int?>(null) }
    val feel = spring<Float>(dampingRatio = 0.82f, stiffness = 420f)
    val open by rememberUpdatedState(show)
    LaunchedEffect(here) { if (held == null) spot.animateTo(here.toFloat(), feel) }
    val lit = held ?: here
    Row(
        modifier = Modifier
            .align(Alignment.CenterHorizontally)
            .windowInsetsPadding(WindowInsets.navigationBars)
            .padding(top = 2.dp, bottom = 4.dp)
            .widthIn(max = 420.dp)
            .fillMaxWidth()
            .padding(horizontal = 14.dp)
            .drawBehind {
                val slot = size.width / tabs.size
                val w = 60.dp.toPx().coerceAtMost(slot)
                val h = 44.dp.toPx()
                val at = Offset(slot * (spot.value + 0.5f) - w / 2, (size.height - h) / 2)
                val r = CornerRadius(h / 2)
                drawRoundRect(if (c.isDark) Color.White.copy(alpha = 0.09f) else Color.White, at, Size(w, h), r)
                drawRoundRect(if (c.isDark) Color.White.copy(alpha = 0.12f) else c.edge, at, Size(w, h), r, style = Stroke(1.dp.toPx()))
            }
            .pointerInput(tabs) {
                val last = tabs.lastIndex
                fun at(x: Float) = (x / (size.width / tabs.size.toFloat()) - 0.5f).coerceIn(0f, last.toFloat())
                val drop = {
                    held?.let { i ->
                        held = null
                        open(tabs[i])
                        scope.launch { spot.animateTo(i.toFloat(), feel) }
                    }
                    Unit
                }
                detectHorizontalDragGestures(
                    onDragStart = { held = at(it.x).roundToInt() },
                    onDragEnd = drop,
                    onDragCancel = drop,
                ) { change, _ ->
                    val x = at(change.position.x)
                    scope.launch { spot.animateTo(x, spring(dampingRatio = 1f, stiffness = 2_200f)) }
                    val i = x.roundToInt()
                    if (i != held) {
                        haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                        held = i
                    }
                    change.consume()
                }
            },
    ) {
        tabs.forEachIndexed { i, item ->
            val label = stringResource(item.label)
            val count = news(item)
            val tint by animateColorAsState(if (i == lit) c.ink else c.soft, label = "reiter")
            Box(
                modifier = Modifier
                    .weight(1f)
                    .clickable(
                        interactionSource = remember { MutableInteractionSource() },
                        indication = null,
                        role = Role.Tab,
                        onClick = { show(item) },
                    )
                    .semantics {
                        this.selected = tab == item
                        contentDescription = label
                        if (count > 0) stateDescription = "$count"
                    }
                    .defaultMinSize(minHeight = 50.dp),
                contentAlignment = Alignment.Center,
            ) {
                Icon(painterResource(item.icon), contentDescription = null, tint = tint, modifier = Modifier.size(24.dp))
                if (count > 0) CountBadge(count, Modifier.offset(x = 13.dp, y = (-11).dp).clearAndSetSemantics { })
            }
        }
    }
}
