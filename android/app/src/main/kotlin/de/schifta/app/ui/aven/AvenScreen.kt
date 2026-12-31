package de.schifta.app.ui.aven

import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.isImeVisible
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.ui.res.pluralStringResource
import androidx.lifecycle.compose.LifecycleResumeEffect
import de.schifta.app.core.AiActivity
import de.schifta.app.core.Fmt
import de.schifta.app.core.ShiftWish
import de.schifta.app.ui.chat.ChatIcons
import de.schifta.app.ui.components.StopGlyph
import android.content.Intent
import android.net.Uri
import android.speech.RecognizerIntent
import androidx.annotation.DrawableRes
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.height
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.animateContentSize
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Close
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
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
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.platform.LocalContext
import de.schifta.app.ui.theme.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import de.schifta.app.R
import de.schifta.app.core.AiReply
import de.schifta.app.core.AvenLine
import de.schifta.app.ui.Intents
import de.schifta.app.ui.MainViewModel
import de.schifta.app.ui.UiText
import de.schifta.app.ui.components.AvenIris
import de.schifta.app.ui.components.NavRow
import de.schifta.app.ui.components.PrimaryButton
import de.schifta.app.ui.components.QuietButton
import de.schifta.app.ui.components.RoundKey
import de.schifta.app.ui.components.RowGroup
import de.schifta.app.ui.components.SchiftaField
import de.schifta.app.ui.components.SchiftaSheet
import de.schifta.app.ui.components.ScreenPadding
import de.schifta.app.ui.components.SoftCard
import de.schifta.app.ui.components.TextKey
import de.schifta.app.ui.components.VSpace
import de.schifta.app.ui.home.appLocale
import de.schifta.app.ui.theme.Schifta
import de.schifta.app.ui.theme.cardGround
import kotlinx.coroutines.launch

/** Die Kapsel auf der Startseite: ein Tipp öffnet Aven. */
@Composable
fun AvenBar(onClick: () -> Unit, modifier: Modifier = Modifier) {
    val c = Schifta.colors
    Row(
        modifier.fillMaxWidth().cardGround(CircleShape).clickable(role = Role.Button, onClick = onClick).heightIn(min = 50.dp).padding(start = 12.dp, end = 18.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        AvenIris(30.dp)
        Spacer(Modifier.width(10.dp))
        Text(stringResource(R.string.aven_ask), style = MaterialTheme.typography.titleSmall, color = c.ink)
    }
}

/**
 * Aven fragen, dieselbe KI wie im Web und auf dem iPhone (`POST api/ai/ask`). Lesen beantwortet
 * sie direkt, Änderungen schlägt sie vor und führt sie erst nach „Ja" aus. Sätze über die eigene Schicht
 * werden auf dem Gerät zur Karte, starten und beenden tippt immer der Mensch.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun AvenScreen(vm: MainViewModel, isLead: Boolean, isClient: Boolean, onTasks: () -> Unit, onPlan: () -> Unit, onClose: () -> Unit) {
    val c = Schifta.colors
    val context = LocalContext.current
    val locale = appLocale()
    val lines by vm.aven.collectAsStateWithLifecycle()
    val plan by vm.avenPlan.collectAsStateWithLifecycle()
    val busy by vm.avenBusy.collectAsStateWithLifecycle()
    val status by vm.aiStatus.collectAsStateWithLifecycle()
    val ki by vm.ki.collectAsStateWithLifecycle()
    val shifts by vm.shifts.data.collectAsStateWithLifecycle()
    val schedule by vm.schedule.data.collectAsStateWithLifecycle()
    var draft by rememberSaveable { mutableStateOf("") }
    // „Anders" auf Nellos Nachfrage setzt den Cursor ins Feld (Stefan, 30.12.2026, 22:05).
    val focus = remember { FocusRequester() }
    var later by rememberSaveable { mutableStateOf(false) }
    var attach by rememberSaveable { mutableStateOf(false) }
    var fresh by rememberSaveable { mutableStateOf(false) }
    var files by remember { mutableStateOf(emptyList<Uri>()) }
    /** Gewählte eigene KI; null = Nello. */
    var via by rememberSaveable { mutableStateOf<String?>(null) }
    var proof by remember { mutableStateOf<AiActivity?>(null) }
    val scope = rememberCoroutineScope()
    val list = rememberLazyListState()
    val team by vm.company.data.collectAsStateWithLifecycle()
    val faces = remember(team) { team?.members.orEmpty().associate { it.email.lowercase() to it.avatarUrl } }
    val sites = remember(team) { team?.company?.sites.orEmpty().map { it.name }.filter { it.isNotBlank() } }
    val tarif = team?.company?.tarif ?: status?.plan?.tarif
    val offered by vm.avenDraft.collectAsStateWithLifecycle()
    LaunchedEffect(offered) { offered?.let { draft = it; vm.suggest(null) } }
    LaunchedEffect(Unit) {
        vm.openAven()
        if (team == null) vm.company.refresh()
        if (!isClient) {
            if (schedule == null) vm.schedule.refresh()
            if (vm.tasks.data.value == null) vm.tasks.refresh()
        }
    }
    // Zurück aus der eigenen KI: was sie eingetragen hat, kommt ins Gespräch. Auftraggeber haben keinen Konnektor.
    LifecycleResumeEffect(Unit) {
        if (!isClient) scope.launch { vm.loadKi() }
        onPauseOrDispose { }
    }
    LaunchedEffect(ki) { if (via != null && ki.link(via.orEmpty()) == null) via = null }

    val photos = rememberLauncherForActivityResult(ActivityResultContracts.PickMultipleVisualMedia(3)) { files = (files + it).take(3) }
    val documents = rememberLauncherForActivityResult(ActivityResultContracts.GetMultipleContents()) { files = (files + it).take(3) }
    // Diktieren macht die Spracheingabe des Geräts, die App braucht dafür kein Mikrofon-Recht.
    val speech = rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) { res ->
        res.data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)?.firstOrNull()?.let { draft = (draft.trim() + " " + it).trim() }
    }
    val readThis = stringResource(R.string.aven_read_this)
    val send: (String) -> Unit = send@{ text ->
        val t = text.trim().ifBlank { if (files.isNotEmpty()) readThis else "" }
        if (t.isEmpty() || busy) return@send
        // Wartet Nello auf eine Antwort, zählt ein getipptes Ja oder Nein wie die Taste.
        val word = t.lowercase().trim(' ', '.', '!', '?')
        val sure = if (plan != null && files.isEmpty()) when (word) {
            "ja", "jep", "ja bitte", "ja mach", "ja mach das", "mach das", "mach es", "okay", "ok", "passt", "genau", "gerne", "yes", "sure", "tak", "да" -> true
            "nein", "ne", "nee", "nö", "stopp", "abbrechen", "lieber nicht", "no", "cancel", "nie", "нет" -> false
            else -> null
        } else null
        val own = via
        val wish = if (sure == null && files.isEmpty() && !isClient) ShiftWish.read(t, sites, schedule.orEmpty()) else null
        when {
            sure != null -> vm.decideAven(sure, said = t)
            wish != null -> vm.avenShift(t, wish, context.getString(wish.words(shifts.orEmpty().any { it.isActive })))
            own != null && files.isEmpty() -> KiBrand.of(own)?.let { b ->
                val ask = context.getString(R.string.ki_with, t)
                vm.sentToKi(own, t)
                if (!b.takesText) {
                    copyText(context, ask, secret = false)
                    vm.say(UiText.Plain(context.getString(R.string.ki_paste, b.name)))
                }
                Intents.openUrl(context, b.address(ask))
            }
            else -> {
                vm.askAven(t, files)
                files = emptyList()
            }
        }
        draft = ""
    }
    val shown = lines.orEmpty()
    val ask = status?.askConsent == true && !later
    val count = shown.size + (if (ask) 1 else 0) + (if (plan != null) 1 else 0) + (if (busy) 1 else 0)
    // Kommt die Antwort, geht das „denkt nach" im selben Moment weg: die Zahl der Einträge bleibt gleich. Deshalb zählt auch `shown.size`,
    // sonst blieb die Antwort auf kleinen Geräten unter dem Rand liegen (31.12.2026).
    LaunchedEffect(count, shown.size) { if (shown.isNotEmpty() && count > 0) list.animateScrollToItem(count - 1) }
    // Nur die letzte Karte ihrer Art lebt: ältere sind Vergangenheit.
    val today = Fmt.dayKey(Fmt.today())
    val lastShift = shown.indexOfLast { it.shift != null }.takeIf { it >= 0 && shown[it].shift?.day == today }
    val lastPlan = shown.indexOfLast { it.plan != null }
    val ideas = suggestions(isLead, isClient, sites.firstOrNull(), canCreate = tarif != null && tarif != "free")

    Surface(color = c.paper, contentColor = c.ink, modifier = Modifier.fillMaxSize()) {
        Column(Modifier.fillMaxSize().windowInsetsPadding(WindowInsets.safeDrawing).imePadding()) {
            Row(Modifier.fillMaxWidth().padding(start = ScreenPadding, end = ScreenPadding - 10.dp, top = 14.dp, bottom = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                Text("Nello", style = MaterialTheme.typography.headlineMedium, color = c.ink, modifier = Modifier.weight(1f))
                if (shown.isNotEmpty()) RoundKey(ChatIcons.Pen, stringResource(R.string.aven_new), { fresh = true }, plate = false)
                RoundKey(Icons.Filled.Close, stringResource(R.string.close), onClose, plate = false)
            }
            LazyColumn(
                state = list,
                modifier = Modifier.weight(1f).fillMaxWidth(),
                contentPadding = PaddingValues(start = ScreenPadding, end = ScreenPadding, top = 8.dp, bottom = 16.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                // Nie zwei blaue Tasten: steht schon eine da (Nachfrage oder Schicht-Karte), wird „Erlauben" ruhig.
                if (ask) item(key = "ask") { ConsentCard(vm, main = plan == null && lastShift == null) { later = true } }
                if (lines != null && shown.isEmpty()) item(key = "hello") { Hello(vm, ask, isLead, isClient, ideas, onFill = { draft = it; runCatching { focus.requestFocus() } }, onAsk = send) }
                items(shown.size) { i ->
                    val line = shown[i]
                    val asked = shown.getOrNull(i - 1)?.takeIf { it.mine }
                    val last = i == shown.size - 1 && !busy && plan == null && asked != null && asked.via == null
                    Line(
                        line, photo = { faces[it.lowercase()] }, sites = sites, me = vm.myEmail, last = last, onRetry = { vm.askAven(it) },
                        onAgain = if (last && asked?.files == 0) ({ vm.askAven(asked.text) }) else null,
                        onReport = { vm.reportAven(i) },
                        onEdit = { draft = it; runCatching { focus.requestFocus() } },
                        onTasks = if (isClient) null else onTasks,
                        onProof = { proof = it },
                        onSay = vm::say,
                    )
                    if (i == lastPlan && line.plan != null) {
                        val wish = shown.take(i).lastOrNull { it.mine }
                        if (!planCovers(tarif, line.plan)) Box(Modifier.padding(top = 14.dp)) { PlanChatCards(line.plan, tarif) }
                        // Inzwischen freigeschaltet: der Wunsch von eben geht mit einem Tipp weiter.
                        else if (wish != null && wish.files == 0 && !busy) Box(Modifier.padding(top = 14.dp)) { QuietButton(stringResource(R.string.nello_again), { vm.askAven(wish.text) }) }
                    }
                    if (i == lastShift && line.shift != null) Box(Modifier.padding(top = 14.dp)) { NelloShiftCard(vm, line.shift) }
                }
                plan?.let { p -> item(key = "plan") { PlanProposal(p, busy, { yes -> vm.decideAven(yes) }) { draft = ""; runCatching { focus.requestFocus() } } } }
                if (busy) item(key = "busy") {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        AvenIris(32.dp, thinking = true)
                        Text(stringResource(R.string.nello_thinks), style = MaterialTheme.typography.titleSmall, color = c.soft)
                    }
                }
            }
            val typing = WindowInsets.isImeVisible
            val ready = draft.isNotBlank() || files.isNotEmpty()
            // Unter einer Antwort die nächsten Fragen, solange niemand schreibt.
            if (shown.isNotEmpty() && !busy && plan == null && !ready && !typing) {
                val done = shown.filter { it.mine }.map { it.text }.toSet()
                Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(horizontal = ScreenPadding, vertical = 4.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    ideas.filter { it.text !in done }.forEach { x ->
                        Box(Modifier.cardGround(CircleShape).clickable(role = Role.Button) { if (x.fill) { draft = x.text; runCatching { focus.requestFocus() } } else send(x.text) }.heightIn(min = 40.dp).padding(horizontal = 15.dp), contentAlignment = Alignment.Center) {
                            Text(x.title, style = MaterialTheme.typography.titleSmall, color = c.ink, maxLines = 1)
                        }
                    }
                }
            }
            val left = status?.takeIf { it.model }?.let { s -> s.plan?.dailyLimit?.minus(s.usedToday ?: 0)?.coerceAtLeast(0) }
            if (left != null && left <= 5) Text(
                if (left == 0) stringResource(R.string.nello_left_none) else pluralStringResource(R.plurals.nello_left, left, left),
                style = MaterialTheme.typography.bodySmall, color = c.soft, modifier = Modifier.padding(horizontal = ScreenPadding, vertical = 4.dp),
            )
            if (!isClient && (typing || via != null || shown.isEmpty())) KiSwitch(ki, via, { via = it }, Modifier.padding(horizontal = ScreenPadding - 8.dp))
            if (files.isNotEmpty()) {
                Row(Modifier.padding(horizontal = ScreenPadding, vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(stringResource(R.string.aven_attached, files.size), style = MaterialTheme.typography.titleSmall, color = c.ink)
                    TextKey(stringResource(R.string.remove), { files = emptyList() }, color = c.soft)
                }
            }
            Row(Modifier.fillMaxWidth().padding(start = ScreenPadding, end = ScreenPadding, top = 8.dp, bottom = 12.dp), verticalAlignment = Alignment.Bottom) {
                // Auftraggeber fragen nur: keine Anhänge, die niemand liest.
                if (!isClient) {
                    RoundKey(Icons.Filled.Add, stringResource(R.string.attach), { if (!busy) attach = true }, Modifier.padding(bottom = 4.dp))
                    Spacer(Modifier.width(10.dp))
                }
                SchiftaField(
                    value = draft,
                    onValueChange = { draft = it.take(2000) },
                    label = KiBrand.of(via)?.let { stringResource(R.string.ki_ask_field, it.name) } ?: stringResource(R.string.aven_placeholder),
                    modifier = Modifier.weight(1f).focusRequester(focus),
                    singleLine = false,
                    minLines = 1,
                    keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences),
                )
                Spacer(Modifier.width(10.dp))
                // Eine Frage lässt sich anhalten, etwas schon Bestätigtes nicht.
                val stops = busy && vm.avenStops
                val label = stringResource(if (stops) R.string.nello_stop else if (ready) R.string.send else R.string.aven_speak)
                Box(
                    Modifier
                        .padding(bottom = 4.dp)
                        .size(48.dp)
                        .clip(CircleShape)
                        .background(if (ready && !busy) c.buttonBg else c.fill)
                        .clickable(enabled = !busy || stops, role = Role.Button) {
                            if (stops) {
                                vm.stopAven()
                            } else if (ready) {
                                send(draft)
                            } else {
                                runCatching {
                                    speech.launch(
                                        Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                                            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                                            .putExtra(RecognizerIntent.EXTRA_LANGUAGE, locale.toLanguageTag()),
                                    )
                                }.onFailure { vm.say(UiText.Res(R.string.aven_no_speech)) }
                            }
                        }
                        .semantics { contentDescription = label },
                    contentAlignment = Alignment.Center,
                ) {
                    if (stops) {
                        StopGlyph(c.ink, size = 16.dp)
                    } else if (ready) {
                        Icon(Icons.AutoMirrored.Filled.Send, contentDescription = null, tint = if (busy) c.faint else c.buttonFg, modifier = Modifier.size(22.dp))
                    } else {
                        Icon(painterResource(R.drawable.ic_mic), contentDescription = null, tint = c.ink, modifier = Modifier.size(24.dp))
                    }
                }
            }
        }
    }

    proof?.let { x -> KiProofSheet(x, vm.myEmail, photo = { faces[it.lowercase()] }, onOpen = when (x.ref?.type) { "shift" -> onPlan; "task" -> onTasks; else -> null }) { proof = null } }
    if (attach) {
        SchiftaSheet(onDismiss = { attach = false }, title = stringResource(R.string.attach)) {
            RowGroup {
                NavRow(stringResource(R.string.attach_photo), {
                    attach = false
                    runCatching { photos.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) }.onFailure { vm.say(UiText.Res(R.string.error_generic)) }
                }, showArrow = false)
                NavRow(stringResource(R.string.attach_file), {
                    attach = false
                    runCatching { documents.launch("*/*") }.onFailure { vm.say(UiText.Res(R.string.error_generic)) }
                }, showArrow = false)
            }
        }
    }
    if (fresh) {
        SchiftaSheet(onDismiss = { fresh = false }, title = stringResource(R.string.aven_new)) {
            Text(stringResource(R.string.aven_new_text), style = MaterialTheme.typography.titleLarge, color = c.soft)
            VSpace(20.dp)
            PrimaryButton(stringResource(R.string.aven_new_yes), {
                vm.clearAven()
                fresh = false
            })
        }
    }
}

/** Eine Kachel: `fill` legt den Satz erst ins Feld, damit man ihn vor dem Senden anpassen kann. */
private data class Idea(@param:DrawableRes val icon: Int, val title: String, val text: String, val fill: Boolean = false)

/** Vorschläge aus den echten Daten, immer eine gerade Zahl, damit nie eine Kachel allein in der Reihe steht. Dieselben wie auf dem iPhone. */
@Composable
private fun suggestions(isLead: Boolean, isClient: Boolean, site: String?, canCreate: Boolean): List<Idea> {
    val open = Idea(R.drawable.ic_tasks, stringResource(R.string.nello_t_open), stringResource(R.string.aven_idea_open))
    if (isClient) return listOf(
        Idea(R.drawable.ic_plan, stringResource(R.string.nello_t_visit), stringResource(R.string.nello_idea_visit)),
        Idea(R.drawable.ic_check, stringResource(R.string.nello_t_inspection), stringResource(R.string.nello_idea_inspection)),
        Idea(R.drawable.tab_house, stringResource(R.string.nello_t_sites), stringResource(R.string.nello_idea_sites)),
        Idea(R.drawable.ic_doc, stringResource(R.string.nello_t_docs), stringResource(R.string.nello_idea_docs)),
    )
    val order = Idea(R.drawable.ic_box, stringResource(R.string.nello_t_order), if (site != null) stringResource(R.string.nello_idea_order_at, site) else stringResource(R.string.nello_idea_order), fill = true)
    if (!isLead) return listOf(
        Idea(R.drawable.ic_plan, stringResource(R.string.nello_t_next), stringResource(R.string.aven_idea_next)),
        Idea(R.drawable.tab_sun, stringResource(R.string.nello_t_todo), stringResource(R.string.aven_idea_todo)),
        Idea(R.drawable.ic_clock, stringResource(R.string.nello_t_hours), stringResource(R.string.aven_idea_hours)),
        open, order,
        Idea(R.drawable.tab_sun, stringResource(R.string.nello_t_vacation), stringResource(R.string.nello_idea_vacation), fill = true),
    )
    return listOf(
        Idea(R.drawable.ic_people, stringResource(R.string.nello_t_who), stringResource(R.string.aven_idea_who)),
        open,
        Idea(R.drawable.ic_clock, stringResource(R.string.nello_t_team), stringResource(R.string.nello_idea_team)),
        // Anlegen geht ab Plus; in Free keinen Vorschlag zeigen, der dann nur zu den Tarifen führt.
        if (canCreate && site != null) Idea(R.drawable.ic_pen, stringResource(R.string.nello_t_task), stringResource(R.string.aven_idea_task, site), fill = true)
        else Idea(R.drawable.ic_alert, stringResource(R.string.nello_t_late), stringResource(R.string.nello_idea_late)),
        order,
        Idea(R.drawable.ic_megaphone, stringResource(R.string.nello_t_say), stringResource(R.string.nello_idea_say), fill = true),
    )
}

/** Die Kugel mit ihrem Licht, eine Frage, was gerade zählt, dann die Kacheln (Stefan, 28.12.2026, 13:21). */
@Composable
private fun Hello(vm: MainViewModel, compact: Boolean, isLead: Boolean, isClient: Boolean, ideas: List<Idea>, onFill: (String) -> Unit, onAsk: (String) -> Unit) {
    val c = Schifta.colors
    val glow = Color(0xFF6CB2FA).copy(alpha = if (c.isDark) 0.26f else 0.30f)
    Column(
        Modifier.fillMaxWidth().drawBehind {
            val at = Offset(size.width / 2, 84.dp.toPx())
            drawCircle(Brush.radialGradient(listOf(glow, Color.Transparent), at, 230.dp.toPx()), 230.dp.toPx(), at)
        },
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        VSpace(14.dp)
        // Solange die Erlaubnis offen ist, bleibt Platz für die Vorschläge.
        AvenIris(if (compact) 100.dp else 124.dp)
        VSpace(18.dp)
        Text(stringResource(R.string.aven_hello), style = MaterialTheme.typography.headlineLarge, color = c.ink, textAlign = TextAlign.Center)
        VSpace(4.dp)
        Text(stringResource(R.string.aven_hello_2), style = MaterialTheme.typography.bodyLarge, color = c.soft, textAlign = TextAlign.Center)
        VSpace(26.dp)
        if (!isClient) NelloSees(vm, isLead, onAsk)
        ideas.chunked(2).forEach { pair ->
            Row(Modifier.padding(bottom = 8.dp).fillMaxWidth().height(IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                pair.forEach { idea ->
                    Column(
                        Modifier.weight(1f).fillMaxHeight().cardGround(RoundedCornerShape(22.dp)).clickable(role = Role.Button) { if (idea.fill) onFill(idea.text) else onAsk(idea.text) }.heightIn(min = 94.dp).padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(14.dp),
                    ) {
                        Icon(painterResource(idea.icon), contentDescription = null, tint = c.ink, modifier = Modifier.size(22.dp))
                        Text(idea.title, style = MaterialTheme.typography.titleSmall, color = c.ink)
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun Line(
    line: AvenLine, photo: (String) -> String?, sites: List<String>, me: String, last: Boolean, onRetry: (String) -> Unit, onAgain: (() -> Unit)?, onReport: () -> Unit,
    onEdit: (String) -> Unit, onTasks: (() -> Unit)?, onProof: (AiActivity) -> Unit, onSay: (UiText) -> Unit,
) {
    val c = Schifta.colors
    val context = LocalContext.current
    if (line.mine) {
        var menu by remember { mutableStateOf(false) }
        Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.End) {
            Box {
                Column(
                    Modifier.widthIn(max = 320.dp).clip(RoundedCornerShape(22.dp, 22.dp, 7.dp, 22.dp)).background(c.buttonBg)
                        .combinedClickable(onClick = { }, onLongClick = { menu = true }, onLongClickLabel = stringResource(R.string.message_options)).padding(horizontal = 17.dp, vertical = 11.dp),
                ) {
                    KiBrand.of(line.via)?.let { Text(stringResource(R.string.ki_to, it.name), style = MaterialTheme.typography.labelMedium, color = c.buttonFg.copy(alpha = 0.85f)) }
                    Text(line.text, style = MaterialTheme.typography.bodyLarge, color = c.buttonFg)
                }
                // Halten öffnet das Menü des Systems: Kopieren, Senden an, Bearbeiten (Stefan, 31.12.2026, 01:06).
                TextMenu(menu, { menu = false }, onCopy = {
                    copyText(context, line.text, secret = false)
                    onSay(UiText.Res(R.string.copied))
                }, onShare = { Intents.shareText(context, line.text) }, onEdit = { onEdit(line.text) })
            }
            if (line.files > 0) Text(stringResource(R.string.aven_attached, line.files), style = MaterialTheme.typography.bodyMedium, color = c.soft, modifier = Modifier.padding(6.dp))
        }
        return
    }
    line.done?.let { x ->
        Box(Modifier.fillMaxWidth().cardGround(RoundedCornerShape(22.dp)).padding(6.dp)) { KiRow(x, me, appLocale()) { onProof(x) } }
        return
    }
    Column(Modifier.fillMaxWidth().animateContentSize()) {
        // Antworten stehen frei auf der Seite, ohne Kasten.
        val words = if (line.show == null) line.text else line.intro ?: line.text
        if (words.isNotBlank()) SelectionContainer { NelloAnswerText(words) }
        line.show?.let {
            VSpace(12.dp)
            NelloCard(it, photo, sites, me, onTasks)
        }
        if (line.saw.isNotEmpty()) {
            VSpace(6.dp)
            NelloLooked(line.saw)
        }
        if (line.retry != null) {
            VSpace(10.dp)
            QuietButton(stringResource(R.string.retry), { onRetry(line.retry) })
        } else if (last && line.plan == null && line.shift == null) {
            NelloAnswerBar(line.text, line.reported, onAgain, onReport)
        }
    }
}

/** Menü eines Textes, wie im System: Zeichen und Wort. */
@Composable
fun TextMenu(open: Boolean, onClose: () -> Unit, onCopy: () -> Unit, onShare: () -> Unit, onEdit: (() -> Unit)? = null) {
    val c = Schifta.colors
    DropdownMenu(expanded = open, onDismissRequest = onClose, shape = RoundedCornerShape(20.dp), containerColor = c.card) {
        val row: @Composable (Int, Int, () -> Unit) -> Unit = { icon, text, run ->
            DropdownMenuItem(
                text = { Text(stringResource(text), style = MaterialTheme.typography.bodyLarge, color = c.ink) },
                leadingIcon = { Icon(painterResource(icon), contentDescription = null, tint = c.ink, modifier = Modifier.size(20.dp)) },
                onClick = {
                    onClose()
                    run()
                },
            )
        }
        row(R.drawable.ic_copy, R.string.copy, onCopy)
        row(R.drawable.ic_share, R.string.nello_send_to, onShare)
        if (onEdit != null) row(R.drawable.ic_pen, R.string.nello_edit, onEdit)
    }
}

@Composable
private fun PlanProposal(plan: AiReply, busy: Boolean, onDecide: (Boolean) -> Unit, onOther: () -> Unit) {
    val c = Schifta.colors
    SoftCard {
        Text(stringResource(R.string.nello_doq), style = MaterialTheme.typography.titleLarge, color = c.ink)
        plan.pending.forEachIndexed { i, step ->
            VSpace(14.dp)
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Box(Modifier.size(26.dp).clip(CircleShape).background(c.fill), contentAlignment = Alignment.Center) { Text("${i + 1}", style = MaterialTheme.typography.labelMedium, color = c.ink) }
                Column(Modifier.weight(1f).padding(top = 2.dp)) {
                    Text(step.label, style = MaterialTheme.typography.titleMedium, color = c.ink)
                    step.warnings.forEach { Text(it, style = MaterialTheme.typography.bodyMedium, color = c.danger, modifier = Modifier.padding(top = 4.dp)) }
                }
            }
        }
        VSpace(18.dp)
        // Nein, Anders, Ja: drei gleich breite Tasten wie am iPhone.
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            QuietButton(stringResource(R.string.ann_no), { if (!busy) onDecide(false) }, Modifier.weight(1f))
            QuietButton(stringResource(R.string.nello_other), { if (!busy) onOther() }, Modifier.weight(1f))
            Box(Modifier.weight(1f)) { PrimaryButton(stringResource(if (plan.pending.any { it.warnings.isNotEmpty() }) R.string.nello_yes_still else R.string.yes), { onDecide(true) }, loading = busy) }
        }
    }
}

/** Erst fragen, dann schicken: einmal erlauben, bevor das Sprachmodell etwas bekommt. */
@Composable
private fun ConsentCard(vm: MainViewModel, main: Boolean, onLater: () -> Unit) {
    val c = Schifta.colors
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var busy by remember { mutableStateOf(false) }
    SoftCard {
        Text(stringResource(R.string.aven_consent_title), style = MaterialTheme.typography.titleLarge, color = c.ink)
        VSpace(8.dp)
        Text(stringResource(R.string.aven_consent_text), style = MaterialTheme.typography.bodyMedium, color = c.soft)
        TextKey(stringResource(R.string.aven_privacy), { Intents.openUrl(context, Intents.PRIVACY_URL) }, Modifier.offset(x = (-16).dp), color = c.accent)
        VSpace(6.dp)
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.weight(1f)) {
                val allow = {
                    busy = true
                    scope.launch {
                        vm.allowAven(true)
                        busy = false
                    }
                    Unit
                }
                if (main) PrimaryButton(stringResource(R.string.aven_allow), allow, loading = busy)
                else QuietButton(stringResource(R.string.aven_allow), allow, Modifier.fillMaxWidth(), enabled = !busy)
            }
            TextKey(stringResource(R.string.aven_later), onLater, color = c.soft)
        }
    }
}
