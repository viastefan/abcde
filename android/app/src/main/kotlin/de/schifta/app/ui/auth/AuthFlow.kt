package de.schifta.app.ui.auth

import androidx.activity.compose.BackHandler
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.height
import androidx.compose.runtime.LaunchedEffect
import de.schifta.app.core.GoogleLogin
import androidx.compose.runtime.remember
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import de.schifta.app.ui.components.LogoLoader
import de.schifta.app.ui.components.isCalm
import kotlinx.coroutines.delay
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import de.schifta.app.R
import de.schifta.app.ui.Intents
import de.schifta.app.ui.MainViewModel
import de.schifta.app.ui.UiText
import de.schifta.app.ui.components.Page
import de.schifta.app.ui.components.PrimaryButton
import de.schifta.app.ui.components.QuietButton
import de.schifta.app.ui.components.SchiftaField
import de.schifta.app.ui.components.SchiftaSheet
import de.schifta.app.ui.components.ScreenPadding
import de.schifta.app.ui.components.TextKey
import de.schifta.app.ui.components.VSpace
import de.schifta.app.ui.theme.Schifta
import de.schifta.app.ui.theme.verlauf
import androidx.compose.ui.graphics.luminance
import kotlinx.coroutines.launch

@Composable
fun UiText.asString(): String = when (this) {
    is UiText.Plain -> text
    is UiText.Res -> stringResource(id)
}

/** Vor der Anmeldung: Willkommen (mit „Demo ansehen") und Anmeldung per E-Mail-Code. */
@Composable
fun AuthFlow(vm: MainViewModel) {
    var login by rememberSaveable { mutableStateOf(false) }
    if (login) {
        BackHandler { login = false }
        LoginPage(vm, onClose = { login = false })
    } else {
        WelcomeScreen(vm, onLogin = { login = true })
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun WelcomeScreen(vm: MainViewModel, onLogin: () -> Unit) {
    val c = Schifta.colors
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var demoSheet by rememberSaveable { mutableStateOf(false) }
    var demoBusy by rememberSaveable { mutableStateOf(false) }
    var demoError by rememberSaveable { mutableStateOf<String?>(null) }

    // Wie auf dem iPhone: das S malt sich, dann kommt der Satz Wort für Wort, dann die Tasten.
    val calm = isCalm()
    var stage by rememberSaveable { mutableIntStateOf(if (calm) 3 else 0) }
    LaunchedEffect(Unit) {
        while (stage < 3) {
            delay(if (stage == 0) 1_150 else 650)
            stage++
        }
    }
    val words = stringResource(R.string.welcome_claim)
    val title = with(LocalDensity.current) { if (fontScale > 1.3f) 34.dp.toSp() * fontScale.coerceAtMost(1.6f) else 46.dp.toSp() }

    BoxWithConstraints(Modifier.fillMaxSize().verlauf(dark = c.paper.luminance() < 0.5f, veil = 0.4f).clipToBounds().windowInsetsPadding(WindowInsets.safeDrawing)) {
        val wide = maxWidth > maxHeight
        val mark = if (wide) maxHeight * 0.6f else minOf(maxWidth * 0.66f, (maxHeight - 345.dp) * 0.72f).coerceAtLeast(96.dp)
        // Hinter dem S ein ruhiger Film aus Licht, der nach unten verblasst (Stefan, 19.12.2026), wie auf dem iPhone.
        if (!wide) WelcomeFilm(Modifier.align(Alignment.TopCenter).fillMaxWidth().fillMaxHeight(0.68f), calm = calm, dark = c.paper.luminance() < 0.5f)
        // Das S malt sich groß in einem Zug, mittig über dem Satz.
        Box(
            Modifier
                .align(if (wide) Alignment.CenterEnd else Alignment.TopCenter)
                .then(if (wide) Modifier.fillMaxWidth(0.4f).fillMaxHeight() else Modifier.fillMaxWidth().height((maxHeight - 345.dp).coerceAtLeast(120.dp))),
            contentAlignment = Alignment.Center,
        ) { LogoLoader(mark, once = true) }
        Column(
            modifier = Modifier
                .align(Alignment.BottomStart)
                .fillMaxWidth(if (wide) 0.6f else 1f)
                .heightIn(max = maxHeight)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = ScreenPadding)
                .padding(top = 24.dp, bottom = 6.dp),
        ) {
            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(11.dp),
                modifier = Modifier.clearAndSetSemantics { contentDescription = words; heading() },
            ) {
                words.split(' ').forEachIndexed { i, word ->
                    val shown by animateFloatAsState(if (stage >= 1) 1f else 0f, spring(0.8f, 110f, 0.001f), label = "wort")
                    val k = ((shown * 1.9f) - i * 0.22f).coerceIn(0f, 1f)
                    Text(
                        word,
                        style = MaterialTheme.typography.displayMedium.copy(fontSize = title, lineHeight = title * 1.04f),
                        color = c.ink,
                        maxLines = 1,
                        modifier = Modifier.graphicsLayer { alpha = k; translationY = (1 - k) * 34.dp.toPx() },
                    )
                }
            }
            val keys by animateFloatAsState(if (stage >= 3) 1f else 0f, spring(0.86f, 120f, 0.001f), label = "tasten")
            Column(
                Modifier.padding(top = 26.dp).graphicsLayer { alpha = keys; translationY = (1 - keys) * 44.dp.toPx() },
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                PrimaryButton(stringResource(R.string.login_title), onLogin)
                VSpace(12.dp)
                QuietButton(stringResource(R.string.demo_view), { demoError = null; demoSheet = true }, Modifier.fillMaxWidth().heightIn(min = 50.dp))
                Row(horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically) {
                    TextKey(stringResource(R.string.privacy), { Intents.openUrl(context, Intents.PRIVACY_URL) }, color = c.soft)
                    TextKey(stringResource(R.string.imprint), { Intents.openUrl(context, Intents.IMPRINT_URL) }, color = c.soft)
                }
            }
        }
    }

    if (demoSheet) {
        SchiftaSheet(onDismiss = { if (!demoBusy) demoSheet = false }, title = stringResource(R.string.demo_view)) {
            Text(stringResource(R.string.demo_text), style = MaterialTheme.typography.bodyLarge, color = c.soft)
            VSpace(20.dp)
            val start: (Boolean) -> Unit = { asWorker ->
                if (!demoBusy) {
                    demoBusy = true
                    demoError = null
                    scope.launch {
                        val error = vm.demoLogin(asWorker)
                        demoBusy = false
                        if (error != null) {
                            demoError = when (error) {
                                is UiText.Plain -> error.text
                                is UiText.Res -> context.getString(error.id)
                            }
                        }
                    }
                }
            }
            QuietButton(stringResource(R.string.demo_as_worker), { start(true) }, Modifier.fillMaxWidth(), enabled = !demoBusy)
            VSpace(10.dp)
            QuietButton(stringResource(R.string.demo_as_lead), { start(false) }, Modifier.fillMaxWidth(), enabled = !demoBusy)
            if (demoBusy) {
                VSpace(14.dp)
                Text(stringResource(R.string.loading), style = MaterialTheme.typography.bodyMedium, color = c.soft)
            }
            demoError?.let {
                VSpace(14.dp)
                Text(it, style = MaterialTheme.typography.bodyMedium, color = c.danger)
            }
        }
    }
}

@Composable
private fun LoginPage(vm: MainViewModel, onClose: () -> Unit) {
    val c = Schifta.colors
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var email by rememberSaveable { mutableStateOf("") }
    var code by rememberSaveable { mutableStateOf("") }
    var name by rememberSaveable { mutableStateOf("") }
    var codeSent by rememberSaveable { mutableStateOf(false) }
    var needName by rememberSaveable { mutableStateOf(false) }
    var busy by rememberSaveable { mutableStateOf(false) }
    var error by rememberSaveable { mutableStateOf<String?>(null) }
    var info by rememberSaveable { mutableStateOf<String?>(null) }

    fun text(t: UiText): String = when (t) {
        is UiText.Plain -> t.text
        is UiText.Res -> context.getString(t.id)
    }

    var google by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) { google = vm.googleAvailable() }
    val googleError by vm.googleError.collectAsState()

    val cleanEmail = email.trim().lowercase()
    val emailOk = cleanEmail.length in 5..254 && cleanEmail.contains("@") && cleanEmail.substringAfterLast("@").contains(".")

    val sendCode: () -> Unit = {
        if (emailOk && !busy && (!needName || name.isNotBlank())) {
            busy = true
            error = null
            info = null
            scope.launch {
                val failure = vm.requestCode(cleanEmail)
                busy = false
                if (failure == null) {
                    codeSent = true
                    code = ""
                    info = context.getString(R.string.code_sent, cleanEmail)
                } else {
                    error = text(failure)
                }
            }
        }
    }

    val verify: () -> Unit = {
        if (code.length == 6 && !busy) {
            busy = true
            error = null
            scope.launch {
                when (val result = vm.verifyCode(cleanEmail, code, name.trim().ifBlank { null })) {
                    MainViewModel.VerifyResult.Done -> Unit
                    is MainViewModel.VerifyResult.NeedName -> {
                        // Neues Konto: der Server braucht den Namen. Der Code ist damit verbraucht —
                        // wie im Web zurück zur E-Mail, Name dazu, neuer Code.
                        needName = true
                        codeSent = false
                        code = ""
                        info = null
                        error = context.getString(R.string.need_name)
                    }
                    is MainViewModel.VerifyResult.Failed -> error = text(result.message)
                }
                busy = false
            }
        }
    }

    Page(stringResource(R.string.login_title), onClose = onClose, modifier = Modifier.imePadding()) {
        if (!codeSent) {
            Text(stringResource(R.string.login_text), style = MaterialTheme.typography.bodyLarge, color = c.soft)
            VSpace(20.dp)
            SchiftaField(
                value = email,
                onValueChange = { email = it.take(254); error = null },
                label = stringResource(R.string.email),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email, imeAction = ImeAction.Send, autoCorrectEnabled = false),
                keyboardActions = KeyboardActions(onSend = { sendCode() }),
                enabled = !busy,
            )
            if (needName) {
                VSpace(12.dp)
                SchiftaField(
                    value = name,
                    onValueChange = { name = it.take(80) },
                    label = stringResource(R.string.your_name),
                    keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Words, imeAction = ImeAction.Send),
                    keyboardActions = KeyboardActions(onSend = { sendCode() }),
                    enabled = !busy,
                )
            }
            (error ?: googleError?.let { text(it) })?.let {
                VSpace(12.dp)
                Text(it, style = MaterialTheme.typography.bodyMedium, color = c.danger)
            }
            VSpace(20.dp)
            PrimaryButton(stringResource(R.string.send_code), sendCode, enabled = emailOk && (!needName || name.isNotBlank()), loading = busy)
            if (google) {
                VSpace(12.dp)
                QuietButton(stringResource(R.string.google_button), { GoogleLogin.start(context) }, Modifier.fillMaxWidth().heightIn(min = 50.dp), enabled = !busy)
            }
        } else {
            Text(info ?: stringResource(R.string.code_sent, cleanEmail), style = MaterialTheme.typography.bodyLarge, color = c.soft)
            VSpace(20.dp)
            SchiftaField(
                value = code,
                onValueChange = { v -> code = v.filter { it.isDigit() }.take(6); error = null },
                label = stringResource(R.string.code_label),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword, imeAction = ImeAction.Done),
                keyboardActions = KeyboardActions(onDone = { verify() }),
                enabled = !busy,
            )
            error?.let {
                VSpace(12.dp)
                Text(it, style = MaterialTheme.typography.bodyMedium, color = c.danger)
            }
            VSpace(20.dp)
            PrimaryButton(
                stringResource(R.string.sign_in),
                verify,
                enabled = code.length == 6,
                loading = busy,
            )
            VSpace(4.dp)
            TextKey(stringResource(R.string.resend_code), sendCode, Modifier.fillMaxWidth())
            TextKey(
                stringResource(R.string.other_email),
                { codeSent = false; code = ""; error = null; info = null },
                Modifier.fillMaxWidth(),
                color = c.soft,
            )
        }
        VSpace(20.dp)
        TextKey(
            stringResource(R.string.privacy),
            { Intents.openUrl(context, Intents.PRIVACY_URL) },
            Modifier.fillMaxWidth(),
            color = c.soft,
        )
    }
}
