package de.schifta.app.ui.aven

import androidx.annotation.DrawableRes
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import de.schifta.app.R
import de.schifta.app.core.Fmt
import de.schifta.app.core.ServerClock
import de.schifta.app.ui.MainViewModel
import de.schifta.app.ui.components.Avatar
import de.schifta.app.ui.components.NameLine
import de.schifta.app.ui.components.SectionTitle
import de.schifta.app.ui.components.VSpace
import de.schifta.app.ui.home.appLocale
import de.schifta.app.ui.theme.Schifta
import de.schifta.app.ui.theme.cardGround
import de.schifta.app.ui.theme.painterResource

private class Sight(val face: Pair<String, String>?, @param:DrawableRes val icon: Int, val title: String, val text: String, val time: String, val key: String, val wish: String, val alarm: Boolean = false)

/**
 * Was Nello gerade sieht: höchstens drei Dinge, die heute zählen, jedes mit einem Tipp zu erledigen (wie `NelloSees.swift`, Stefan,
 * 31.12.2026, 12:04). Liest nur, was die App schon geladen hat, fragt also nichts zusätzlich ab. Ohne etwas Dringendes steht hier nichts.
 */
@Composable
fun NelloSees(vm: MainViewModel, isLead: Boolean, onAsk: (String) -> Unit) {
    val c = Schifta.colors
    val locale = appLocale()
    val missing by vm.ausfall.data.collectAsStateWithLifecycle()
    val schedule by vm.schedule.data.collectAsStateWithLifecycle()
    val tasks by vm.tasks.data.collectAsStateWithLifecycle()
    val company by vm.company.data.collectAsStateWithLifecycle()
    val today = Fmt.dayKey(Fmt.today())
    val sights = buildList {
        if (isLead) {
            missing?.takeIf { it.lead }?.items.orEmpty().filter { it.open && it.date >= today && (it.missing || it.said) }.take(3).forEach { i ->
                val day = if (i.date == today) stringResource(R.string.today) else Fmt.parseDay(i.date)?.let { Fmt.dayShort(it, locale) }.orEmpty()
                val span = listOfNotNull(i.startTime, i.endTime?.takeIf { it.isNotBlank() }).joinToString("–")
                add(
                    Sight(
                        i.name to i.email, 0, stringResource(if (i.missing) R.string.au_is_missing else R.string.nello_see_cant, i.first), i.site, "$day, ${i.startTime}",
                        // Der Tag muss mit in den Satz, sonst sucht Nello für heute.
                        stringResource(R.string.au_cover), stringResource(R.string.nello_see_cover_ask, i.name, i.site, if (i.date == today) day.lowercase(locale) else day, span), alarm = i.missing,
                    ),
                )
            }
        } else {
            val now = Fmt.time(java.time.Instant.ofEpochMilli(ServerClock.now()).toString())
            schedule.orEmpty().filter { it.date == today && it.startTime > now }.minByOrNull { it.startTime }?.let { e ->
                add(Sight(null, R.drawable.ic_clock, e.place, stringResource(R.string.nello_see_at, e.startTime), "", stringResource(R.string.tab_tasks), stringResource(R.string.aven_idea_todo)))
            }
        }
        val late = tasks.orEmpty().count { it.completedAt == null && !it.isComplete && it.date.isNotEmpty() && it.date < today }
        if (late > 0) add(
            Sight(
                null, R.drawable.ic_tasks, if (late == 1) stringResource(R.string.nello_see_late_one) else stringResource(R.string.nello_see_late, late), stringResource(R.string.nello_see_which), "",
                stringResource(R.string.nello_see_show), stringResource(R.string.nello_idea_late),
            ),
        )
    }.take(3)
    if (sights.isEmpty()) return
    val faces = company?.members.orEmpty().associate { it.email.lowercase() to it.avatarUrl }
    Column(Modifier.fillMaxWidth().padding(bottom = 22.dp)) {
        SectionTitle(stringResource(R.string.nello_see_title))
        VSpace(12.dp)
        Column(Modifier.fillMaxWidth().cardGround(RoundedCornerShape(26.dp)).padding(6.dp)) {
            sights.forEach { s ->
                Row(
                    Modifier.fillMaxWidth().clip(RoundedCornerShape(20.dp)).clickable(role = Role.Button) { onAsk(s.wish) }.heightIn(min = 62.dp).padding(horizontal = 8.dp, vertical = 9.dp),
                    verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    if (s.face != null) Avatar(s.face.first, size = 42.dp, photo = faces[s.face.second.lowercase()], email = s.face.second)
                    else Box(Modifier.size(42.dp).clip(CircleShape).background(c.fill), contentAlignment = Alignment.Center) { Icon(painterResource(s.icon), contentDescription = null, tint = c.ink, modifier = Modifier.size(20.dp)) }
                    Column(Modifier.weight(1f)) {
                        NameLine(s.title, MaterialTheme.typography.titleMedium, if (s.alarm) c.danger else c.ink)
                        NameLine(s.text, MaterialTheme.typography.bodyMedium, c.soft)
                        if (s.time.isNotEmpty()) Text(s.time, style = MaterialTheme.typography.bodyMedium, color = c.soft, maxLines = 1)
                    }
                    Box(Modifier.clip(CircleShape).background(c.buttonBg.copy(alpha = 0.16f)).heightIn(min = 36.dp).padding(horizontal = 13.dp), contentAlignment = Alignment.Center) {
                        Text(s.key, style = MaterialTheme.typography.titleSmall, color = c.ink, maxLines = 1)
                    }
                }
            }
        }
    }
}
