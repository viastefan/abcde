package de.schifta.app.ui.chat

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.Add
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.repeatOnLifecycle
import de.schifta.app.R
import de.schifta.app.core.ChatMessage
import de.schifta.app.core.Conversation
import de.schifta.app.core.Fmt
import de.schifta.app.ui.MainViewModel
import de.schifta.app.ui.components.Avatar
import de.schifta.app.ui.components.EmptyState
import de.schifta.app.ui.components.LoadingBox
import de.schifta.app.ui.components.NavRow
import de.schifta.app.ui.components.Page
import de.schifta.app.ui.components.ResourceList
import de.schifta.app.ui.components.RoundKey
import de.schifta.app.ui.components.RowGroup
import de.schifta.app.ui.components.SchiftaField
import de.schifta.app.ui.components.SchiftaSheet
import de.schifta.app.ui.components.ScreenPadding
import de.schifta.app.ui.components.SectionTitle
import de.schifta.app.ui.components.SoftCard
import de.schifta.app.ui.components.VSpace
import de.schifta.app.ui.home.appLocale
import de.schifta.app.ui.theme.Schifta
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.util.Locale

private fun whenText(iso: String?, locale: Locale): String {
    val date = Fmt.localDate(iso) ?: return ""
    return if (date == Fmt.today()) Fmt.time(iso) else Fmt.dayShort(date, locale)
}

/** Chat: alle Personen der Firma mit letzter Nachricht (GET /api/chat). */
@Composable
fun ChatListScreen(vm: MainViewModel, isLead: Boolean, onChat: (String) -> Unit) {
    val locale = appLocale()
    val safety by vm.safety.data.collectAsStateWithLifecycle()
    val reports = if (isLead) safety?.reports.orEmpty().filter { it.status == "offen" } else emptyList()
    val reload = {
        vm.chats.refresh()
        if (isLead) vm.safety.refresh()
    }
    ResourceList(vm.chats, title = stringResource(R.string.tab_chat), onRefresh = reload) { overview ->
        if (reports.isNotEmpty()) {
            item(key = "reports") { SectionTitle(stringResource(R.string.reports_title), Modifier.padding(bottom = 2.dp)) }
            items(reports.size, key = { "r-" + reports[it].id }) { i -> ReportCard(reports[i]) { remove -> vm.decideReport(reports[i].id, remove) } }
        }
        if (overview.company == null || overview.conversations.isEmpty()) {
            item(key = "empty") {
                EmptyState(
                    stringResource(R.string.chat_empty_title),
                    text = stringResource(if (overview.company == null) R.string.chat_no_company else R.string.chat_empty_text),
                    icon = R.drawable.i3d_chat,
                )
            }
        }
        items(overview.conversations.size, key = { "c-" + overview.conversations[it].person.email }) { i ->
            ConversationRow(overview.conversations[i], locale) { onChat(overview.conversations[i].person.email) }
        }
    }
}

@Composable
private fun ConversationRow(convo: Conversation, locale: Locale, onClick: () -> Unit) {
    val c = Schifta.colors
    val unread = convo.unread > 0
    SoftCard(onClick = onClick, padding = PaddingValues(horizontal = 16.dp, vertical = 14.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Avatar(convo.person.name.ifBlank { convo.person.email }, photo = convo.person.avatarUrl)
            Spacer(Modifier.width(14.dp))
            Column(Modifier.weight(1f)) {
                Text(
                    convo.person.name.ifBlank { convo.person.email },
                    style = MaterialTheme.typography.titleMedium,
                    color = c.ink,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                Text(
                    convo.lastMessage?.body ?: stringResource(R.string.chat_no_messages),
                    style = MaterialTheme.typography.bodyMedium,
                    fontWeight = if (unread) FontWeight.Bold else FontWeight.Medium,
                    color = if (unread) c.ink else c.soft,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
            Spacer(Modifier.width(10.dp))
            Column(horizontalAlignment = Alignment.End) {
                val time = whenText(convo.lastMessage?.createdAt, locale)
                if (time.isNotEmpty()) Text(time, style = MaterialTheme.typography.bodySmall, color = c.soft)
                if (unread) {
                    Box(
                        Modifier.padding(top = 4.dp).clip(CircleShape).background(c.accent).padding(horizontal = 9.dp, vertical = 2.dp),
                        contentAlignment = Alignment.Center,
                    ) {
                        Text(convo.unread.toString(), style = MaterialTheme.typography.labelMedium, color = c.paper)
                    }
                }
            }
        }
    }
}

/**
 * Verlauf mit einer Person. Senden: POST /api/chat { toEmail, body }.
 * Langes Drücken auf eine Nachricht: melden, Person blockieren oder Text kopieren.
 */
@OptIn(ExperimentalFoundationApi::class)
@Composable
fun ChatThreadPage(vm: MainViewModel, email: String, myEmail: String, onClose: () -> Unit) {
    val c = Schifta.colors
    val context = LocalContext.current
    val locale = appLocale()
    val scope = rememberCoroutineScope()
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    val thread by vm.thread.collectAsStateWithLifecycle()
    val chats by vm.chats.data.collectAsStateWithLifecycle()
    var failed by remember { mutableStateOf(false) }
    var draft by rememberSaveable { mutableStateOf("") }
    var sending by remember { mutableStateOf(false) }
    var selected by remember { mutableStateOf<ChatMessage?>(null) }
    var reporting by remember { mutableStateOf<ChatMessage?>(null) }
    var attach by rememberSaveable { mutableStateOf(false) }
    val room = email.startsWith("room:")
    val listState = rememberLazyListState()

    remember(email) { vm.openThread(email); email }

    // Solange die Seite sichtbar ist: alle paar Sekunden nach neuen Nachrichten sehen.
    LaunchedEffect(email) {
        lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) {
            var first = true
            while (true) {
                val ok = vm.loadThread(email, silent = !first)
                if (first) failed = !ok
                if (ok) failed = false
                first = false
                delay(8000)
            }
        }
    }

    val current = thread?.takeIf { it.partner == null || it.partner.email.equals(email, ignoreCase = true) }
    val partnerName = current?.partner?.name?.takeIf { it.isNotBlank() }
        ?: chats?.conversations?.firstOrNull { it.person.email.equals(email, ignoreCase = true) }?.person?.name?.takeIf { it.isNotBlank() }
        ?: email
    val messages = current?.messages.orEmpty()

    LaunchedEffect(messages.size) {
        if (messages.isNotEmpty()) listState.animateScrollToItem(0)
    }

    val send: () -> Unit = {
        val text = draft.trim()
        if (text.isNotEmpty() && !sending) {
            // Das Feld ist sofort frei; klappt es nicht, steht der Text wieder da.
            draft = ""
            scope.launch {
                if (!vm.sendMessage(email, text) && draft.isEmpty()) draft = text
            }
        }
    }

    Page(partnerName, onClose = onClose, modifier = Modifier.imePadding(), scroll = false) {
        Box(Modifier.weight(1f).fillMaxWidth()) {
            when {
                current == null && failed -> EmptyState(stringResource(R.string.error_generic))
                current == null -> LoadingBox()
                messages.isEmpty() -> EmptyState(stringResource(R.string.chat_start_title), text = if (room) null else stringResource(R.string.chat_start_text), icon = R.drawable.i3d_chat)
                else -> LazyColumn(
                    state = listState,
                    reverseLayout = true,
                    modifier = Modifier.fillMaxSize(),
                    contentPadding = PaddingValues(horizontal = ScreenPadding, vertical = 12.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    val newestFirst = messages.asReversed()
                    items(newestFirst.size, key = { newestFirst[it].id.ifEmpty { "m$it" } }) { i ->
                        val m = newestFirst[i]
                        val mine = m.fromEmail.equals(myEmail, ignoreCase = true)
                        Column(Modifier.fillMaxWidth(), horizontalAlignment = if (mine) Alignment.End else Alignment.Start) {
                            val removed = m.removedAt != null
                            if (room && !mine && !m.fromName.isNullOrBlank()) {
                                Text(m.fromName, style = MaterialTheme.typography.labelMedium, color = c.soft, modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp))
                            }
                            if (!removed && (m.files.isNotEmpty() || m.place != null)) {
                                MessageFiles(vm, m.files, m.place) { selected = m }
                                VSpace(4.dp)
                            }
                            if (removed || m.body.isNotBlank()) Box(
                                modifier = Modifier
                                    .widthIn(max = 320.dp)
                                    .clip(RoundedCornerShape(22.dp))
                                    .background(if (mine) c.accentSoft else c.card)
                                    .combinedClickable(
                                        onClick = { },
                                        onLongClick = { if (!removed) selected = m },
                                        onLongClickLabel = stringResource(R.string.message_options),
                                    )
                                    .padding(horizontal = 16.dp, vertical = 11.dp),
                            ) {
                                Text(
                                    if (removed) stringResource(R.string.message_removed) else m.body,
                                    style = MaterialTheme.typography.bodyLarge,
                                    color = if (removed) c.soft else c.ink,
                                )
                            }
                            Text(
                                whenText(m.createdAt, locale).let { if (Fmt.localDate(m.createdAt) == Fmt.today()) it else it + ", " + Fmt.time(m.createdAt) },
                                style = MaterialTheme.typography.bodySmall,
                                color = c.soft,
                                modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp),
                            )
                        }
                    }
                }
            }
        }
        // Regeln und Sperre stehen anstelle des Eingabefelds.
        val below = Modifier.padding(start = ScreenPadding, end = ScreenPadding, top = 8.dp, bottom = 12.dp)
        if (current?.blocked == true) {
            ChatBlockedBar(vm, partnerName, email, below)
        } else if (chats?.rules == false) {
            ChatRulesCard(vm, below)
        } else {
            Row(
                verticalAlignment = Alignment.Bottom,
                modifier = Modifier.fillMaxWidth().padding(start = ScreenPadding, end = ScreenPadding, top = 8.dp, bottom = 12.dp),
            ) {
                val attachLabel = stringResource(R.string.attach)
                RoundKey(Icons.Filled.Add, attachLabel, { if (!sending) attach = true }, Modifier.padding(bottom = 4.dp))
                Spacer(Modifier.width(10.dp))
                SchiftaField(
                    value = draft,
                    onValueChange = { draft = it.take(2000) },
                    label = stringResource(R.string.chat_placeholder),
                    modifier = Modifier.weight(1f),
                    singleLine = false,
                    keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences),
                )
                // Senden erscheint erst, wenn etwas dasteht.
                if (sending) {
                    Spacer(Modifier.width(10.dp))
                    CircularProgressIndicator(color = c.faint, strokeWidth = 2.5.dp, modifier = Modifier.padding(bottom = 16.dp).size(24.dp))
                } else if (draft.isNotBlank()) {
                    Spacer(Modifier.width(10.dp))
                    val sendLabel = stringResource(R.string.send)
                    Box(
                        modifier = Modifier
                            .padding(bottom = 4.dp)
                            .size(48.dp)
                            .clip(CircleShape)
                            .background(c.buttonBg)
                            .clickable(enabled = !sending, role = Role.Button, onClickLabel = sendLabel, onClick = send),
                        contentAlignment = Alignment.Center,
                    ) {
                        Icon(Icons.AutoMirrored.Filled.Send, contentDescription = sendLabel, tint = c.buttonFg, modifier = Modifier.size(22.dp))
                    }
                }
            }
        }
    }

    if (attach) AttachSheet(vm, email, onBusy = { sending = it }, onDismiss = { attach = false })
    reporting?.let { m -> ReportSheet(vm, m, with = email, name = m.fromName?.takeIf { it.isNotBlank() } ?: partnerName) { reporting = null } }

    selected?.let { m ->
        SchiftaSheet(onDismiss = { selected = null }, title = stringResource(R.string.message_options)) {
            if (m.body.isNotBlank()) {
                Text(m.body, style = MaterialTheme.typography.bodyLarge, color = c.soft, maxLines = 6, overflow = TextOverflow.Ellipsis)
                VSpace(16.dp)
            }
            RowGroup {
                // Eigene Nachrichten kann man weder melden noch sich selbst blockieren.
                if (!m.fromEmail.equals(myEmail, ignoreCase = true)) {
                    NavRow(
                        stringResource(R.string.report_message),
                        onClick = {
                            selected = null
                            reporting = m
                        },
                        titleColor = c.danger,
                        showArrow = false,
                    )
                    NavRow(
                        stringResource(R.string.block_person, m.fromName?.takeIf { it.isNotBlank() } ?: partnerName),
                        onClick = {
                            selected = null
                            scope.launch { vm.setBlocked(m.fromEmail, true) }
                        },
                        showArrow = false,
                    )
                }
                if (m.body.isNotBlank()) NavRow(
                    stringResource(R.string.copy_text),
                    onClick = {
                        val clipboard = context.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager
                        clipboard?.setPrimaryClip(ClipData.newPlainText("Stundello", m.body))
                        selected = null
                    },
                    showArrow = false,
                )
            }
        }
    }
}
