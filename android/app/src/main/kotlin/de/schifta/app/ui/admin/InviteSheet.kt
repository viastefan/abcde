package de.schifta.app.ui.admin

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import de.schifta.app.R
import de.schifta.app.core.InviteAnswer
import de.schifta.app.ui.Intents
import de.schifta.app.ui.MainViewModel
import de.schifta.app.ui.UiText
import de.schifta.app.ui.components.Pill
import de.schifta.app.ui.components.PrimaryButton
import de.schifta.app.ui.components.SchiftaField
import de.schifta.app.ui.components.SchiftaSheet
import de.schifta.app.ui.components.SectionTitle
import de.schifta.app.ui.components.TextKey
import de.schifta.app.ui.components.VSpace
import de.schifta.app.ui.components.text
import de.schifta.app.ui.theme.Schifta
import de.schifta.app.ui.theme.Spark
import de.schifta.app.ui.theme.cardGround
import de.schifta.app.ui.theme.painterResource
import de.schifta.app.ui.toUiText
import kotlinx.coroutines.launch

/**
 * Jemanden einladen, wie auf dem iPhone: per Mail oder ohne E-Mail mit einem Link zum Teilen. Admin-Zugang geht nur an eine
 * genaue Adresse, nie über einen offenen Link, und nur die Person, der die Firma gehört, darf ihn vergeben.
 */
@Composable
fun InviteSheet(vm: MainViewModel, onDismiss: () -> Unit) {
    val c = Schifta.colors
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val company by vm.company.data.collectAsStateWithLifecycle()
    var role by rememberSaveable { mutableStateOf("worker") }
    var name by rememberSaveable { mutableStateOf("") }
    var email by rememberSaveable { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var linking by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<UiText?>(null) }
    var result by remember { mutableStateOf<InviteAnswer?>(null) }

    val mail = email.trim().lowercase()
    val who = name.trim()
    val valid = Regex("^[^@\\s]+@[^@\\s]+\\.[^@\\s.]+$").matches(mail) && (role != "worker" || who.isNotEmpty())
    val roles = buildList {
        add("worker" to R.string.invite_worker)
        if (company?.isOwner == true) add("admin" to R.string.invite_admin)
        add("client" to R.string.role_client)
    }
    val send: () -> Unit = {
        if (valid && !busy) {
            busy = true
            error = null
            scope.launch {
                vm.invite(who, mail, role).onSuccess { result = it }.onFailure { error = it.toUiText() }
                busy = false
            }
        }
    }

    val sent = result
    if (sent != null) {
        val path = sent.invitePath ?: sent.path
        val byHand = sent.mailSent == false && path != null
        SchiftaSheet(onDismiss = onDismiss, title = stringResource(R.string.invite_sent)) {
            Text(
                if (byHand) stringResource(R.string.invite_no_mail) else stringResource(R.string.invite_mail_out, who.ifEmpty { mail }),
                style = MaterialTheme.typography.bodyLarge, color = c.soft, modifier = Modifier.padding(horizontal = 4.dp),
            )
            VSpace(22.dp)
            if (byHand && path != null) PrimaryButton(stringResource(R.string.invite_share), { Intents.shareText(context, vm.webAddress(path)) })
            else PrimaryButton(stringResource(R.string.invite_done), onDismiss)
            TextKey(stringResource(R.string.invite_more), {
                result = null
                name = ""
                email = ""
            }, Modifier.fillMaxWidth(), color = c.soft)
        }
        return
    }

    SchiftaSheet(onDismiss = { if (!busy) onDismiss() }, title = stringResource(R.string.invite_title)) {
        Text(
            stringResource(when (role) { "admin" -> R.string.invite_admin_text; "client" -> R.string.invite_client_text; else -> R.string.invite_worker_text }),
            style = MaterialTheme.typography.bodyMedium, color = c.soft, modifier = Modifier.padding(horizontal = 4.dp),
        )
        VSpace(16.dp)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            roles.forEach { (key, label) -> Pill(stringResource(label), selected = role == key, onClick = { role = key }) }
        }
        VSpace(16.dp)
        if (role == "worker") {
            SchiftaField(name, { name = it.take(80) }, stringResource(R.string.invite_name), keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Words, imeAction = ImeAction.Next))
            VSpace(10.dp)
        }
        SchiftaField(
            email, { email = it.take(254); error = null }, stringResource(R.string.email),
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email, autoCorrectEnabled = false, imeAction = ImeAction.Send),
            keyboardActions = KeyboardActions(onSend = { send() }),
        )
        error?.let { Text(it.text(), style = MaterialTheme.typography.bodyMedium, color = c.danger, modifier = Modifier.padding(start = 6.dp, end = 6.dp, top = 10.dp)) }
        VSpace(18.dp)
        PrimaryButton(stringResource(R.string.invite_send), { send() }, enabled = valid, loading = busy)
        if (role != "admin") {
            SectionTitle(stringResource(R.string.invite_without), Modifier.padding(top = 24.dp, bottom = 10.dp))
            Row(
                Modifier.fillMaxWidth().cardGround(RoundedCornerShape(22.dp)).clickable(enabled = !linking, role = Role.Button) {
                    linking = true
                    error = null
                    scope.launch {
                        vm.inviteLink(role).onSuccess { Intents.shareText(context, it) }.onFailure { error = it.toUiText() }
                        linking = false
                    }
                }.heightIn(min = 66.dp).padding(horizontal = 18.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Icon(painterResource(R.drawable.ic_link), contentDescription = null, tint = Spark.BLUE.color, modifier = Modifier.size(22.dp))
                Spacer(Modifier.width(16.dp))
                Column(Modifier.weight(1f)) {
                    Text(stringResource(R.string.invite_share), style = MaterialTheme.typography.titleMedium, color = c.ink)
                    Text(stringResource(R.string.invite_share_hint), style = MaterialTheme.typography.bodyMedium, color = c.soft)
                }
                if (linking) CircularProgressIndicator(Modifier.size(22.dp), color = c.soft, strokeWidth = 2.5.dp)
            }
        }
    }
}
