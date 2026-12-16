package de.schifta.app.ui.inbox

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import de.schifta.app.R
import de.schifta.app.core.AppNotification
import de.schifta.app.core.Fmt
import de.schifta.app.ui.MainViewModel
import de.schifta.app.ui.components.EmptyState
import de.schifta.app.ui.components.PrimaryButton
import de.schifta.app.ui.components.QuietButton
import de.schifta.app.ui.components.ResourceList
import de.schifta.app.ui.components.SchiftaSheet
import de.schifta.app.ui.components.SoftCard
import de.schifta.app.ui.components.StatusDot
import de.schifta.app.ui.components.TextKey
import de.schifta.app.ui.components.VSpace
import de.schifta.app.ui.home.appLocale
import de.schifta.app.ui.theme.Schifta
import de.schifta.app.ui.web.Area
import java.util.Locale

private fun stamp(iso: String, locale: Locale): String {
    val date = Fmt.localDate(iso) ?: return ""
    return if (date == Fmt.today()) Fmt.time(iso) else Fmt.dayShort(date, locale) + ", " + Fmt.time(iso)
}

/** Eingang: Hinweise der Firma (GET /api/notifications). Antippen öffnet und markiert als gelesen. */
@Composable
fun InboxScreen(vm: MainViewModel, isLead: Boolean, page: Boolean = false, onArea: (Area) -> Unit) {
    val locale = appLocale()
    val data by vm.inbox.data.collectAsStateWithLifecycle()
    var open by remember { mutableStateOf<AppNotification?>(null) }
    val unread = data?.unread ?: 0

    ResourceList(
        vm.inbox,
        title = if (page) null else stringResource(R.string.tab_inbox),
        statusBarInset = !page,
    ) { inbox ->
        // „Alle gelesen" erscheint nur, wenn es etwas zu tun gibt.
        if (unread > 0) item(key = "all") { TextKey(stringResource(R.string.mark_all_read), vm::markAllRead) }
        if (inbox.notifications.isEmpty()) {
            item(key = "empty") {
                EmptyState(stringResource(R.string.inbox_empty_title), text = stringResource(R.string.inbox_empty_text))
            }
        }
        items(inbox.notifications.size, key = { "n-" + inbox.notifications[it].id }) { i ->
            val n = inbox.notifications[i]
            NotificationRow(n, locale) {
                open = n
                vm.markRead(n)
            }
        }
    }

    open?.let { n ->
        SchiftaSheet(onDismiss = { open = null }, title = n.title) {
            Text(stamp(n.createdAt, locale), style = MaterialTheme.typography.bodyMedium, color = Schifta.colors.soft)
            VSpace(12.dp)
            Text(n.body, style = MaterialTheme.typography.bodyLarge, color = Schifta.colors.ink)
            VSpace(24.dp)
            Area.forNotification(n.kind, isLead)?.let { area ->
                PrimaryButton(stringResource(R.string.open_area, stringResource(area.title)), {
                    open = null
                    onArea(area)
                })
                VSpace(10.dp)
            }
            QuietButton(
                stringResource(R.string.archive),
                {
                    vm.archive(n)
                    open = null
                },
                Modifier.fillMaxWidth(),
            )
        }
    }
}

@Composable
private fun NotificationRow(n: AppNotification, locale: Locale, onClick: () -> Unit) {
    val c = Schifta.colors
    val unread = n.readAt == null
    SoftCard(onClick = onClick, padding = PaddingValues(horizontal = 20.dp, vertical = 16.dp)) {
        Row(verticalAlignment = Alignment.Top) {
            Column(Modifier.weight(1f)) {
                Text(
                    n.title,
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = if (unread) FontWeight.ExtraBold else FontWeight.SemiBold,
                    color = c.ink,
                )
                if (n.body.isNotBlank()) {
                    Text(n.body, style = MaterialTheme.typography.bodyMedium, color = c.soft, maxLines = 2, overflow = TextOverflow.Ellipsis)
                }
                Text(stamp(n.createdAt, locale), style = MaterialTheme.typography.bodySmall, color = c.soft, modifier = Modifier.padding(top = 4.dp))
            }
            if (unread) {
                Spacer(Modifier.width(12.dp))
                // Blau als kleiner Akzent: „neu".
                StatusDot(c.accent, Modifier.padding(top = 6.dp), size = 11.dp)
            }
        }
    }
}
