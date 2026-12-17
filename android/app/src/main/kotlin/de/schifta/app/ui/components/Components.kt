package de.schifta.app.ui.components

import androidx.annotation.DrawableRes
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextField
import androidx.compose.material3.TextFieldDefaults
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.produceState
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import de.schifta.app.R
import de.schifta.app.core.ChatImages
import de.schifta.app.core.Fmt
import de.schifta.app.ui.theme.Schifta

val CardShape = RoundedCornerShape(28.dp)
val ScreenPadding = 20.dp

/** Die eine Haupttaste eines Bildschirms: voll rund, dunkel im Hellen, hell im Dunkeln. */
@Composable
fun PrimaryButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    loading: Boolean = false,
    danger: Boolean = false,
) {
    val c = Schifta.colors
    Button(
        onClick = onClick,
        enabled = enabled && !loading,
        modifier = modifier.fillMaxWidth().heightIn(min = 60.dp),
        shape = CircleShape,
        colors = ButtonDefaults.buttonColors(
            containerColor = if (danger) c.danger else c.buttonBg,
            contentColor = if (danger) c.paper else c.buttonFg,
            disabledContainerColor = c.fill,
            disabledContentColor = c.faint,
        ),
        contentPadding = PaddingValues(horizontal = 24.dp, vertical = 14.dp),
        elevation = null,
    ) {
        if (loading) {
            CircularProgressIndicator(modifier = Modifier.size(22.dp), color = c.faint, strokeWidth = 2.5.dp)
        } else {
            Text(text, style = MaterialTheme.typography.labelLarge, textAlign = TextAlign.Center)
        }
    }
}

/** Ruhige zweite Taste: Fläche statt Rahmen. */
@Composable
fun QuietButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    leading: (@Composable () -> Unit)? = null,
) {
    val c = Schifta.colors
    Button(
        onClick = onClick,
        enabled = enabled,
        modifier = modifier.heightIn(min = 52.dp),
        shape = CircleShape,
        colors = ButtonDefaults.buttonColors(
            containerColor = c.fill,
            contentColor = c.ink,
            disabledContainerColor = c.fill,
            disabledContentColor = c.faint,
        ),
        contentPadding = PaddingValues(horizontal = 22.dp, vertical = 12.dp),
        elevation = null,
    ) {
        if (leading != null) {
            leading()
            Spacer(Modifier.width(10.dp))
        }
        Text(text, style = MaterialTheme.typography.labelLarge, textAlign = TextAlign.Center)
    }
}

/** Text als Taste, ohne Fläche. */
@Composable
fun TextKey(text: String, onClick: () -> Unit, modifier: Modifier = Modifier, color: Color = Schifta.colors.ink) {
    Box(
        modifier = modifier
            .clip(CircleShape)
            .clickable(role = Role.Button, onClick = onClick)
            .defaultMinSize(minHeight = 48.dp)
            .padding(horizontal = 16.dp, vertical = 12.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(text, style = MaterialTheme.typography.labelLarge, color = color, textAlign = TextAlign.Center)
    }
}

/** Runde Kopf-Taste (die eine Ausnahme, bei der ein Icon eine Fläche trägt). */
@Composable
fun RoundKey(icon: ImageVector, label: String, onClick: () -> Unit, modifier: Modifier = Modifier) {
    val c = Schifta.colors
    Box(
        modifier = modifier
            .size(48.dp)
            .clip(CircleShape)
            .background(c.fill)
            .clickable(role = Role.Button, onClickLabel = label, onClick = onClick),
        contentAlignment = Alignment.Center,
    ) {
        Icon(icon, contentDescription = label, tint = c.ink, modifier = Modifier.size(22.dp))
    }
}

/** Lädt Profilbilder (Root.kt setzt die Ablage der App ein). */
val LocalPhotos = staticCompositionLocalOf<ChatImages?> { null }

/** Rundes Profilbild, sonst Namens-Zeichen mit Anfangsbuchstaben. */
@Composable
fun Avatar(name: String, modifier: Modifier = Modifier, size: Dp = 48.dp, photo: String? = null) {
    val c = Schifta.colors
    val photos = LocalPhotos.current
    val picture by produceState(photo?.let { photos?.now(it) }, photo) { if (value == null && photo != null) value = photos?.load(photo) }
    picture?.let {
        Image(it.asImageBitmap(), contentDescription = null, contentScale = ContentScale.Crop, modifier = modifier.size(size).clip(CircleShape))
        return
    }
    Box(
        modifier = modifier.size(size).clip(CircleShape).background(c.accentSoft),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            Fmt.initials(name),
            style = MaterialTheme.typography.labelLarge,
            color = c.ink,
            maxLines = 1,
        )
    }
}

/** Karte: Fläche statt Rahmen, kein Schatten. */
@Composable
fun SoftCard(
    modifier: Modifier = Modifier,
    color: Color = Schifta.colors.card,
    onClick: (() -> Unit)? = null,
    padding: PaddingValues = PaddingValues(20.dp),
    content: @Composable ColumnScope.() -> Unit,
) {
    val base = modifier.fillMaxWidth().clip(CardShape).background(color)
    Column(
        modifier = (if (onClick != null) base.clickable(onClick = onClick) else base).padding(padding),
        content = content,
    )
}

@Composable
fun ScreenTitle(text: String, modifier: Modifier = Modifier) {
    Text(
        text,
        style = MaterialTheme.typography.headlineLarge,
        color = Schifta.colors.ink,
        modifier = modifier.semantics { heading() },
    )
}

@Composable
fun SectionTitle(text: String, modifier: Modifier = Modifier) {
    Text(
        text,
        style = MaterialTheme.typography.titleLarge,
        color = Schifta.colors.ink,
        modifier = modifier.semantics { heading() },
    )
}

/** Auswahl-Kapsel: gewählt = dunkle Fläche. */
@Composable
fun Pill(text: String, selected: Boolean, onClick: () -> Unit, modifier: Modifier = Modifier) {
    val c = Schifta.colors
    Box(
        modifier = modifier
            .clip(CircleShape)
            .background(if (selected) c.buttonBg else c.fill)
            .clickable(role = Role.RadioButton, onClick = onClick)
            .defaultMinSize(minHeight = 48.dp)
            .padding(horizontal = 18.dp, vertical = 12.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            text,
            style = MaterialTheme.typography.labelLarge,
            color = if (selected) c.buttonFg else c.ink,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
    }
}

/** Kleiner Status-Punkt (läuft = Azur, Pause = Kornblume). */
@Composable
fun StatusDot(color: Color, modifier: Modifier = Modifier, size: Dp = 10.dp) {
    Box(modifier.size(size).clip(CircleShape).background(color))
}

/** Zeile mit Text und Pfeil — für Einstellungen und Listen. */
@Composable
fun NavRow(
    title: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    value: String? = null,
    icon: ImageVector? = null,
    titleColor: Color = Schifta.colors.ink,
    showArrow: Boolean = true,
) {
    val c = Schifta.colors
    Row(
        modifier = modifier
            .fillMaxWidth()
            .clickable(role = Role.Button, onClick = onClick)
            .defaultMinSize(minHeight = 60.dp)
            .padding(horizontal = 20.dp, vertical = 14.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (icon != null) {
            Icon(icon, contentDescription = null, tint = titleColor, modifier = Modifier.size(24.dp))
            Spacer(Modifier.width(16.dp))
        }
        Text(title, style = MaterialTheme.typography.bodyLarge, color = titleColor, modifier = Modifier.weight(1f))
        if (value != null) {
            Spacer(Modifier.width(12.dp))
            Text(value, style = MaterialTheme.typography.bodyMedium, color = c.soft, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        if (showArrow) {
            Spacer(Modifier.width(6.dp))
            Icon(Icons.AutoMirrored.Filled.KeyboardArrowRight, contentDescription = null, tint = c.faint, modifier = Modifier.size(22.dp))
        }
    }
}

/** Gruppe von Zeilen auf einer Fläche (Abstand trennt, keine Linien). */
@Composable
fun RowGroup(modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit) {
    Column(
        modifier = modifier.fillMaxWidth().clip(CardShape).background(Schifta.colors.card).padding(vertical = 6.dp),
        content = content,
    )
}

@Composable
fun EmptyState(title: String, modifier: Modifier = Modifier, text: String? = null, @DrawableRes icon: Int = R.drawable.i3d_glocke) {
    val c = Schifta.colors
    Column(
        modifier = modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 72.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        DotIcon(icon)
        VSpace(10.dp)
        Text(title, style = MaterialTheme.typography.headlineMedium, color = c.ink, textAlign = TextAlign.Center)
        if (text != null) {
            Text(text, style = MaterialTheme.typography.bodyLarge, color = c.soft, textAlign = TextAlign.Center)
        }
    }
}

@Composable
fun LoadingBox(modifier: Modifier = Modifier) {
    Box(modifier.fillMaxWidth().padding(48.dp), contentAlignment = Alignment.Center) {
        AvenIris(64.dp, assemble = false)
    }
}

/** Eingabefeld: Fläche statt Rahmen, keine Linie darunter. */
@Composable
fun SchiftaField(
    value: String,
    onValueChange: (String) -> Unit,
    label: String,
    modifier: Modifier = Modifier,
    keyboardOptions: KeyboardOptions = KeyboardOptions.Default,
    keyboardActions: KeyboardActions = KeyboardActions.Default,
    singleLine: Boolean = true,
    enabled: Boolean = true,
) {
    val c = Schifta.colors
    TextField(
        value = value,
        onValueChange = onValueChange,
        modifier = modifier.fillMaxWidth(),
        enabled = enabled,
        placeholder = { Text(label, style = MaterialTheme.typography.bodyLarge, color = c.faint) },
        textStyle = MaterialTheme.typography.bodyLarge,
        singleLine = singleLine,
        maxLines = if (singleLine) 1 else 5,
        keyboardOptions = keyboardOptions,
        keyboardActions = keyboardActions,
        shape = RoundedCornerShape(22.dp),
        colors = TextFieldDefaults.colors(
            focusedContainerColor = c.fill,
            unfocusedContainerColor = c.fill,
            disabledContainerColor = c.fill,
            focusedIndicatorColor = Color.Transparent,
            unfocusedIndicatorColor = Color.Transparent,
            disabledIndicatorColor = Color.Transparent,
            errorIndicatorColor = Color.Transparent,
            cursorColor = c.accent,
            focusedTextColor = c.ink,
            unfocusedTextColor = c.ink,
            disabledTextColor = c.soft,
        ),
    )
}

/**
 * Pop-up von unten: schließt über den Griff (ziehen) oder das runde X.
 * Keine Zurück-Taste, kein Rahmen.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SchiftaSheet(
    onDismiss: () -> Unit,
    title: String? = null,
    content: @Composable ColumnScope.() -> Unit,
) {
    val c = Schifta.colors
    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = c.paper,
        contentColor = c.ink,
        tonalElevation = 0.dp,
        shape = RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp),
        dragHandle = {
            Box(
                Modifier
                    .padding(top = 12.dp, bottom = 4.dp)
                    .size(width = 44.dp, height = 5.dp)
                    .clip(CircleShape)
                    .background(c.faint.copy(alpha = 0.5f)),
            )
        },
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                // Tastatur offen: die Taste unten bleibt erreichbar.
                .imePadding()
                .verticalScroll(rememberScrollState())
                .navigationBarsPadding()
                .padding(start = ScreenPadding, end = ScreenPadding, bottom = 24.dp),
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth().padding(top = 8.dp, bottom = 16.dp)) {
                Text(
                    title.orEmpty(),
                    style = MaterialTheme.typography.headlineSmall,
                    color = c.ink,
                    modifier = Modifier.weight(1f).semantics { heading() },
                )
                Spacer(Modifier.width(12.dp))
                RoundKey(Icons.Filled.Close, stringResource(R.string.close), onDismiss)
            }
            content()
        }
    }
}

/** Eigene Seite über der App: Titel links, rundes X rechts — schließt die Seite. */
@Composable
fun Page(
    title: String,
    /** null = ein Reiter der unteren Leiste, dort gibt es nichts zu schließen. */
    onClose: (() -> Unit)?,
    modifier: Modifier = Modifier,
    scroll: Boolean = true,
    content: @Composable ColumnScope.() -> Unit,
) {
    val c = Schifta.colors
    Surface(color = c.paper, contentColor = c.ink, modifier = modifier.fillMaxSize()) {
        Column(Modifier.fillMaxSize().windowInsetsPadding(if (onClose == null) WindowInsets.statusBars else WindowInsets.safeDrawing)) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier.fillMaxWidth().padding(start = ScreenPadding, end = ScreenPadding, top = 16.dp, bottom = 12.dp),
            ) {
                ScreenTitle(title, Modifier.weight(1f))
                if (onClose != null) {
                    Spacer(Modifier.width(12.dp))
                    RoundKey(Icons.Filled.Close, stringResource(R.string.close), onClose)
                }
            }
            val inner = Modifier.fillMaxWidth().weight(1f)
            Column(
                modifier = if (scroll) inner.verticalScroll(rememberScrollState()).padding(horizontal = ScreenPadding).padding(bottom = 32.dp) else inner,
                content = content,
            )
        }
    }
}

/** Pause-Zeichen (zwei Balken) — gezeichnet, damit keine große Icon-Bibliothek nötig ist. */
@Composable
fun PauseGlyph(color: Color, modifier: Modifier = Modifier, size: Dp = 20.dp) {
    Canvas(modifier.size(size)) {
        val w = this.size.width
        val h = this.size.height
        val bar = w * 0.28f
        val r = CornerRadius(bar * 0.3f)
        drawRoundRect(color, topLeft = Offset(w * 0.14f, h * 0.1f), size = Size(bar, h * 0.8f), cornerRadius = r)
        drawRoundRect(color, topLeft = Offset(w * 0.58f, h * 0.1f), size = Size(bar, h * 0.8f), cornerRadius = r)
    }
}

/** Ende-Zeichen (Quadrat). */
@Composable
fun StopGlyph(color: Color, modifier: Modifier = Modifier, size: Dp = 18.dp) {
    Canvas(modifier.size(size)) {
        val w = this.size.width
        drawRoundRect(color, topLeft = Offset(w * 0.12f, w * 0.12f), size = Size(w * 0.76f, w * 0.76f), cornerRadius = CornerRadius(w * 0.16f))
    }
}

@Composable
fun VSpace(height: Dp) {
    Spacer(Modifier.height(height))
}
