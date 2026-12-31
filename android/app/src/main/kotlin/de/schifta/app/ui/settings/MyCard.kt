package de.schifta.app.ui.settings

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import de.schifta.app.R
import de.schifta.app.core.ProfileResponse
import de.schifta.app.ui.MainViewModel
import de.schifta.app.ui.avatar.FaceSheet
import de.schifta.app.ui.components.ProfileCard
import de.schifta.app.ui.components.ProfileEdit
import de.schifta.app.ui.components.QuietButton
import de.schifta.app.ui.components.SchiftaSheet
import de.schifta.app.ui.components.VSpace

/**
 * „Meine Karte": der Ausweis mit Archiv, darunter wie andere einen sehen und das Bearbeiten. Geht aus „Mehr" auf und überall,
 * wo man auf das eigene Bild tippt (Stefan, 30.12.2026, 03:16).
 */
@Composable
fun MyCardSheet(vm: MainViewModel, profile: ProfileResponse, onDismiss: () -> Unit) {
    val me = profile.me ?: return
    val firm by vm.company.data.collectAsStateWithLifecycle()
    val tarif = firm?.company?.takeIf { !me.isClient }?.let { it.meinTarif ?: "free" }
    val role = stringResource(if (me.isClient) R.string.role_client else if (firm?.isOwner == true) R.string.role_owner else if (me.isLead) R.string.role_lead else R.string.role_worker)
    val house = profile.company?.name?.takeIf { it.isNotBlank() }
    val name = me.name.ifBlank { me.email }
    var preview by rememberSaveable { mutableStateOf(false) }
    var facing by remember { mutableStateOf(false) }
    // Hinten steht schon eine blaue Taste („Einschalten"): dann ist „Bild ändern" grau, nie zwei blaue auf einem Blatt.
    var turned by rememberSaveable { mutableStateOf(false) }
    if (facing) FaceSheet(vm, name, me.avatarUrl, lead = me.isLead, email = me.email, onDismiss = { facing = false })
    SchiftaSheet(onDismiss = onDismiss, title = stringResource(R.string.pk_mine)) {
        IdentityCard(vm, name, role, house, tarif, me.avatarUrl, email = me.email, turned = turned, onTurned = { turned = it }) { facing = true }
        VSpace(12.dp)
        QuietButton(stringResource(R.string.preview), { preview = !preview }, Modifier.fillMaxWidth())
        AnimatedVisibility(preview) {
            Column {
                VSpace(12.dp)
                ProfileCard(vm, null, name, photo = me.avatarUrl)
            }
        }
        VSpace(12.dp)
        ProfileEdit(vm, me.name, me.about, quiet = turned) { facing = true }
    }
}
