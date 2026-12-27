package de.schifta.app.ui.aven

import android.content.Intent
import android.net.Uri
import android.speech.RecognizerIntent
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
import androidx.compose.material.icons.filled.Refresh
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
import androidx.compose.ui.platform.LocalContext
import de.schifta.app.ui.theme.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.withStyle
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
 * sie direkt, Änderungen schlägt sie vor und führt sie erst nach „Ausführen" aus.
 */
@Composable
fun AvenScreen(vm: MainViewModel, isLead: Boolean, onClose: () -> Unit) {
    val c = Schifta.colors
    val context = LocalContext.current
    val locale = appLocale()
    val lines by vm.aven.collectAsStateWithLifecycle()
    val plan by vm.avenPlan.collectAsStateWithLifecycle()
    val busy by vm.avenBusy.collectAsStateWithLifecycle()
    val status by vm.aiStatus.collectAsStateWithLifecycle()
    var draft by rememberSaveable { mutableStateOf("") }
    var later by rememberSaveable { mutableStateOf(false) }
    var attach by rememberSaveable { mutableStateOf(false) }
    var fresh by rememberSaveable { mutableStateOf(false) }
    var files by remember { mutableStateOf(emptyList<Uri>()) }
    val list = rememberLazyListState()
    LaunchedEffect(Unit) { vm.openAven() }

    val photos = rememberLauncherForActivityResult(ActivityResultContracts.PickMultipleVisualMedia(3)) { files = (files + it).take(3) }
    val documents = rememberLauncherForActivityResult(ActivityResultContracts.GetMultipleContents()) { files = (files + it).take(3) }
    // Diktieren macht die Spracheingabe des Geräts, die App braucht dafür kein Mikrofon-Recht.
    val speech = rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) { res ->
        res.data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)?.firstOrNull()?.let { draft = (draft.trim() + " " + it).trim() }
    }
    val readThis = stringResource(R.string.aven_read_this)
    val send: (String) -> Unit = { text ->
        val t = text.trim().ifBlank { if (files.isNotEmpty()) readThis else "" }
        if (t.isNotEmpty() && !busy) {
            vm.askAven(t, files)
            draft = ""
            files = emptyList()
        }
    }
    val shown = lines.orEmpty()
    val ask = status?.askConsent == true && !later
    val count = shown.size + (if (ask) 1 else 0) + (if (plan != null) 1 else 0) + (if (busy) 1 else 0)
    LaunchedEffect(count) { if (shown.isNotEmpty() && count > 0) list.animateScrollToItem(count - 1) }

    Surface(color = c.paper, contentColor = c.ink, modifier = Modifier.fillMaxSize()) {
        Column(Modifier.fillMaxSize().windowInsetsPadding(WindowInsets.safeDrawing).imePadding()) {
            Row(Modifier.fillMaxWidth().padding(start = ScreenPadding, end = ScreenPadding, top = 14.dp, bottom = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                Text("Nello", style = MaterialTheme.typography.headlineMedium, color = c.ink, modifier = Modifier.weight(1f))
                if (shown.isNotEmpty()) {
                    RoundKey(Icons.Filled.Refresh, stringResource(R.string.aven_new), { fresh = true })
                    Spacer(Modifier.width(10.dp))
                }
                RoundKey(Icons.Filled.Close, stringResource(R.string.close), onClose)
            }
            LazyColumn(
                state = list,
                modifier = Modifier.weight(1f).fillMaxWidth(),
                contentPadding = PaddingValues(start = ScreenPadding, end = ScreenPadding, top = 8.dp, bottom = 16.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                if (ask) item(key = "ask") { ConsentCard(vm) { later = true } }
                if (lines != null && shown.isEmpty()) item(key = "hello") { Hello(ask, isLead, firstSite(vm), send) }
                items(shown.size) { i -> Line(shown[i], onRetry = send, onReport = { vm.reportAven(i) }) }
                plan?.let { p -> item(key = "plan") { PlanProposal(p, busy, vm::decideAven) } }
                if (busy) item(key = "busy") { AvenIris(44.dp, thinking = true) }
            }
            if (files.isNotEmpty()) {
                Row(Modifier.padding(horizontal = ScreenPadding, vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(stringResource(R.string.aven_attached, files.size), style = MaterialTheme.typography.titleSmall, color = c.ink)
                    TextKey(stringResource(R.string.remove), { files = emptyList() }, color = c.soft)
                }
            }
            Row(Modifier.fillMaxWidth().padding(start = ScreenPadding, end = ScreenPadding, top = 8.dp, bottom = 12.dp), verticalAlignment = Alignment.Bottom) {
                RoundKey(Icons.Filled.Add, stringResource(R.string.attach), { attach = true }, Modifier.padding(bottom = 4.dp))
                Spacer(Modifier.width(10.dp))
                SchiftaField(
                    value = draft,
                    onValueChange = { draft = it.take(2000) },
                    label = stringResource(R.string.aven_placeholder),
                    modifier = Modifier.weight(1f),
                    singleLine = false,
                    keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences),
                )
                Spacer(Modifier.width(10.dp))
                val ready = draft.isNotBlank() || files.isNotEmpty()
                val label = stringResource(if (ready) R.string.send else R.string.aven_speak)
                Box(
                    Modifier
                        .padding(bottom = 4.dp)
                        .size(48.dp)
                        .clip(CircleShape)
                        .background(if (ready) c.buttonBg else c.fill)
                        .clickable(enabled = !busy, role = Role.Button) {
                            if (ready) {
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
                    if (ready) {
                        Icon(Icons.AutoMirrored.Filled.Send, contentDescription = null, tint = c.buttonFg, modifier = Modifier.size(22.dp))
                    } else {
                        Icon(painterResource(R.drawable.ic_mic), contentDescription = null, tint = c.ink, modifier = Modifier.size(24.dp))
                    }
                }
            }
        }
    }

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

@Composable
private fun firstSite(vm: MainViewModel): String? {
    val company by vm.company.data.collectAsStateWithLifecycle()
    return company?.company?.sites.orEmpty().firstOrNull { it.name.isNotBlank() }?.name
}

@Composable
private fun Hello(compact: Boolean, isLead: Boolean, site: String?, onAsk: (String) -> Unit) {
    val c = Schifta.colors
    val ideas = buildList {
        if (isLead) {
            add(stringResource(R.string.aven_idea_who))
            add(stringResource(R.string.aven_idea_open))
            if (site != null) add(stringResource(R.string.aven_idea_task, site))
        } else {
            add(stringResource(R.string.aven_idea_next))
            add(stringResource(R.string.aven_idea_todo))
            add(stringResource(R.string.aven_idea_hours))
        }
    }
    Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
        VSpace(12.dp)
        // Solange die Erlaubnis offen ist, bleibt Platz für die Vorschläge.
        AvenIris(if (compact) 120.dp else 210.dp)
        VSpace(if (compact) 10.dp else 18.dp)
        Text(
            buildAnnotatedString {
                append(stringResource(R.string.aven_hello) + " ")
                withStyle(SpanStyle(color = c.ink.copy(alpha = 0.42f))) { append(stringResource(R.string.aven_hello_2)) }
            },
            style = MaterialTheme.typography.headlineMedium,
            color = c.ink,
            textAlign = TextAlign.Center,
        )
        VSpace(26.dp)
        ideas.forEach { idea ->
            Box(
                Modifier.padding(bottom = 8.dp).fillMaxWidth().cardGround(RoundedCornerShape(22.dp)).clickable(role = Role.Button) { onAsk(idea) }.heightIn(min = 52.dp).padding(horizontal = 18.dp, vertical = 12.dp),
                contentAlignment = Alignment.CenterStart,
            ) { Text(idea, style = MaterialTheme.typography.titleSmall, color = c.ink) }
        }
    }
}

@Composable
private fun Line(line: AvenLine, onRetry: (String) -> Unit, onReport: () -> Unit) {
    val c = Schifta.colors
    if (line.mine) {
        Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.End) {
            Box(Modifier.widthIn(max = 320.dp).clip(RoundedCornerShape(26.dp)).background(c.accentSoft).padding(horizontal = 18.dp, vertical = 13.dp)) {
                Text(line.text, style = MaterialTheme.typography.bodyLarge, color = c.ink)
            }
            if (line.files > 0) Text(stringResource(R.string.aven_attached, line.files), style = MaterialTheme.typography.bodyMedium, color = c.soft, modifier = Modifier.padding(6.dp))
        }
        return
    }
    Column(Modifier.fillMaxWidth().animateContentSize()) {
        // Antworten stehen frei auf der Seite, ohne Kasten.
        SelectionContainer { Text(plain(line.text), style = MaterialTheme.typography.bodyLarge, color = c.ink) }
        if (line.retry != null) {
            VSpace(10.dp)
            QuietButton(stringResource(R.string.retry), { onRetry(line.retry) })
        } else {
            Text(
                stringResource(if (line.reported) R.string.aven_reported_short else R.string.aven_report),
                style = MaterialTheme.typography.labelMedium,
                color = c.faint,
                modifier = Modifier.clip(CircleShape).clickable(enabled = !line.reported, role = Role.Button, onClick = onReport).padding(vertical = 10.dp, horizontal = 2.dp),
            )
        }
    }
}

/** Sternchen und Rauten aus der Antwort nehmen, Aufzählungen bleiben lesbar. */
private fun plain(text: String): String =
    text.replace("**", "").lines().joinToString("\n") { it.replace(Regex("^#{1,4}\\s+"), "").replace(Regex("^(\\s*)[-*]\\s+"), "$1• ") }.trim()

@Composable
private fun PlanProposal(plan: AiReply, busy: Boolean, onDecide: (Boolean) -> Unit) {
    val c = Schifta.colors
    SoftCard {
        plan.pending.forEachIndexed { i, step ->
            if (i > 0) VSpace(14.dp)
            Text(step.label, style = MaterialTheme.typography.titleMedium, color = c.ink)
            step.warnings.forEach { Text(it, style = MaterialTheme.typography.bodyMedium, color = c.danger, modifier = Modifier.padding(top = 4.dp)) }
        }
        VSpace(18.dp)
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.weight(1f)) { PrimaryButton(stringResource(R.string.aven_do), { onDecide(true) }, loading = busy) }
            TextKey(stringResource(R.string.cancel), { if (!busy) onDecide(false) }, color = c.soft)
        }
    }
}

/** Erst fragen, dann schicken: einmal erlauben, bevor das Sprachmodell etwas bekommt. */
@Composable
private fun ConsentCard(vm: MainViewModel, onLater: () -> Unit) {
    val c = Schifta.colors
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var busy by remember { mutableStateOf(false) }
    SoftCard {
        Text(stringResource(R.string.aven_consent_title), style = MaterialTheme.typography.titleLarge, color = c.ink)
        VSpace(8.dp)
        Text(stringResource(R.string.aven_consent_text), style = MaterialTheme.typography.bodyMedium, color = c.soft)
        TextKey(stringResource(R.string.aven_privacy), { Intents.openUrl(context, "https://www.stundello.de/datenschutz") }, Modifier.offset(x = (-16).dp), color = c.accent)
        VSpace(6.dp)
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.weight(1f)) {
                PrimaryButton(stringResource(R.string.aven_allow), {
                    busy = true
                    scope.launch {
                        vm.allowAven(true)
                        busy = false
                    }
                }, loading = busy)
            }
            TextKey(stringResource(R.string.aven_later), onLater, color = c.soft)
        }
    }
}
