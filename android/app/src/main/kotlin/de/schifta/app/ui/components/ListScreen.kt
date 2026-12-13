package de.schifta.app.ui.components

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import de.schifta.app.R
import de.schifta.app.ui.Resource
import de.schifta.app.ui.UiText
import de.schifta.app.ui.theme.Schifta

@Composable
fun UiText.text(): String = when (this) {
    is UiText.Plain -> text
    is UiText.Res -> stringResource(id)
}

/**
 * Gerüst einer Listen-Ansicht (Tab oder Seite): Titel, Ziehen zum Neuladen,
 * erst der letzte Stand, dann frisch. Lade- und Fehlerzustand sind schon dabei;
 * `content` bekommt nur noch echte Daten.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun <T> ResourceList(
    resource: Resource<T>,
    title: String?,
    modifier: Modifier = Modifier,
    statusBarInset: Boolean = true,
    action: (@Composable () -> Unit)? = null,
    onRefresh: (() -> Unit)? = null,
    content: LazyListScope.(T) -> Unit,
) {
    val c = Schifta.colors
    val data by resource.data.collectAsStateWithLifecycle()
    val loading by resource.loading.collectAsStateWithLifecycle()
    val error by resource.error.collectAsStateWithLifecycle()
    var pulled by remember { mutableStateOf(false) }
    LaunchedEffect(loading) { if (!loading) pulled = false }

    val reload = onRefresh ?: { resource.refresh() }
    LifecycleResumeEffect(resource) {
        reload()
        onPauseOrDispose { }
    }

    PullToRefreshBox(
        isRefreshing = pulled && loading,
        onRefresh = {
            pulled = true
            reload()
        },
        modifier = if (statusBarInset) modifier.fillMaxSize().windowInsetsPadding(WindowInsets.statusBars) else modifier.fillMaxSize(),
    ) {
        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(start = ScreenPadding, end = ScreenPadding, top = if (title != null) 16.dp else 0.dp, bottom = 32.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            if (title != null) {
                item(key = "title") {
                    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth().padding(bottom = 8.dp)) {
                        ScreenTitle(title, Modifier.weight(1f))
                        if (action != null) action()
                    }
                }
            }
            val value = data
            when {
                value != null -> content(value)
                error != null -> item(key = "error") {
                    Box(Modifier.fillMaxWidth()) {
                        SoftCard {
                            Text(error?.text().orEmpty(), style = MaterialTheme.typography.bodyLarge, color = c.ink)
                            VSpace(16.dp)
                            QuietButton(stringResource(R.string.retry), reload)
                        }
                    }
                }
                else -> item(key = "loading") { LoadingBox() }
            }
        }
    }
}
