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
import de.schifta.app.ui.components.Page
import de.schifta.app.ui.components.RowGroup
import de.schifta.app.ui.components.PrimaryButton
import de.schifta.app.ui.components.ScreenPadding
import de.schifta.app.ui.home.HomeHeader
import de.schifta.app.ui.home.TodayScreen
import de.schifta.app.ui.inbox.InboxScreen
import de.schifta.app.ui.plan.PlanScreen
import de.schifta.app.ui.settings.SettingsPage
import de.schifta.app.ui.tasks.TasksScreen
import de.schifta.app.ui.theme.Schifta
import de.schifta.app.ui.times.TimesheetPage
import de.schifta.app.ui.web.Area
import de.schifta.app.ui.web.AreaRow
import de.schifta.app.ui.web.WebAreaPage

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
                    de.schifta.app.ui.components.LogoMark(112.dp)
                    androidx.compose.material3.Text(
                        "STUNDELLO", color = if (c.isDark) androidx.compose.ui.graphics.Color(0xFF27325A) else androidx.compose.ui.graphics.Color(0xFFC9CED9),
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
    const val ANNOUNCEMENTS = "ansagen"
}

@Composable
private fun SignedIn(vm: MainViewModel, profile: ProfileResponse, demo: Boolean) {
    val nav = rememberNavController()
    val me = profile.me ?: return
    val close: () -> Unit = { nav.popBackStack() }
    val go: (String) -> Unit = { route -> nav.navigate(route) { launchSingleTop = true } }

    val looks by vm.looks.data.collectAsStateWithLifecycle()
    CompositionLocalProvider(LocalSites provides remember(looks) { SiteLooks(looks.orEmpty()) }) {
        Pages(vm, profile, demo, nav, me, close, go)
    }
}

@Composable
private fun Pages(vm: MainViewModel, profile: ProfileResponse, demo: Boolean, nav: NavHostController, me: Me, close: () -> Unit, go: (String) -> Unit) {
    NavHost(navController = nav, startDestination = Routes.MAIN, modifier = Modifier.fillMaxSize()) {
        composable(Routes.MAIN) {
            MainTabs(vm, profile, demo, go)
        }
        composable(Routes.INBOX) {
            Page(stringResource(R.string.tab_inbox), onClose = close, scroll = false) {
                InboxScreen(vm, isLead = me.isLead, page = true, onArea = { area -> go(Routes.area(area)) })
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
        composable(Routes.AVEN) { AvenScreen(vm, isLead = me.isLead, onClose = close) }
        composable(Routes.CONNECT) { ConnectScreen(vm, onClose = close) }
        composable(Routes.TIMES) { TimesheetPage(vm, onClose = close) }
        composable(Routes.CHAT, arguments = listOf(navArgument("email") { type = NavType.StringType })) { entry ->
            val email = entry.arguments?.getString("email").orEmpty()
            ChatThreadPage(vm, email = email, myEmail = me.email, onClose = close)
        }
        composable(Routes.ANNOUNCEMENTS) { AnnouncementsPage(vm, onClose = close) }
    }
}

/** Auftraggeber: nur ihre Kontrollen und freigegebenen Dokumente, keine Schicht, kein Team. */
@Composable
private fun ClientHome(vm: MainViewModel, profile: ProfileResponse, onInbox: () -> Unit, onSettings: () -> Unit, onArea: (Area) -> Unit) {
    Column(
        Modifier
            .fillMaxSize()
            .windowInsetsPadding(WindowInsets.safeDrawing)
            .verticalScroll(rememberScrollState())
            .padding(horizontal = ScreenPadding, vertical = 16.dp),
        verticalArrangement = Arrangement.spacedBy(20.dp),
    ) {
        HomeHeader(vm, profile, onSettings, onInbox)
        RowGroup {
            AreaRow(Area.INSPECTIONS) { onArea(Area.INSPECTIONS) }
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
        ClientHome(vm, profile, onInbox = onInbox, onSettings = { go(Routes.SETTINGS) }, onArea = onArea)
        return
    }
    val tabs = if (me.isLead) listOf(Tab.TODAY, Tab.TEAM, Tab.SITES, Tab.PLAN, Tab.MORE) else listOf(Tab.TODAY, Tab.TASKS, Tab.PLAN, Tab.CHAT, Tab.MORE)
    var name by rememberSaveable { mutableStateOf(Tab.TODAY.name) }
    val tab = tabs.firstOrNull { it.name == name } ?: Tab.TODAY
    val show: (Tab) -> Unit = { name = it.name }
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
                        OverviewScreen(vm, profile, onSettings = { show(Tab.MORE) }, onInbox = onInbox, onTasks = { go(Routes.TASKS) }, onArea = onArea, onChat = onChat, onAven = { go(Routes.AVEN) })
                    } else {
                        TodayScreen(vm, profile, onSettings = { show(Tab.MORE) }, onInbox = onInbox, onTasks = { show(Tab.TASKS) }, onArea = onArea, onAven = { go(Routes.AVEN) })
                    }
                    Tab.TASKS -> TasksScreen(vm, isLead = me.isLead)
                    Tab.TEAM -> TeamScreen(vm, myEmail = me.email, onChat = onChat, onAnnouncements = { go(Routes.ANNOUNCEMENTS) })
                    Tab.SITES -> SitesScreen(vm, onSite = { id -> go(Routes.site(id)) }, onAll = { onArea(Area.OBJECTS) })
                    Tab.PLAN -> PlanScreen(vm)
                    Tab.CHAT -> ChatListScreen(vm, isLead = me.isLead, onChat = onChat, onAnnouncements = { go(Routes.ANNOUNCEMENTS) })
                    Tab.MORE -> SettingsPage(vm, profile, demo, onClose = null, onTimes = { go(Routes.TIMES) }, onInbox = onInbox, onArea = onArea, onAven = { go(Routes.AVEN) }, onConnect = { go(Routes.CONNECT) })
                }
            }
        }
        FlatBar(tabs, tab, news, show)
    }
}

/**
 * Untere Leiste wie auf dem iPhone (26.12.2026): nur Zeichen, frei auf dem Grund, der gewählte Reiter mit leiser Kapsel.
 * Mit dem Finger über die Leiste wischen wechselt den Reiter. Den Namen liest TalkBack vor.
 */
@Composable
private fun ColumnScope.FlatBar(tabs: List<Tab>, tab: Tab, news: (Tab) -> Int, show: (Tab) -> Unit) {
    val c = Schifta.colors
    val haptic = LocalHapticFeedback.current
    val now by rememberUpdatedState(tab)
    Row(
        modifier = Modifier
            .align(Alignment.CenterHorizontally)
            .windowInsetsPadding(WindowInsets.navigationBars)
            .padding(top = 2.dp, bottom = 4.dp)
            .widthIn(max = 420.dp)
            .fillMaxWidth()
            .padding(horizontal = 14.dp)
            .pointerInput(tabs) {
                detectHorizontalDragGestures { change, _ ->
                    val i = (change.position.x / (size.width / tabs.size.toFloat())).toInt().coerceIn(0, tabs.lastIndex)
                    if (tabs[i] != now) {
                        haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                        show(tabs[i])
                    }
                    change.consume()
                }
            },
    ) {
        tabs.forEach { item ->
            val selected = tab == item
            val label = stringResource(item.label)
            val count = news(item)
            val plate by animateColorAsState(if (selected) c.ink.copy(alpha = 0.08f) else c.ink.copy(alpha = 0f), label = "reiter")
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
                        this.selected = selected
                        contentDescription = label
                        if (count > 0) stateDescription = "$count"
                    }
                    .defaultMinSize(minHeight = 50.dp),
                contentAlignment = Alignment.Center,
            ) {
                Box(Modifier.size(width = 58.dp, height = 44.dp).clip(CircleShape).background(plate))
                Icon(painterResource(item.icon), contentDescription = null, tint = if (selected) c.ink else c.soft, modifier = Modifier.size(24.dp))
                if (count > 0) CountBadge(count, Modifier.offset(x = 13.dp, y = (-11).dp).clearAndSetSemantics { })
            }
        }
    }
}
