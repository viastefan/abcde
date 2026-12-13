package de.schifta.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.DateRange
import androidx.compose.material.icons.filled.Email
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Notifications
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
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import de.schifta.app.R
import de.schifta.app.core.ProfileResponse
import de.schifta.app.ui.admin.OverviewScreen
import de.schifta.app.ui.admin.SitesPage
import de.schifta.app.ui.admin.TeamPage
import de.schifta.app.ui.auth.AuthFlow
import de.schifta.app.ui.chat.ChatListScreen
import de.schifta.app.ui.chat.ChatThreadPage
import de.schifta.app.ui.components.LoadingBox
import de.schifta.app.ui.components.Page
import de.schifta.app.ui.components.PrimaryButton
import de.schifta.app.ui.components.ScreenPadding
import de.schifta.app.ui.components.StatusDot
import de.schifta.app.ui.home.ShiftSection
import de.schifta.app.ui.home.TodayScreen
import de.schifta.app.ui.inbox.InboxScreen
import de.schifta.app.ui.plan.PlanScreen
import de.schifta.app.ui.settings.SettingsPage
import de.schifta.app.ui.tasks.TasksScreen
import de.schifta.app.ui.theme.Schifta
import de.schifta.app.ui.times.TimesheetPage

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
        Box(Modifier.fillMaxSize()) {
            when (val s = session) {
                SessionState.Loading -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { LoadingBox() }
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
                    .padding(bottom = 76.dp),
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
        }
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
    const val TIMES = "times"
    const val TEAM = "team"
    const val SITES = "sites"
    const val SHIFT = "shift"
    const val CHAT = "chat/{email}"
    fun chat(email: String) = "chat/" + android.net.Uri.encode(email)
}

@Composable
private fun SignedIn(vm: MainViewModel, profile: ProfileResponse, demo: Boolean) {
    val nav = rememberNavController()
    val me = profile.me ?: return
    val close: () -> Unit = { nav.popBackStack() }
    val go: (String) -> Unit = { route -> nav.navigate(route) { launchSingleTop = true } }

    NavHost(navController = nav, startDestination = Routes.MAIN, modifier = Modifier.fillMaxSize()) {
        composable(Routes.MAIN) {
            MainTabs(
                vm = vm,
                profile = profile,
                onSettings = { go(Routes.SETTINGS) },
                onChat = { email -> go(Routes.chat(email)) },
                onOwnShift = { go(Routes.SHIFT) },
                onTeam = { go(Routes.TEAM) },
                onSites = { go(Routes.SITES) },
            )
        }
        composable(Routes.SETTINGS) {
            SettingsPage(
                vm = vm,
                profile = profile,
                demo = demo,
                onClose = close,
                onTimes = { go(Routes.TIMES) },
                onTeam = { go(Routes.TEAM) },
                onSites = { go(Routes.SITES) },
            )
        }
        composable(Routes.TIMES) { TimesheetPage(vm, onClose = close) }
        composable(Routes.TEAM) { TeamPage(vm, myEmail = me.email, onClose = close, onChat = { email -> go(Routes.chat(email)) }) }
        composable(Routes.SITES) { SitesPage(vm, onClose = close) }
        composable(Routes.SHIFT) {
            Page(stringResource(R.string.my_shift), onClose = close) {
                ShiftSection(vm)
            }
        }
        composable(Routes.CHAT, arguments = listOf(navArgument("email") { type = NavType.StringType })) { entry ->
            val email = entry.arguments?.getString("email").orEmpty()
            ChatThreadPage(vm, email = email, myEmail = me.email, onClose = close)
        }
    }
}

private data class Tab(val icon: ImageVector, val label: Int)

@Composable
private fun MainTabs(
    vm: MainViewModel,
    profile: ProfileResponse,
    onSettings: () -> Unit,
    onChat: (String) -> Unit,
    onOwnShift: () -> Unit,
    onTeam: () -> Unit,
    onSites: () -> Unit,
) {
    val c = Schifta.colors
    val me = profile.me ?: return
    var tab by rememberSaveable { mutableIntStateOf(0) }
    val tabs = remember {
        listOf(
            Tab(Icons.Filled.Home, R.string.tab_today),
            Tab(Icons.Filled.CheckCircle, R.string.tab_tasks),
            Tab(Icons.Filled.DateRange, R.string.tab_plan),
            Tab(Icons.Filled.Email, R.string.tab_chat),
            Tab(Icons.Filled.Notifications, R.string.tab_inbox),
        )
    }
    val chats by vm.chats.data.collectAsStateWithLifecycle()
    val inbox by vm.inbox.data.collectAsStateWithLifecycle()
    val badges = listOf(false, false, false, (chats?.totalUnread ?: 0) > 0, (inbox?.unread ?: 0) > 0)

    Column(Modifier.fillMaxSize().background(c.paper)) {
        Box(Modifier.weight(1f).fillMaxWidth()) {
            when (tab) {
                0 -> if (me.isLead) {
                    OverviewScreen(vm, profile, onSettings = onSettings, onOwnShift = onOwnShift, onTeam = onTeam, onSites = onSites, onChat = onChat)
                } else {
                    TodayScreen(vm, profile, onSettings = onSettings)
                }
                1 -> TasksScreen(vm, isLead = me.isLead)
                2 -> PlanScreen(vm)
                3 -> ChatListScreen(vm, onChat = onChat)
                else -> InboxScreen(vm)
            }
        }
        // Untere Leiste: keine Linie, keine Fläche hinter dem Icon — gewählt ist, was dunkel und kräftig ist.
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .background(c.paper)
                .windowInsetsPadding(WindowInsets.navigationBars)
                .padding(horizontal = 4.dp, vertical = 4.dp),
        ) {
            tabs.forEachIndexed { index, item ->
                val selected = tab == index
                val label = stringResource(item.label)
                Column(
                    modifier = Modifier
                        .weight(1f)
                        .clip(RoundedCornerShape(20.dp))
                        .clickable(
                            interactionSource = remember { MutableInteractionSource() },
                            indication = null,
                            role = Role.Tab,
                            onClick = { tab = index },
                        )
                        .semantics { this.selected = selected }
                        .defaultMinSize(minHeight = 60.dp)
                        .padding(vertical = 6.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.Center,
                ) {
                    Box {
                        Icon(item.icon, contentDescription = null, tint = if (selected) c.ink else c.faint, modifier = Modifier.size(26.dp))
                        if (badges[index]) {
                            StatusDot(c.yellow, Modifier.align(Alignment.TopEnd), size = 9.dp)
                        }
                    }
                    Text(
                        label,
                        style = MaterialTheme.typography.labelMedium,
                        fontWeight = if (selected) FontWeight.Bold else FontWeight.SemiBold,
                        color = if (selected) c.ink else c.faint,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.padding(top = 2.dp),
                    )
                }
            }
        }
    }
}
