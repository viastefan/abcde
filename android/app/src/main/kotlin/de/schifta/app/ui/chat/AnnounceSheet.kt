package de.schifta.app.ui.chat

import android.content.Intent
import android.speech.RecognizerIntent
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import de.schifta.app.R
import de.schifta.app.core.AnnDraft
import de.schifta.app.core.AnnMate
import de.schifta.app.core.AnnSite
import de.schifta.app.core.Fmt
import de.schifta.app.ui.MainViewModel
import de.schifta.app.ui.UiText
import de.schifta.app.ui.components.AvenIris
import de.schifta.app.ui.components.Pill
import de.schifta.app.ui.components.PrimaryButton
import de.schifta.app.ui.components.SchiftaField
import de.schifta.app.ui.components.SchiftaSheet
import de.schifta.app.ui.components.SectionTitle
import de.schifta.app.ui.components.VSpace
import de.schifta.app.ui.home.appLocale
import de.schifta.app.ui.theme.Schifta
import de.schifta.app.ui.theme.painterResource
import kotlinx.coroutines.launch
import java.time.DayOfWeek
import java.time.ZoneId
import java.time.temporal.TemporalAdjusters

private enum class To(val label: Int) { ALL(R.string.ann_to_all), SITES(R.string.ann_to_sites), PEOPLE(R.string.ann_to_people) }

/**
 * Neue Ansage wie auf dem iPhone (Stefan, 26.12.2026, 13:31): oben sagt man es Nello, darunter Überschrift und Text, wer sie bekommt,
 * was man antworten kann und wann sie rausgeht. Verschickt wird erst mit der Taste.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun AnnounceSheet(vm: MainViewModel, sites: List<AnnSite>, people: List<AnnMate>, onDismiss: () -> Unit) {
    val c = Schifta.colors
    val scope = rememberCoroutineScope()
    val locale = appLocale()
    var told by rememberSaveable { mutableStateOf("") }
    var asking by remember { mutableStateOf(false) }
    var sending by remember { mutableStateOf(false) }
    var to by rememberSaveable { mutableStateOf(To.ALL) }
    var d by remember { mutableStateOf(AnnDraft()) }
    val yes = listOf(stringResource(R.string.ann_yes), stringResource(R.string.ann_no))
    val can = listOf(stringResource(R.string.ann_can), stringResource(R.string.ann_cannot))

    fun ask(text: String) {
        if (asking || text.isBlank()) return
        asking = true
        scope.launch {
            vm.draftAnnouncement(text.trim())?.let {
                d = it
                to = if (it.sites.isNotEmpty()) To.SITES else if (it.people.isNotEmpty()) To.PEOPLE else To.ALL
                told = ""
            }
            asking = false
        }
    }
    val speech = rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) { res ->
        res.data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)?.firstOrNull()?.let {
            told = it
            ask(it)
        }
    }

    SchiftaSheet(onDismiss = onDismiss, title = stringResource(R.string.ann_new)) {
        // Nello: tippen oder sprechen, er schreibt die Ansage. Die eine blaue Taste des Blatts ist „Senden" unten.
        Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(26.dp)).background(c.fill).padding(start = 14.dp, end = 10.dp, top = 6.dp, bottom = 6.dp), verticalAlignment = Alignment.CenterVertically) {
            AvenIris(38.dp)
            SchiftaField(
                value = told, onValueChange = { told = it.take(1500) }, label = stringResource(R.string.ann_tell), modifier = Modifier.weight(1f), singleLine = false, minLines = 1, enabled = !asking,
                keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences),
            )
            val ready = told.isNotBlank()
            val label = stringResource(if (ready) R.string.ann_write_it else R.string.aven_speak)
            Box(
                Modifier.size(48.dp).clip(CircleShape).background(c.card).clickable(enabled = !asking, role = Role.Button) {
                    if (ready) ask(told)
                    else runCatching {
                        speech.launch(
                            Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                                .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                                .putExtra(RecognizerIntent.EXTRA_LANGUAGE, locale.toLanguageTag()),
                        )
                    }.onFailure { vm.say(UiText.Res(R.string.aven_no_speech)) }
                }.semantics { contentDescription = label },
                contentAlignment = Alignment.Center,
            ) {
                if (asking) CircularProgressIndicator(color = c.ink, strokeWidth = 2.5.dp, modifier = Modifier.size(22.dp))
                else if (ready) Text(stringResource(R.string.ann_ok), style = MaterialTheme.typography.titleSmall, color = c.ink)
                else Icon(painterResource(R.drawable.ic_mic), contentDescription = null, tint = c.ink, modifier = Modifier.size(22.dp))
            }
        }
        VSpace(14.dp)
        SchiftaField(d.title, { d = d.copy(title = it.take(80)) }, stringResource(R.string.ann_headline), keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences))
        VSpace(8.dp)
        SchiftaField(d.body, { d = d.copy(body = it.take(2000)) }, stringResource(R.string.ann_body), singleLine = false, keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences))

        Part(R.string.ann_to) {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                To.entries.filter { it == To.ALL || (it == To.SITES && sites.isNotEmpty()) || (it == To.PEOPLE && people.isNotEmpty()) }.forEach { t -> Pill(stringResource(t.label), to == t, { to = t }) }
            }
            if (to == To.ALL) Text(pluralStringResource(R.plurals.ann_people, people.size, people.size), style = MaterialTheme.typography.bodyMedium, color = c.soft, modifier = Modifier.padding(top = 8.dp))
            else FlowRow(Modifier.padding(top = 10.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (to == To.SITES) sites.forEach { s -> Pill(s.name, s.name in d.sites, { d = d.copy(sites = if (s.name in d.sites) d.sites - s.name else d.sites + s.name) }) }
                else people.forEach { p -> Pill(p.name.substringBefore(' '), p.email in d.people, { d = d.copy(people = if (p.email in d.people) d.people - p.email else d.people + p.email) }) }
            }
        }
        Part(R.string.ann_answers) {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Pill(stringResource(R.string.ann_only_read), d.options.isEmpty(), { d = d.copy(options = emptyList()) })
                (listOf(yes, can) + listOf(d.options).filter { it.isNotEmpty() && it != yes && it != can }).forEach { o -> Pill(o.joinToString(" / "), d.options == o, { d = d.copy(options = o) }) }
            }
        }
        Part(R.string.ann_when) {
            val zone = ZoneId.systemDefault()
            val tomorrow = Fmt.today().plusDays(1).atTime(7, 0).atZone(zone).toInstant().toString()
            val monday = Fmt.today().with(TemporalAdjusters.next(DayOfWeek.MONDAY)).atTime(7, 0).atZone(zone).toInstant().toString()
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Pill(stringResource(R.string.ann_now), d.publishAt == null, { d = d.copy(publishAt = null) })
                Pill(stringResource(R.string.ann_tomorrow), d.publishAt == tomorrow, { d = d.copy(publishAt = tomorrow) })
                if (monday != tomorrow) Pill(stringResource(R.string.ann_monday), d.publishAt == monday, { d = d.copy(publishAt = monday) })
                d.publishAt?.takeIf { it != tomorrow && it != monday }?.let { at -> Pill((Fmt.localDate(at)?.let { x -> Fmt.dayShort(x, locale) + ", " } ?: "") + Fmt.time(at), true, {}) }
            }
        }
        VSpace(18.dp)
        Row(
            Modifier.fillMaxWidth().clip(RoundedCornerShape(22.dp)).background(c.fill).clickable(role = Role.Checkbox) { d = d.copy(important = !d.important) }.padding(horizontal = 18.dp, vertical = 12.dp).heightIn(min = 44.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(Modifier.weight(1f)) {
                Text(stringResource(R.string.ann_important), style = MaterialTheme.typography.titleMedium, color = c.ink)
                Text(stringResource(R.string.ann_important_text), style = MaterialTheme.typography.bodyMedium, color = c.soft, maxLines = 2, overflow = TextOverflow.Ellipsis)
            }
            Spacer(Modifier.width(12.dp))
            androidx.compose.material3.Switch(checked = d.important, onCheckedChange = { d = d.copy(important = it) })
        }
        VSpace(20.dp)
        val out = d.copy(sites = if (to == To.SITES) d.sites else emptyList(), people = if (to == To.PEOPLE) d.people else emptyList())
        val complete = d.body.isNotBlank() && (to != To.SITES || d.sites.isNotEmpty()) && (to != To.PEOPLE || d.people.isNotEmpty())
        PrimaryButton(stringResource(if (d.publishAt == null) R.string.send else R.string.ann_plan), {
            if (!sending) {
                sending = true
                scope.launch {
                    // Klappt es nicht, bleibt alles stehen.
                    if (vm.sendAnnouncement(out)) onDismiss()
                    sending = false
                }
            }
        }, enabled = complete && !sending)
    }
}

@Composable
private fun Part(title: Int, content: @Composable ColumnScope.() -> Unit) {
    SectionTitle(stringResource(title), Modifier.padding(top = 20.dp, bottom = 10.dp))
    Column(content = content)
}
