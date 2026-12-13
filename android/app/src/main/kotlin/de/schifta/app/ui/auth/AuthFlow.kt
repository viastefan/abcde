package de.schifta.app.ui.auth

import androidx.activity.compose.BackHandler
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
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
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

    BoxWithConstraints(Modifier.fillMaxSize().windowInsetsPadding(WindowInsets.safeDrawing)) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .heightIn(min = maxHeight)
                .padding(horizontal = ScreenPadding, vertical = 24.dp),
            verticalArrangement = Arrangement.SpaceBetween,
        ) {
            Column(Modifier.padding(top = 72.dp)) {
                Text(
                    stringResource(R.string.app_name),
                    style = MaterialTheme.typography.displayMedium,
                    color = c.accent,
                    modifier = Modifier.semantics { heading() },
                )
                VSpace(12.dp)
                Text(stringResource(R.string.welcome_title), style = MaterialTheme.typography.headlineMedium, color = c.ink)
                VSpace(12.dp)
                Text(stringResource(R.string.welcome_text), style = MaterialTheme.typography.bodyLarge, color = c.soft)
            }
            Column(Modifier.padding(top = 32.dp)) {
                PrimaryButton(stringResource(R.string.login_with_email), onLogin)
                VSpace(4.dp)
                TextKey(stringResource(R.string.demo_view), { demoError = null; demoSheet = true }, Modifier.fillMaxWidth())
                VSpace(8.dp)
                Text(
                    stringResource(R.string.welcome_privacy_note),
                    style = MaterialTheme.typography.bodySmall,
                    color = c.soft,
                    textAlign = TextAlign.Center,
                    modifier = Modifier.fillMaxWidth(),
                )
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically) {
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
            error?.let {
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
        TextKey(
            stringResource(R.string.privacy),
            { Intents.openUrl(context, Intents.PRIVACY_URL) },
            Modifier.fillMaxWidth(),
            color = c.soft,
        )
    }
}
