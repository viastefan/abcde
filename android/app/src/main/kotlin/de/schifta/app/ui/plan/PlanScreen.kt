package de.schifta.app.ui.plan

import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import de.schifta.app.R
import de.schifta.app.core.Fmt
import de.schifta.app.ui.MainViewModel
import de.schifta.app.ui.components.EmptyState
import de.schifta.app.ui.components.ResourceList
import de.schifta.app.ui.components.SectionTitle
import de.schifta.app.ui.home.PlanCard
import de.schifta.app.ui.home.appLocale

/** Plan: meine kommenden Einsätze (GET /api/schedule), nach Tagen gruppiert. */
@Composable
fun PlanScreen(vm: MainViewModel) {
    val locale = appLocale()
    val today = Fmt.today()
    val todayKey = Fmt.dayKey(today)
    val todayWord = stringResource(R.string.today)
    val tomorrowWord = stringResource(R.string.tomorrow)

    ResourceList(vm.schedule, title = stringResource(R.string.plan_title)) { all ->
        val upcoming = all.filter { it.date >= todayKey }.sortedWith(compareBy({ it.date }, { it.startTime }))
        if (upcoming.isEmpty()) {
            item(key = "empty") {
                EmptyState(stringResource(R.string.plan_empty_title), text = stringResource(R.string.plan_empty_text), icon = R.drawable.i3d_kalender)
            }
        }
        upcoming.groupBy { it.date }.forEach { (day, entries) ->
            val date = Fmt.parseDay(day)
            val heading = when {
                date == null -> day
                date == today -> todayWord + ", " + Fmt.dayShort(date, locale)
                date == today.plusDays(1) -> tomorrowWord + ", " + Fmt.dayShort(date, locale)
                else -> Fmt.dayLong(date, locale)
            }
            item(key = "h-$day") { SectionTitle(heading, Modifier.padding(top = 12.dp, bottom = 2.dp)) }
            items(entries.size, key = { "p-" + entries[it].id + "-" + it }) { i -> PlanCard(entries[i]) }
        }
    }
}
