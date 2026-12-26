package de.schifta.app.ui.inbox

import androidx.compose.foundation.layout.Box
import androidx.compose.ui.graphics.Color
import androidx.compose.material3.Icon
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.foundation.layout.offset
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.material3.AlertDialog
import androidx.compose.foundation.background
import androidx.compose.foundation.shape.CircleShape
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
import de.schifta.app.ui.components.CountBadge
import de.schifta.app.ui.components.StatusDot
import de.schifta.app.ui.components.TextKey
import de.schifta.app.ui.components.VSpace
import de.schifta.app.ui.home.appLocale
import de.schifta.app.ui.theme.SunkGround
import de.schifta.app.ui.theme.SunkMark
import de.schifta.app.ui.theme.PageTone
import de.schifta.app.ui.theme.Schifta
import de.schifta.app.ui.theme.painterResource
import de.schifta.app.ui.theme.toneTile
import de.schifta.app.ui.web.Area
import java.util.Locale

private fun stamp(iso: String, locale: Locale): String {
    val date = Fmt.localDate(iso) ?: return ""
    return if (date == Fmt.today()) Fmt.time(iso) else Fmt.dayShort(date, locale) + ", " + Fmt.time(iso)
}

/** Mehrere Nachrichten aus demselben Gespräch an einem Tag sind eine Zeile, wie `InboxPack` auf dem iPhone. Die neueste steht vorn. */
private fun packs(list: List<AppNotification>): List<List<AppNotification>> =
    list.groupBy { n -> if (n.kind == "chat.message") n.title + "|" + n.createdAt.let { Fmt.localDate(it) } else n.id }.values.toList()

/** Eingang: Hinweise der Firma (GET /api/notifications). Antippen öffnet und markiert als gelesen. */
@Composable
fun InboxScreen(vm: MainViewModel, isLead: Boolean, page: Boolean = false, onArea: (Area) -> Unit) {
    val locale = appLocale()
    val data by vm.inbox.data.collectAsStateWithLifecycle()
    var open by remember { mutableStateOf<List<AppNotification>?>(null) }
    val unread = data?.unread ?: 0
    var asking by remember { mutableStateOf(false) }

    ResourceList(
        vm.inbox,
        title = if (page) null else stringResource(R.string.tab_inbox),
        statusBarInset = !page,
    ) { inbox ->
        if (inbox.notifications.isNotEmpty()) item(key = "head") { InboxHead(unread) }
        // „Alle gelesen" erscheint nur, wenn es etwas zu tun gibt.
        if (unread > 0) item(key = "all") { TextKey(stringResource(R.string.mark_all_read), { asking = true }) }
        if (inbox.notifications.isEmpty()) {
            item(key = "empty") {
                EmptyState(stringResource(R.string.inbox_empty_title), text = stringResource(R.string.inbox_empty_text))
            }
        }
        val rows = packs(inbox.notifications)
        items(rows.size, key = { "n-" + rows[it].first().id }) { i ->
            val pack = rows[i]
            NotificationRow(pack, locale) {
                open = pack
                vm.markRead(pack)
            }
        }
    }

    if (asking) {
        val c = Schifta.colors
        AlertDialog(
            onDismissRequest = { asking = false },
            containerColor = c.card,
            title = { Text(stringResource(R.string.inbox_ask_all), color = c.ink) },
            text = { Text(pluralStringResource(R.plurals.inbox_ask_text, unread, unread), color = c.soft) },
            confirmButton = {
                TextKey(stringResource(R.string.mark_all_read), {
                    vm.markAllRead()
                    asking = false
                }, color = c.accent)
            },
            dismissButton = { TextKey(stringResource(R.string.cancel), { asking = false }) },
        )
    }

    open?.let { pack ->
        val n = pack.first()
        SchiftaSheet(onDismiss = { open = null }, title = n.title) {
            // Älteste zuerst, wie im Gespräch.
            pack.reversed().forEachIndexed { i, x ->
                if (i > 0) VSpace(16.dp)
                Text(stamp(x.createdAt, locale), style = MaterialTheme.typography.bodyMedium, color = Schifta.colors.soft)
                VSpace(if (pack.size > 1) 2.dp else 12.dp)
                Text(x.body, style = MaterialTheme.typography.bodyLarge, color = Schifta.colors.ink)
            }
            VSpace(24.dp)
            Area.forNotification(n.kind, isLead)?.let { area ->
                PrimaryButton(stringResource(R.string.open_area, stringResource(area.title)), {
                    open = null
                    onArea(area)
                })
                VSpace(10.dp)
            }
            QuietButton(
                stringResource(if (n.level == null) R.string.mark_important else R.string.mark_normal),
                {
                    vm.markImportant(pack, n.level == null)
                    open = null
                },
                Modifier.fillMaxWidth(),
            )
            VSpace(10.dp)
            QuietButton(
                stringResource(R.string.archive),
                {
                    vm.archive(pack)
                    open = null
                },
                Modifier.fillMaxWidth(),
            )
        }
    }
}

@Composable
private fun NotificationRow(pack: List<AppNotification>, locale: Locale, onClick: () -> Unit) {
    val c = Schifta.colors
    val n = pack.first()
    val fresh = pack.count { it.readAt == null }
    val unread = fresh > 0
    SoftCard(onClick = onClick, padding = PaddingValues(16.dp)) {
        Row(verticalAlignment = Alignment.Top) {
            val (icon, tone) = face(n.kind)
            Box(Modifier.size(44.dp).alpha(if (unread) 1f else 0.55f).toneTile(tone, RoundedCornerShape(14.dp)), contentAlignment = Alignment.Center) {
                Icon(painterResource(icon), contentDescription = null, tint = Color.White, modifier = Modifier.size(24.dp))
            }
            Spacer(Modifier.width(14.dp))
            Column(Modifier.weight(1f)) {
                n.level?.let { LevelTag(it) }
                Text(n.title, style = MaterialTheme.typography.titleMedium, color = c.ink, maxLines = 2, overflow = TextOverflow.Ellipsis)
                if (n.body.isNotBlank()) Text(n.body, style = MaterialTheme.typography.bodyMedium, color = c.soft, maxLines = 3, overflow = TextOverflow.Ellipsis)
                Text(stamp(n.createdAt, locale), style = MaterialTheme.typography.bodySmall, color = c.faint, modifier = Modifier.padding(top = 3.dp))
            }
            if (unread) {
                Spacer(Modifier.width(12.dp))
                // Mehrere ungelesene: die Anzahl statt des Punkts (Stefan, 26.12.2026, 21:43).
                if (fresh > 1) CountBadge(fresh, Modifier.padding(top = 2.dp)) else StatusDot(c.accent, Modifier.padding(top = 6.dp), size = 10.dp)
            }
        }
    }
}

/** „Dringend" oder „Wichtig" über der Nachricht (Stefan, 26.12.2026, 17:13). */
@Composable
private fun LevelTag(level: String) {
    val hot = level == "dringend"
    val tone = if (hot) Schifta.colors.danger else Color(0xFFD9622B)
    Text(
        stringResource(if (hot) R.string.level_urgent else R.string.level_important), style = MaterialTheme.typography.labelLarge, color = tone, maxLines = 1,
        modifier = Modifier.padding(bottom = 5.dp).clip(CircleShape).background(tone.copy(alpha = 0.13f)).padding(horizontal = 10.dp, vertical = 3.dp),
    )
}

/** Zeichen und Farbe je Art, damit man auf einen Blick sieht, worum es geht (wie InboxView.swift). */
private fun face(kind: String?): Pair<Int, Color> {
    val k = kind.orEmpty()
    return when {
        k.startsWith("chat") -> R.drawable.i3d_chat to PageTone.messages
        k == "invite" -> R.drawable.i3d_team to PageTone.live
        k.startsWith("swap") || k.startsWith("plan") || k in setOf("assignment", "cover.assigned", "shift.request", "shift.decision") -> R.drawable.i3d_kalender to PageTone.messages
        k.startsWith("shift") || k.startsWith("time") || k.startsWith("correction") -> R.drawable.i3d_uhr to PageTone.keys
        k.startsWith("absence") -> R.drawable.i3d_sanduhr to PageTone.keys
        k.startsWith("material") -> R.drawable.i3d_objekte to PageTone.live
        k == "task.done" || k == "task.review" -> R.drawable.i3d_aufgaben to PageTone.points
        k == "wage.paid" -> R.drawable.i3d_geld to PageTone.money
        k.startsWith("contract") || k == "agreement" -> R.drawable.i3d_vertrag to PageTone.contracts
        else -> R.drawable.i3d_glocke to PageTone.slate
    }
}

/** Kopf, weiß in die Seite eingelassen: wie viele neue es gibt, daneben das Zeichen in seiner Farbe geprägt. */
@Composable
private fun InboxHead(unread: Int) {
    val c = Schifta.colors
    val tone = if (unread > 0) PageTone.messages else PageTone.slate
    Box(Modifier.fillMaxWidth().clip(RoundedCornerShape(26.dp))) {
        SunkGround(Modifier.matchParentSize(), tone)
        SunkMark(R.drawable.i3d_chat, tone, Modifier.align(Alignment.CenterEnd).padding(end = 20.dp).size(56.dp))
        Column(Modifier.padding(start = 20.dp, end = 84.dp, top = 20.dp, bottom = 20.dp)) {
            Text(
                if (unread == 0) stringResource(R.string.inbox_all_read) else pluralStringResource(R.plurals.inbox_new, unread, unread),
                style = MaterialTheme.typography.headlineMedium, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis,
            )
            Text(stringResource(if (unread == 0) R.string.inbox_up_to_date else R.string.inbox_tap_hint), style = MaterialTheme.typography.bodyLarge, color = c.soft)
        }
    }
}
