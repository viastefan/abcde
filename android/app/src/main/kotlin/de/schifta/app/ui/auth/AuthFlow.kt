package de.schifta.app.ui.auth

import androidx.activity.compose.BackHandler
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.runtime.LaunchedEffect
import de.schifta.app.core.GoogleLogin
import androidx.compose.runtime.remember
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.graphics.graphicsLayer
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
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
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
import androidx.compose.foundation.background
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.unit.sp
import androidx.compose.ui.text.font.FontWeight
import de.schifta.app.R
import de.schifta.app.ui.Intents
import de.schifta.app.ui.MainViewModel
import de.schifta.app.ui.UiText
import de.schifta.app.ui.components.Page
import de.schifta.app.ui.components.PrimaryButton
import de.schifta.app.ui.components.QuietButton
import de.schifta.app.ui.components.SchiftaField
import de.schifta.app.ui.components.SchiftaSheet
import de.schifta.app.ui.components.TextKey
import de.schifta.app.ui.components.VSpace
import de.schifta.app.ui.theme.Schifta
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

@Composable
private fun WelcomeScreen(vm: MainViewModel, onLogin: () -> Unit) {
    val c = Schifta.colors
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var demoSheet by rememberSaveable { mutableStateOf(false) }
    var demoBusy by rememberSaveable { mutableStateOf(false) }
    var demoError by rememberSaveable { mutableStateOf<String?>(null) }

    // Ganz ruhig wie auf dem iPhone (Stefan, 26.12.2026): klein das S, darunter zwei Zeilen, unten eine Taste.
    val calm = isCalm()
    var stage by rememberSaveable { mutableIntStateOf(if (calm) 3 else 0) }
    LaunchedEffect(Unit) {
        while (stage < 3) {
            delay(if (stage == 0) 120 else 140)
            stage++
        }
    }
    val hello = stringResource(R.string.welcome_hello)
    val claim = stringResource(R.string.welcome_claim)
    val dark = c.paper.luminance() < 0.5f

    Box(Modifier.fillMaxSize().background(c.paper).clipToBounds()) {
        // Nur ein Hauch Licht in den Markenfarben hinter der ruhigen Fläche.
        WelcomeFilm(Modifier.align(Alignment.TopCenter).fillMaxWidth().fillMaxHeight(0.68f).alpha(0.42f), calm = calm, dark = dark)
        BoxWithConstraints(Modifier.fillMaxSize().windowInsetsPadding(WindowInsets.safeDrawing)) {
        val high = maxHeight
        val top = if (maxWidth > high) high * 0.1f else high * 0.32f
        Column(
            Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .heightIn(min = high)
                .padding(horizontal = 24.dp),
            verticalArrangement = Arrangement.SpaceBetween,
        ) {
            Column(Modifier.padding(top = top)) {
                LogoLoader(30.dp, once = true)
                Column(
                    Modifier.padding(top = 22.dp).clearAndSetSemantics { contentDescription = "$hello. $claim"; heading() },
                    verticalArrangement = Arrangement.spacedBy(2.dp),
                ) {
                    listOf(hello to c.ink, claim to c.soft).forEachIndexed { i, (text, tone) ->
                        val k by animateFloatAsState(if (stage >= 1 + i) 1f else 0f, spring(0.86f, 110f, 0.001f), label = "zeile")
                        Text(
                            text,
                            style = MaterialTheme.typography.headlineMedium.copy(fontSize = 27.sp, lineHeight = 34.sp, fontWeight = FontWeight.Medium),
                            color = tone,
                            modifier = Modifier.graphicsLayer { alpha = k; translationY = (1 - k) * 16.dp.toPx() },
                        )
                    }
                }
            }
            val keys by animateFloatAsState(if (stage >= 3) 1f else 0f, spring(0.86f, 120f, 0.001f), label = "tasten")
            Column(
                Modifier.fillMaxWidth().padding(top = 32.dp, bottom = 6.dp).graphicsLayer { alpha = keys; translationY = (1 - keys) * 24.dp.toPx() },
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                PrimaryButton(stringResource(R.string.welcome_next), onLogin)
                TextKey(stringResource(R.string.demo_view), { demoError = null; demoSheet = true }, color = c.ink)
                LegalNote(Modifier.align(Alignment.Start).padding(top = 6.dp, bottom = 6.dp))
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

    var ready by remember { mutableStateOf(de.schifta.app.core.ProvidersResponse()) }
    LaunchedEffect(Unit) { ready = vm.providers() }
    // Im Testbau stehen beide Tasten immer da, im Store nur, was wirklich anmeldet.
    val google = ready.google || de.schifta.app.BuildConfig.DEBUG
    val apple = ready.apple || de.schifta.app.BuildConfig.DEBUG
    val googleError by vm.googleError.collectAsState()

    val cleanEmail = email.trim().lowercase()
    val emailOk = cleanEmail.length in 5..254 && cleanEmail.contains("@") && cleanEmail.substringAfterLast("@").contains(".")

    // Die zuletzt benutzte Adresse, wenn die getippte ihr fast gleicht: ein fehlender Buchstabe schickte den Code ins Leere
    // („Ich kriege hier keine Mails mehr", Stefan, 28.12.2026, 17:38).
    val lastMail = remember { context.getSharedPreferences("login", android.content.Context.MODE_PRIVATE).getString("mail", null).orEmpty() }
    val almost = if (lastMail.isNotEmpty() && cleanEmail.contains("@") && cleanEmail != lastMail && editDistance(cleanEmail, lastMail) in 1..2) lastMail else null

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
                    MainViewModel.VerifyResult.Done ->
                        context.getSharedPreferences("login", android.content.Context.MODE_PRIVATE).edit().putString("mail", cleanEmail).apply()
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
            Text(stringResource(R.string.login_text), style = MaterialTheme.typography.headlineSmall, color = c.soft)
            VSpace(20.dp)
            // Google links, Apple rechts daneben, flach und nur mit Zeichen (Stefan, 01.01.2027, 12:05).
            if (google || apple) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (google) ProviderKey(R.drawable.brand_google, stringResource(R.string.google_button), !busy, Modifier.weight(1f)) {
                        if (ready.google) GoogleLogin.start(context) else error = context.getString(R.string.google_soon)
                    }
                    if (apple) ProviderKey(R.drawable.brand_apple, stringResource(R.string.apple_button), !busy, Modifier.weight(1f), tinted = true) {
                        if (ready.apple) GoogleLogin.start(context, "apple") else error = context.getString(R.string.apple_soon)
                    }
                }
                VSpace(10.dp)
            }
            SchiftaField(
                value = email,
                onValueChange = { email = it.take(254); error = null },
                label = stringResource(R.string.email),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email, imeAction = ImeAction.Send, autoCorrectEnabled = false),
                keyboardActions = KeyboardActions(onSend = { sendCode() }),
                enabled = !busy,
            )
            if (almost != null) {
                VSpace(10.dp)
                TextKey(stringResource(R.string.did_you_mean, almost), { email = almost }, color = c.accent)
            }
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
        LegalNote()
    }
}

/** Flache Taste nur mit dem Zeichen des Anbieters. */
@Composable
private fun ProviderKey(mark: Int, label: String, enabled: Boolean, modifier: Modifier, tinted: Boolean = false, go: () -> Unit) {
    val c = Schifta.colors
    androidx.compose.material3.Surface(onClick = go, enabled = enabled, modifier = modifier.height(40.dp), shape = androidx.compose.foundation.shape.CircleShape, color = c.fill) {
        androidx.compose.foundation.layout.Box(contentAlignment = Alignment.Center) {
            androidx.compose.material3.Icon(androidx.compose.ui.res.painterResource(mark), label, Modifier.size(19.dp), tint = if (tinted) c.ink else androidx.compose.ui.graphics.Color.Unspecified)
        }
    }
}

/** Rechtliches als kleiner Absatz, linksbündig: leise geschrieben, nur die drei Verweise stehen in Tinte (Stefan, 27.12.2026). */
@Composable
private fun LegalNote(modifier: Modifier = Modifier) {
    val c = Schifta.colors
    val context = LocalContext.current
    val raw = stringResource(R.string.legal_note)
    val strong = androidx.compose.ui.text.TextLinkStyles(androidx.compose.ui.text.SpanStyle(color = c.ink, fontWeight = FontWeight.SemiBold))
    val text = androidx.compose.ui.text.buildAnnotatedString {
        var at = 0
        Regex("\\[([^\\]]+)]\\(([a-z]+)\\)").findAll(raw).forEach { m ->
            append(raw.substring(at, m.range.first))
            val url = when (m.groupValues[2]) {
                "agb" -> Intents.TERMS_URL
                "datenschutz" -> Intents.PRIVACY_URL
                else -> Intents.IMPRINT_URL
            }
            pushLink(androidx.compose.ui.text.LinkAnnotation.Clickable(m.groupValues[2], strong) { Intents.openUrl(context, url) })
            append(m.groupValues[1])
            pop()
            at = m.range.last + 1
        }
        append(raw.substring(at))
    }
    Text(text, modifier = modifier.widthIn(max = 330.dp), style = MaterialTheme.typography.bodySmall.copy(fontSize = 14.sp, lineHeight = 20.sp), color = c.faint)
}

/** Wie viele Zeichen man ändern müsste (Levenshtein); bricht bei deutlich anderer Länge früh ab. */
private fun editDistance(a: String, b: String): Int {
    if (kotlin.math.abs(a.length - b.length) > 2) return 9
    if (a.isEmpty() || b.isEmpty()) return maxOf(a.length, b.length)
    val row = IntArray(b.length + 1) { it }
    for (i in 1..a.length) {
        var prev = row[0]
        row[0] = i
        for (j in 1..b.length) {
            val keep = row[j]
            row[j] = minOf(row[j] + 1, row[j - 1] + 1, prev + if (a[i - 1] == b[j - 1]) 0 else 1)
            prev = keep
        }
    }
    return row[b.length]
}
