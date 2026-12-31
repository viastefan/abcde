package de.schifta.app.ui.chat

import android.Manifest
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.pm.PackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.animateColorAsState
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
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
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
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material.icons.filled.KeyboardArrowUp
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.repeatOnLifecycle
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.ui.unit.sp
import de.schifta.app.core.Member
import de.schifta.app.ui.Intents
import de.schifta.app.ui.components.TextKey
import de.schifta.app.ui.home.SiteThumb
import de.schifta.app.ui.theme.painterResource
import de.schifta.app.R
import de.schifta.app.core.AnnItem
import de.schifta.app.core.Announcements
import de.schifta.app.core.ChatMessage
import de.schifta.app.core.ChatReply
import de.schifta.app.core.Conversation
import de.schifta.app.core.Fmt
import de.schifta.app.ui.MainViewModel
import de.schifta.app.ui.UiText
import de.schifta.app.ui.components.Avatar
import de.schifta.app.ui.components.EmptyState
import de.schifta.app.ui.components.LoadingBox
import de.schifta.app.ui.components.Page
import de.schifta.app.ui.components.PrimaryButton
import de.schifta.app.ui.components.ResourceList
import de.schifta.app.ui.components.RoundKey
import de.schifta.app.ui.components.SchiftaField
import de.schifta.app.ui.components.SchiftaSheet
import de.schifta.app.ui.components.ScreenPadding
import de.schifta.app.ui.components.SectionTitle
import de.schifta.app.ui.components.SoftCard
import de.schifta.app.ui.components.StatusDot
import de.schifta.app.ui.components.VSpace
import de.schifta.app.ui.home.appLocale
import de.schifta.app.ui.theme.PageTone
import de.schifta.app.ui.theme.Schifta
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.io.File
import java.util.Locale

private fun whenText(iso: String?, locale: Locale): String {
    val date = Fmt.localDate(iso) ?: return ""
    return if (date == Fmt.today()) Fmt.time(iso) else Fmt.dayShort(date, locale)
}

/** Chat: alle Personen der Firma mit letzter Nachricht (GET /api/chat). */
@Composable
fun ChatListScreen(vm: MainViewModel, isLead: Boolean, onChat: (String) -> Unit, onAnnouncements: () -> Unit, head: Boolean = true) {
    val locale = appLocale()
    val safety by vm.safety.data.collectAsStateWithLifecycle()
    val ann by vm.announcements.data.collectAsStateWithLifecycle()
    val company by vm.company.data.collectAsStateWithLifecycle()
    val faces = company?.members.orEmpty().filter { it.memberRole != "client" }
    val reports = if (isLead) safety?.reports.orEmpty().filter { it.status == "offen" } else emptyList()
    val reload = {
        vm.chats.refresh()
        vm.announcements.refresh()
        if (isLead) vm.safety.refresh()
    }
    ResourceList(vm.chats, title = if (head) stringResource(R.string.tab_chat) else null, statusBarInset = head, onRefresh = reload) { overview ->
        // Ansagen der Leitung: erste Zeile der Liste, kein eigener Reiter.
        ann?.takeIf { it.shown && overview.company != null }?.let { a ->
            item(key = "ansagen") { AnnouncementsRow(a, locale, onAnnouncements) }
        }
        if (reports.isNotEmpty()) {
            item(key = "reports") { SectionTitle(stringResource(R.string.reports_title), Modifier.padding(bottom = 2.dp)) }
            items(reports.size, key = { "r-" + reports[it].id }) { i -> ReportCard(reports[i], main = i == 0) { remove -> vm.decideReport(reports[i].id, remove) } }
        }
        if (overview.company == null || overview.conversations.isEmpty()) {
            // Steht sonst nichts da, sitzt der Satz senkrecht mittig, wie überall.
            val alone = reports.isEmpty() && ann?.takeIf { it.shown && overview.company != null } == null
            item(key = "empty") {
                Box(if (alone) Modifier.fillParentMaxHeight(0.8f) else Modifier, contentAlignment = Alignment.Center) {
                    EmptyState(
                        stringResource(R.string.chat_empty_title),
                        text = stringResource(if (overview.company == null) R.string.chat_no_company else R.string.chat_empty_text),
                        icon = R.drawable.i3d_chat,
                    )
                }
            }
        }
        items(overview.conversations.size, key = { "c-" + overview.conversations[it].person.email }) { i ->
            ConversationRow(overview.conversations[i], locale, faces) { onChat(overview.conversations[i].person.email) }
        }
    }
}

@Composable
private fun ConversationRow(convo: Conversation, locale: Locale, team: List<Member>, onClick: () -> Unit) {
    val c = Schifta.colors
    val unread = convo.unread > 0
    SoftCard(onClick = onClick, padding = PaddingValues(horizontal = 16.dp, vertical = 14.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            // Gruppe eines Objekts: dessen Bild. Gruppe des Teams: seine Gesichter. Nie nur Anfangsbuchstaben.
            when {
                convo.person.email == "room:team" && team.size > 1 -> TeamFaces(team)
                convo.person.email.startsWith("room:") && convo.person.email != "room:team" -> SiteThumb(convo.person.name, size = 48.dp)
                else -> Avatar(convo.person.name.ifBlank { convo.person.email }, photo = convo.person.avatarUrl, email = convo.person.email)
            }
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

/** Bis zu drei Gesichter des Teams in einem Feld, ohne Rand darum. */
@Composable
private fun TeamFaces(team: List<Member>) {
    Box(Modifier.size(48.dp)) {
        val spots = listOf(Alignment.TopCenter, Alignment.BottomStart, Alignment.BottomEnd)
        team.take(3).forEachIndexed { i, m -> Avatar(m.name.ifBlank { m.email }, Modifier.align(spots[i]), size = 26.dp, photo = m.avatarUrl, email = m.email) }
    }
}

/**
 * Verlauf mit einer Person. Senden: POST /api/chat { toEmail, body }.
 * Langes Drücken auf eine Nachricht öffnet ihr Menü: antworten, kopieren, weitergeben, Text auswählen, melden, blockieren.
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
    /** Vor dem Blockieren wird gefragt. */
    var blocking by remember { mutableStateOf<ChatMessage?>(null) }
    /** Text einer Nachricht zum Auswählen. */
    var picking by remember { mutableStateOf<String?>(null) }
    var attach by rememberSaveable { mutableStateOf(false) }
    val room = email.startsWith("room:")
    val listState = rememberLazyListState()
    /** Nachricht, auf die gerade geantwortet wird. */
    var reply by remember { mutableStateOf<ChatMessage?>(null) }
    /** Kurz hervorgehoben, nachdem ein Zitat dorthin gesprungen ist. */
    var flash by remember { mutableStateOf<String?>(null) }
    val recorder = remember { VoiceRecorder(context.applicationContext) }
    var recording by remember { mutableStateOf(false) }
    var recSecs by remember { mutableIntStateOf(0) }
    /** Sprachnachricht, die nicht rausging: Datei und Dauer, zum Wiederholen. */
    var unsent by remember { mutableStateOf<Pair<File, Int>?>(null) }
    val you = stringResource(R.string.nello_me)
    val placeWord = stringResource(R.string.location_setting)
    val voiceWord = stringResource(R.string.voice_message)

    /** Kurztext für das Zitat: Text, sonst was angehängt ist. */
    fun quoteOf(m: ChatMessage): ChatReply {
        val f = m.files.firstOrNull()
        val text = when {
            m.body.isNotBlank() -> m.body.take(140)
            m.place != null -> placeWord
            f == null -> ""
            f.isAudio -> voiceWord
            else -> f.name
        }
        return ChatReply(id = m.id, fromName = m.fromName.orEmpty(), text = text)
    }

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
            // Das Feld ist sofort frei; klappt es nicht, stehen Text und Antwort wieder da.
            draft = ""
            val to = reply
            reply = null
            scope.launch {
                if (!vm.sendMessage(email, text, quote = to?.let { quoteOf(it) })) {
                    if (draft.isEmpty()) draft = text
                    if (reply == null) reply = to
                }
            }
        }
    }

    // ── Sprachnachricht: antippen startet, Senden oder Verwerfen beendet ──
    fun sendVoice(take: Pair<File, Int>) {
        val to = reply
        sending = true
        unsent = null
        vm.sendVoiceInBackground(email, take.first, take.second, to?.let { quoteOf(it) }) { ok ->
            sending = false
            if (ok) {
                if (reply?.id == to?.id) reply = null
            } else {
                unsent = take
            }
        }
    }

    fun stopRecording(keep: Boolean) {
        val take = recorder.stop(keep)
        recording = false
        if (take != null) sendVoice(take)
    }

    fun startRecording() {
        VoicePlayer.stop()
        if (recorder.start(vm.newVoiceFile(keep = unsent?.first))) {
            recSecs = 0
            recording = true
        } else {
            vm.say(UiText.Res(R.string.voice_none))
        }
    }

    val micAsk = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { ok ->
        if (ok) startRecording() else vm.say(UiText.Res(R.string.voice_denied))
    }
    val record: () -> Unit = {
        if (!sending && !recording) {
            if (ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                startRecording()
            } else {
                runCatching { micAsk.launch(Manifest.permission.RECORD_AUDIO) }.onFailure { vm.say(UiText.Res(R.string.voice_none)) }
            }
        }
    }

    // Dauer mitzählen; nach fünf Minuten geht die Aufnahme von selbst raus.
    LaunchedEffect(recording) {
        while (recording) {
            recSecs = recorder.seconds
            if (recSecs >= VoiceRecorder.MAX) {
                stopRecording(keep = true)
                break
            }
            delay(250)
        }
    }
    // App im Hintergrund: nichts nimmt weiter auf, nichts spielt weiter.
    LifecycleEventEffect(Lifecycle.Event.ON_STOP) {
        if (recording) stopRecording(keep = false)
        VoicePlayer.pause()
    }
    DisposableEffect(Unit) {
        onDispose {
            recorder.stop(keep = false)
            VoicePlayer.stop()
        }
    }

    // Vom Zitat zum Original, wenn es im geladenen Verlauf steht.
    val jump: (String) -> Unit = { id ->
        val index = messages.asReversed().indexOfFirst { it.id == id }
        if (index >= 0) {
            scope.launch {
                flash = id
                listState.animateScrollToItem(index)
                delay(1400)
                if (flash == id) flash = null
            }
        }
    }

    Page(partnerName, onClose = onClose, modifier = Modifier.imePadding(), scroll = false) {
        Box(Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.Center) {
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
                        val glow by animateColorAsState(if (flash == m.id) c.fill else Color.Transparent, label = "zitat")
                        Column(
                            Modifier.fillMaxWidth().clip(RoundedCornerShape(18.dp)).background(glow),
                            horizontalAlignment = if (mine) Alignment.End else Alignment.Start,
                        ) {
                            val removed = m.removedAt != null
                            if (room && !mine && !m.fromName.isNullOrBlank()) {
                                Text(m.fromName, style = MaterialTheme.typography.labelMedium, color = c.soft, modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp))
                            }
                            val quote = m.replyTo
                            if (!removed && quote != null) {
                                QuoteChip(quote, mine, self = messages.firstOrNull { it.id == quote.id }?.fromEmail.equals(myEmail, ignoreCase = true)) { jump(quote.id) }
                                VSpace(4.dp)
                            }
                            if (!removed && (m.files.isNotEmpty() || m.place != null)) {
                                MessageFiles(vm, m.files, m.place, mine) { selected = m }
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
                            // Das Menü geht an der Nachricht auf, auf ihrer Seite.
                            if (selected?.id == m.id) Box {
                                MessageMenu(
                                    m,
                                    onClose = { selected = null },
                                    // Antworten geht auf jede gesendete Nachricht, auch auf die eigene.
                                    onReply = if (m.id.startsWith("neu-") || current.blocked || chats?.rules == false) null else ({ reply = m }),
                                    onCopy = {
                                        val clipboard = context.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager
                                        clipboard?.setPrimaryClip(ClipData.newPlainText("Stundello", m.body))
                                        vm.say(UiText.Res(R.string.copied))
                                    },
                                    onShare = { Intents.shareText(context, m.body) },
                                    onPick = { picking = m.body },
                                    // Eigene Nachrichten kann man weder melden noch sich selbst blockieren.
                                    onReport = if (mine) null else ({ reporting = m }),
                                    onBlock = if (mine) null else ({ blocking = m }),
                                    name = m.fromName?.substringBefore(' ')?.takeIf { it.isNotBlank() } ?: partnerName,
                                )
                            }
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
            // Über dem Feld: worauf geantwortet wird und eine Sprachnachricht, die nicht rausging.
            reply?.let { r ->
                val mineToo = r.fromEmail.equals(myEmail, ignoreCase = true)
                val name = if (mineToo) you else r.fromName?.substringBefore(' ')?.takeIf { it.isNotBlank() } ?: partnerName
                ReplyBar(name, quoteOf(r).text, Modifier.padding(start = ScreenPadding, end = ScreenPadding, top = 8.dp), self = mineToo) { reply = null }
            }
            unsent?.takeIf { !sending }?.let { take ->
                VoiceUnsentBar(
                    take.second,
                    Modifier.padding(start = ScreenPadding, end = ScreenPadding, top = 8.dp),
                    onRetry = { sendVoice(take) },
                    onDiscard = {
                        take.first.delete()
                        unsent = null
                    },
                )
            }
            Row(
                verticalAlignment = Alignment.Bottom,
                modifier = Modifier.fillMaxWidth().padding(start = ScreenPadding, end = ScreenPadding, top = 8.dp, bottom = 12.dp),
            ) {
                if (recording) {
                    // Aufnahme läuft: links verwerfen, in der Mitte die Dauer, rechts senden.
                    RoundKey(ChatIcons.Trash, stringResource(R.string.voice_cancel), { stopRecording(keep = false) }, Modifier.padding(bottom = 4.dp))
                    Spacer(Modifier.width(10.dp))
                    RecordingField(recSecs, Modifier.weight(1f))
                } else {
                    val attachLabel = stringResource(R.string.attach)
                    RoundKey(Icons.Filled.Add, attachLabel, { if (!sending) attach = true }, Modifier.padding(bottom = 4.dp))
                    Spacer(Modifier.width(10.dp))
                    SchiftaField(
                        value = draft,
                        onValueChange = { draft = it.take(2000) },
                        label = stringResource(R.string.chat_placeholder),
                        modifier = Modifier.weight(1f),
                        singleLine = false,
                        minLines = 1,
                        keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences),
                    )
                }
                Spacer(Modifier.width(10.dp))
                // Senden erscheint erst, wenn etwas dasteht; sonst steht dort das Mikrofon.
                if (sending) {
                    CircularProgressIndicator(color = c.faint, strokeWidth = 2.5.dp, modifier = Modifier.padding(bottom = 16.dp, start = 12.dp, end = 12.dp).size(24.dp))
                } else if (recording || draft.isNotBlank()) {
                    val sendLabel = stringResource(R.string.send)
                    Box(
                        modifier = Modifier
                            .padding(bottom = 4.dp)
                            .size(48.dp)
                            .clip(CircleShape)
                            .background(c.buttonBg)
                            .clickable(role = Role.Button, onClickLabel = sendLabel, onClick = { if (recording) stopRecording(keep = true) else send() }),
                        contentAlignment = Alignment.Center,
                    ) {
                        Icon(Icons.AutoMirrored.Filled.Send, contentDescription = sendLabel, tint = c.buttonFg, modifier = Modifier.size(22.dp))
                    }
                } else {
                    RoundKey(ChatIcons.Mic, stringResource(R.string.voice_record), record, Modifier.padding(bottom = 4.dp))
                }
            }
        }
    }

    if (attach) {
        val to = reply
        AttachSheet(vm, email, quote = to?.let { quoteOf(it) }, onBusy = { sending = it }, onSent = { if (reply?.id == to?.id) reply = null }, onDismiss = { attach = false })
    }
    reporting?.let { m -> ReportSheet(vm, m, with = email, name = m.fromName?.takeIf { it.isNotBlank() } ?: partnerName) { reporting = null } }

    picking?.let { text ->
        SchiftaSheet(onDismiss = { picking = null }, title = stringResource(R.string.chat_select)) {
            SelectionContainer { Text(text, style = MaterialTheme.typography.bodyLarge.copy(fontSize = 19.sp, lineHeight = 28.sp), color = c.ink, modifier = Modifier.fillMaxWidth()) }
        }
    }
    blocking?.let { m ->
        val name = m.fromName?.takeIf { it.isNotBlank() } ?: partnerName
        AlertDialog(
            onDismissRequest = { blocking = null }, containerColor = c.card,
            title = { Text(stringResource(R.string.block_ask, name), color = c.ink) },
            text = { Text(stringResource(R.string.block_ask_text), color = c.soft) },
            confirmButton = {
                TextKey(stringResource(R.string.block_go), {
                    blocking = null
                    scope.launch { vm.setBlocked(m.fromEmail, true) }
                }, color = c.danger)
            },
            dismissButton = { TextKey(stringResource(R.string.cancel), { blocking = null }) },
        )
    }
}

/** Menü einer Nachricht wie im System: Zeichen und Wort (Stefan, 31.12.2026, 01:06). */
@Composable
private fun MessageMenu(m: ChatMessage, onClose: () -> Unit, onReply: (() -> Unit)?, onCopy: () -> Unit, onShare: () -> Unit, onPick: () -> Unit, onReport: (() -> Unit)?, onBlock: (() -> Unit)?, name: String) {
    val c = Schifta.colors
    DropdownMenu(expanded = true, onDismissRequest = onClose, shape = RoundedCornerShape(20.dp), containerColor = c.card) {
        val row: @Composable (Int, String, Color, () -> Unit) -> Unit = { icon, text, tone, run ->
            DropdownMenuItem(
                text = { Text(text, style = MaterialTheme.typography.bodyLarge, color = tone) },
                leadingIcon = { Icon(painterResource(icon), contentDescription = null, tint = tone, modifier = Modifier.size(20.dp)) },
                onClick = {
                    onClose()
                    run()
                },
            )
        }
        if (onReply != null) row(R.drawable.ic_reply, stringResource(R.string.reply), c.ink, onReply)
        if (m.body.isNotBlank()) {
            row(R.drawable.ic_copy, stringResource(R.string.copy), c.ink, onCopy)
            row(R.drawable.ic_share, stringResource(R.string.nello_send_to), c.ink, onShare)
            row(R.drawable.ic_select, stringResource(R.string.chat_select), c.ink, onPick)
        }
        if (onReport != null) row(R.drawable.ic_flag, stringResource(R.string.report_message), c.danger, onReport)
        if (onBlock != null) row(R.drawable.ic_block, stringResource(R.string.block_person, name), c.danger, onBlock)
    }
}

// ── Ansagen der Leitung mit Lesebestätigung (Stefan, 22.12.2026) ─────────

/** „Heute, 14:05" oder „Mo., 15. Dez., 14:05". */
@Composable
private fun stampText(iso: String?): String {
    val locale = appLocale()
    val date = Fmt.localDate(iso) ?: return ""
    return if (date == Fmt.today()) stringResource(R.string.today_at, Fmt.time(iso)) else Fmt.dayShort(date, locale) + ", " + Fmt.time(iso)
}

/** Erste Zeile der Chat-Liste: Ansagen, mit der Zahl der noch nicht bestätigten. */
@Composable
fun AnnouncementsRow(ann: Announcements, locale: Locale, onClick: () -> Unit) {
    val c = Schifta.colors
    val newest = ann.items.firstOrNull()
    val unread = ann.unread
    SoftCard(onClick = onClick, padding = PaddingValues(horizontal = 16.dp, vertical = 14.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(48.dp), contentAlignment = Alignment.Center) {
                Icon(ChatIcons.Megaphone, contentDescription = null, tint = c.ink, modifier = Modifier.size(28.dp))
            }
            Spacer(Modifier.width(14.dp))
            Column(Modifier.weight(1f)) {
                Text(stringResource(R.string.ann_title), style = MaterialTheme.typography.titleMedium, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(
                    // Zweite Zeile nur für echte Daten: die neueste Ansage, sonst der Stand.
                    newest?.body ?: stringResource(R.string.ann_empty_title),
                    style = MaterialTheme.typography.bodyMedium,
                    fontWeight = if (unread > 0) FontWeight.Bold else FontWeight.Medium,
                    color = if (unread > 0) c.ink else c.soft,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
            Spacer(Modifier.width(10.dp))
            Column(horizontalAlignment = Alignment.End) {
                val time = whenText(newest?.createdAt, locale)
                if (time.isNotEmpty()) Text(time, style = MaterialTheme.typography.bodySmall, color = c.soft)
                if (unread > 0) {
                    Box(
                        Modifier.padding(top = 4.dp).clip(CircleShape).background(c.accent).padding(horizontal = 9.dp, vertical = 2.dp),
                        contentAlignment = Alignment.Center,
                    ) {
                        Text(unread.toString(), style = MaterialTheme.typography.labelMedium, color = c.paper)
                    }
                }
            }
        }
    }
}

/**
 * Ansagen: Leitung schreibt an alle und sieht je Ansage, wer gelesen hat und wer noch fehlt.
 * Team liest und bestätigt mit einem Tipp. Daten: GET /api/chat/ansagen.
 */
@Composable
fun AnnouncementsPage(vm: MainViewModel, onClose: () -> Unit) {
    val scope = rememberCoroutineScope()
    val data by vm.announcements.data.collectAsStateWithLifecycle()
    var writing by rememberSaveable { mutableStateOf(false) }
    /** Ansage, die gerade bestätigt wird. */
    var busy by remember { mutableStateOf<String?>(null) }
    /** Ansage, deren Namen aufgeklappt sind. */
    var open by rememberSaveable { mutableStateOf<String?>(null) }
    val lead = data?.lead == true

    Page(stringResource(R.string.ann_title), onClose = onClose, modifier = Modifier.imePadding(), scroll = false) {
        ResourceList(vm.announcements, title = null, modifier = Modifier.weight(1f), statusBarInset = false) { ann ->
            if (ann.items.isEmpty()) {
                item(key = "empty") {
                    Box(Modifier.fillParentMaxHeight(0.92f), contentAlignment = Alignment.Center) {
                        EmptyState(
                            stringResource(if (ann.lead) R.string.ann_empty_title else R.string.ann_empty),
                            text = if (ann.lead) stringResource(R.string.ann_empty_lead) else null,
                            icon = R.drawable.i3d_chat,
                        )
                    }
                }
            }
            // Nur eine blaue Taste: die der ersten Ansage, die noch wartet. Bei der Leitung ist es „Neue Ansage" unten.
            val next = if (ann.lead) null else ann.items.firstOrNull { it.isNew && it.options.isNullOrEmpty() }?.id
            items(ann.items.size, key = { "a-" + ann.items[it].id }) { i ->
                val a = ann.items[i]
                AnnouncementCard(
                    a,
                    lead = ann.lead,
                    main = a.id == next,
                    busy = busy == a.id,
                    open = open == a.id,
                    onToggle = { open = if (open == a.id) null else a.id },
                    onConfirm = { choice ->
                        if (busy == null) {
                            busy = a.id
                            scope.launch {
                                vm.confirmAnnouncement(a.id, choice)
                                busy = null
                            }
                        }
                    },
                )
            }
        }
        // Nur die Leitung schreibt: eine Taste, dahinter das ganze Blatt mit Nello (wie auf dem iPhone, 26.12.2026, 13:31).
        if (lead) {
            Box(Modifier.fillMaxWidth().padding(start = ScreenPadding, end = ScreenPadding, top = 8.dp, bottom = 12.dp)) {
                PrimaryButton(stringResource(R.string.ann_new), { writing = true })
            }
        }
    }
    if (writing) AnnounceSheet(vm, data?.sites.orEmpty(), data?.people.orEmpty(), onDismiss = { writing = false })
}

@Composable
private fun AnnouncementCard(a: AnnItem, lead: Boolean, main: Boolean, busy: Boolean, open: Boolean, onToggle: () -> Unit, onConfirm: (Int?) -> Unit) {
    val c = Schifta.colors
    SoftCard(padding = PaddingValues(horizontal = 18.dp, vertical = 16.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            if (a.isNew) {
                StatusDot(c.accent)
                Spacer(Modifier.width(8.dp))
            }
            Text(
                if (a.mine) stringResource(R.string.nello_me) else a.fromName,
                style = MaterialTheme.typography.labelMedium,
                color = c.ink,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.weight(1f),
            )
            Spacer(Modifier.width(10.dp))
            Text(stampText(a.createdAt), style = MaterialTheme.typography.bodySmall, color = c.soft)
        }
        if (a.publishAt != null) Text(stringResource(R.string.ann_planned, stampText(a.publishAt)), style = MaterialTheme.typography.bodyMedium, color = c.accent)
        VSpace(6.dp)
        if (a.important) Text(stringResource(R.string.ann_important), style = MaterialTheme.typography.titleSmall, color = PageTone.ideas)
        a.title?.takeIf { it.isNotBlank() }?.let {
            Text(it, style = MaterialTheme.typography.titleLarge, color = c.ink)
            VSpace(2.dp)
        }
        Text(a.body, style = MaterialTheme.typography.bodyLarge, color = c.ink)
        // Eine Frage: die Antworten zum Antippen, für die Leitung mit der Zahl der Stimmen.
        a.options?.takeIf { it.isNotEmpty() }?.let { list ->
            VSpace(12.dp)
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                list.forEachIndexed { i, o ->
                    val mine = a.myChoice == i
                    Row(
                        Modifier.fillMaxWidth().clip(RoundedCornerShape(18.dp)).background(if (mine) c.buttonBg else c.fill)
                            .clickable(enabled = a.needsMe && !busy, role = Role.RadioButton) { onConfirm(i) }.heightIn(min = 48.dp).padding(horizontal = 16.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(o, style = MaterialTheme.typography.titleMedium, color = if (mine) c.buttonFg else c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                        if (lead) Text("${a.read.count { it.choice == i }}", style = MaterialTheme.typography.titleMedium, color = if (mine) c.buttonFg else c.soft)
                    }
                }
            }
        }
        if (a.needsMe && (a.options.isNullOrEmpty() || a.readAt != null)) {
            VSpace(12.dp)
            if (a.readAt != null) {
                // Der Haken steht frei, nie in einem Kreis.
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Filled.Check, contentDescription = null, tint = c.accent, modifier = Modifier.size(20.dp))
                    Spacer(Modifier.width(8.dp))
                    Text(stringResource(R.string.ann_confirmed, stampText(a.readAt)), style = MaterialTheme.typography.labelMedium, color = c.soft)
                }
            } else {
                val label = stringResource(R.string.ann_confirm)
                val tone = if (main) c.buttonFg else c.ink
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    modifier = Modifier
                        .clip(CircleShape)
                        .background(if (main) c.buttonBg else c.fill)
                        .clickable(enabled = !busy, role = Role.Button) { onConfirm(null) }
                        .padding(horizontal = 22.dp, vertical = 13.dp),
                ) {
                    if (busy) {
                        CircularProgressIndicator(color = tone, strokeWidth = 2.5.dp, modifier = Modifier.size(20.dp))
                    } else {
                        Icon(Icons.Filled.Check, contentDescription = null, tint = tone, modifier = Modifier.size(20.dp))
                    }
                    Spacer(Modifier.width(8.dp))
                    Text(label, style = MaterialTheme.typography.labelLarge, color = tone)
                }
            }
        }
        val total = a.total
        if (lead && total != null) {
            // Nur Leitung: „x von y haben gelesen" mit Balken; ein Tipp zeigt die Namen.
            val n = a.read.size
            val line = when {
                total == 0 -> stringResource(R.string.ann_nobody)
                n >= total -> stringResource(R.string.ann_all_read)
                else -> stringResource(R.string.ann_read_of, n, total)
            }
            VSpace(8.dp)
            Row(
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(12.dp))
                    .clickable(enabled = total > 0, role = Role.Button, onClick = onToggle)
                    .padding(vertical = 8.dp),
            ) {
                Text(line, style = MaterialTheme.typography.labelMedium, color = c.ink, modifier = Modifier.weight(1f))
                if (total > 0) Icon(if (open) Icons.Filled.KeyboardArrowUp else Icons.Filled.KeyboardArrowDown, contentDescription = null, tint = c.soft, modifier = Modifier.size(22.dp))
            }
            if (total > 0) {
                Box(Modifier.fillMaxWidth().height(4.dp).clip(CircleShape).background(c.ink.copy(alpha = 0.1f))) {
                    Box(Modifier.fillMaxWidth((n.toFloat() / total).coerceIn(0f, 1f)).fillMaxHeight().clip(CircleShape).background(c.accent))
                }
            }
            if (open && total > 0) {
                if (a.open.isNotEmpty()) {
                    VSpace(14.dp)
                    Text(stringResource(R.string.ann_open), style = MaterialTheme.typography.labelMedium, color = c.soft)
                    a.open.forEach { p ->
                        VSpace(8.dp)
                        Text(p.name, style = MaterialTheme.typography.bodyLarge, color = c.ink)
                    }
                }
                if (a.read.isNotEmpty()) {
                    VSpace(14.dp)
                    Text(stringResource(R.string.ann_read), style = MaterialTheme.typography.labelMedium, color = c.soft)
                    a.read.forEach { p ->
                        VSpace(8.dp)
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text(p.name, style = MaterialTheme.typography.bodyLarge, color = c.ink, modifier = Modifier.weight(1f))
                            Spacer(Modifier.width(12.dp))
                            Text(stampText(p.at), style = MaterialTheme.typography.bodySmall, color = c.soft)
                        }
                    }
                }
            }
        }
    }
}
