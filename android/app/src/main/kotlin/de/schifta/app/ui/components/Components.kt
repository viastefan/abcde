package de.schifta.app.ui.components

import androidx.compose.ui.text.TextStyle
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.focusable
import android.os.Build
import androidx.compose.runtime.key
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
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowLeft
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
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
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
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import androidx.compose.foundation.layout.offset
import androidx.compose.runtime.CompositionLocalProvider
import de.schifta.app.ui.theme.LocalSchifta
import de.schifta.app.ui.theme.cardGround
import de.schifta.app.ui.theme.onSheet
import de.schifta.app.R
import de.schifta.app.core.ChatImages
import de.schifta.app.core.Fmt
import de.schifta.app.ui.theme.Schifta
import androidx.compose.foundation.text.TextAutoSize
import androidx.compose.foundation.text.BasicText

val CardShape = RoundedCornerShape(26.dp)
val ScreenPadding = 20.dp

/** Die eine Haupttaste eines Bildschirms: voll rund, Graublau mit weißer Schrift, nie hoch. */
@Composable
fun PrimaryButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    loading: Boolean = false,
    danger: Boolean = false,
    /** Schicht beenden: immer dasselbe volle Rot mit weißer Schrift (Stefan, 31.12.2026, 18:28). */
    stops: Boolean = false,
) {
    val c = Schifta.colors
    Button(
        onClick = onClick,
        enabled = enabled && !loading,
        modifier = modifier.fillMaxWidth().heightIn(min = 50.dp),
        shape = CircleShape,
        colors = ButtonDefaults.buttonColors(
            containerColor = if (stops) StopRed else if (danger) c.danger else c.buttonBg,
            contentColor = if (stops) Color.White else if (danger) c.paper else c.buttonFg,
            disabledContainerColor = c.fill,
            disabledContentColor = c.faint,
        ),
        contentPadding = PaddingValues(horizontal = 24.dp, vertical = 11.dp),
        elevation = null,
    ) {
        if (loading) {
            CircularProgressIndicator(modifier = Modifier.size(22.dp), color = c.faint, strokeWidth = 2.5.dp)
        } else {
            Text(text, style = MaterialTheme.typography.labelLarge, textAlign = TextAlign.Center)
        }
    }
}

/** „Beenden", auf Hell wie auf Schwarz. */
val StopRed = Color(0xFFE0342A)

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
        modifier = modifier.heightIn(min = 48.dp),
        shape = CircleShape,
        colors = ButtonDefaults.buttonColors(
            containerColor = c.fill,
            contentColor = c.ink,
            disabledContainerColor = c.fill,
            disabledContentColor = c.faint,
        ),
        contentPadding = PaddingValues(horizontal = 20.dp, vertical = 10.dp),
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

/** Runde Taste. Im Kopf einer Seite ohne Fläche ([plate] aus), wie auf dem iPhone. */
@Composable
fun RoundKey(icon: ImageVector, label: String, onClick: () -> Unit, modifier: Modifier = Modifier, plate: Boolean = true) {
    val c = Schifta.colors
    Box(
        modifier = modifier
            .size(48.dp)
            .clip(CircleShape)
            .background(if (plate) c.fill else Color.Transparent)
            .clickable(role = Role.Button, onClickLabel = label, onClick = onClick),
        contentAlignment = Alignment.Center,
    ) {
        Icon(icon, contentDescription = label, tint = c.ink, modifier = Modifier.size(if (icon == Icons.AutoMirrored.Filled.KeyboardArrowLeft) 30.dp else 24.dp))
    }
}

/** Lädt Profilbilder (Root.kt setzt die Ablage der App ein). */
val LocalPhotos = staticCompositionLocalOf<ChatImages?> { null }

/** Tür zum Profil: jedes Bild einer Person führt dorthin (Stefan, 30.12.2026, 03:16). Root.kt setzt sie, ohne sie tut ein Tipp nichts. */
val LocalProfileDoor = staticCompositionLocalOf<((email: String, name: String, photo: String?) -> Unit)?> { null }

/**
 * Rundes Profilbild, sonst Namens-Zeichen mit Anfangsbuchstaben. Mit [email] öffnet ein Tipp das Profil der Person.
 * [tap] aus, wo das Bild schon zu einer Taste gehört (Filter, „Bild ändern") oder in deren Profil steht.
 */
@Composable
fun Avatar(name: String, modifier: Modifier = Modifier, size: Dp = 48.dp, photo: String? = null, email: String? = null, tap: Boolean = true) {
    val door = LocalProfileDoor.current
    // Winzige Gesichter (Kalender-Tag) trifft kein Daumen: dort gehört der Tipp dem Tag.
    if (tap && door != null && size >= 26.dp && email != null && email.contains('@')) {
        val label = stringResource(R.string.pk_open, name)
        Face(name, modifier.clickable(remember { MutableInteractionSource() }, null, onClickLabel = label, role = Role.Button) { door(email, name, photo) }, size, photo, email)
    } else Face(name, modifier, size, photo, email)
}

@Composable
private fun Face(name: String, modifier: Modifier, size: Dp, photo: String?, email: String?) {
    val c = Schifta.colors
    val photos = LocalPhotos.current
    // Das Bild gehört zur Adresse, nicht zur Zeile: rückt jemand anderes nach, darf nie das alte Gesicht stehen bleiben.
    val picture = key(photo) { produceState(photo?.let { photos?.now(it) }, photo) { if (value == null && photo != null) value = photos?.load(photo) }.value }
    picture?.let {
        // Eine Figur ohne Grund steht frei und ganz da, nie im Kreis beschnitten (Stefan, 31.12.2026, 05:15). Fotos bleiben rund.
        val free = remember(it) { it.hasAlpha() && listOf(0 to 0, it.width - 1 to 0, 0 to it.height - 1, it.width - 1 to it.height - 1).all { (x, y) -> (it.getPixel(x, y) ushr 24) < 60 } }
        if (free) Image(it.asImageBitmap(), contentDescription = null, contentScale = ContentScale.Fit, modifier = modifier.size(size))
        else Image(it.asImageBitmap(), contentDescription = null, contentScale = ContentScale.Crop, modifier = modifier.size(size).clip(CircleShape))
        return
    }
    // Ohne eigenes Bild steht die Figur zur Rolle da, frei ohne Kreis (Stefan, 31.12.2026, 02:39). Solange ein Foto noch lädt, nicht.
    // Nur echte Adressen: eine Gruppe im Chat ist keine Person.
    if (photo.isNullOrBlank() && !email.isNullOrBlank() && email.contains('@')) {
        Image(painterResource(Figures.standard(email)), contentDescription = null, contentScale = ContentScale.Fit, modifier = modifier.size(size))
        return
    }
    Box(
        // Immer ein zartes Grau, auch auf weißen Karten zu sehen (wie auf dem iPhone, 26.12.2026, 13:27).
        modifier = modifier.size(size).clip(CircleShape).background(if (c.isDark) Color(0xFF2C3036) else Color(0xFFE9EBEE)),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            // Kleine Kreise tragen einen Buchstaben, zwei liefen über den Rand (wie auf dem iPhone).
            if (size < 34.dp) Fmt.initials(name).take(1) else Fmt.initials(name),
            style = MaterialTheme.typography.labelLarge.let { if (size < 34.dp) it.copy(fontSize = (size.value * 0.54f).sp, lineHeight = (size.value * 0.7f).sp) else if (size > 52.dp) it.copy(fontSize = (size.value * 0.34f).sp, lineHeight = (size.value * 0.42f).sp) else it },
            color = c.ink,
            maxLines = 1,
        )
    }
}

/** Karte: weiße Fläche mit Haarlinie, kein Schatten. */
@Composable
fun SoftCard(
    modifier: Modifier = Modifier,
    color: Color = Schifta.colors.card,
    onClick: (() -> Unit)? = null,
    padding: PaddingValues = PaddingValues(18.dp),
    content: @Composable ColumnScope.() -> Unit,
) {
    val base = modifier.fillMaxWidth().cardGround(CardShape, color)
    Column(
        modifier = (if (onClick != null) base.clickable(onClick = onClick) else base).padding(padding),
        content = content,
    )
}

@Composable
fun ScreenTitle(text: String, modifier: Modifier = Modifier, sub: Boolean = false) {
    // Namen brechen nie um: lange Titel werden erst kleiner, dann gekürzt. Auf Unterseiten ([sub], neben dem Zurück-Pfeil) steht jeder
    // Titel mit 22, egal wie lang (Stefan, 31.12.2026, 03:51: „das muss immer gleich groß sein").
    val base = MaterialTheme.typography.headlineLarge.let { if (sub) it.copy(fontSize = 22.sp, lineHeight = 28.sp) else it }
    var size by remember(text) { mutableStateOf(base.fontSize) }
    Text(
        text,
        maxLines = 1,
        softWrap = false,
        overflow = TextOverflow.Ellipsis,
        style = base.copy(fontSize = size, lineHeight = base.lineHeight),
        color = Schifta.colors.ink,
        onTextLayout = { if (it.hasVisualOverflow && size.value > 20f) size = (size.value - 1.5f).sp },
        modifier = modifier.semantics { heading() },
    )
}

/** Eine Zeile, die nie abgeschnitten wird: passt der Name nicht, wird er erst etwas kleiner. */
@Composable
fun NameLine(text: String, style: TextStyle, color: Color, modifier: Modifier = Modifier) {
    var size by remember(text, style.fontSize) { mutableStateOf(style.fontSize) }
    Text(
        text, maxLines = 1, softWrap = false, overflow = TextOverflow.Ellipsis, style = style.copy(fontSize = size), color = color, modifier = modifier,
        onTextLayout = { if (it.hasVisualOverflow && size.value > 15f) size = (size.value - 1f).sp },
    )
}

@Composable
fun SectionTitle(text: String, modifier: Modifier = Modifier) {
    Text(
        text,
        // Klein, grau, nicht fett, überall gleich (Stefan, 26.12.2026, 12:14 und 12:17).
        style = MaterialTheme.typography.bodyLarge.copy(letterSpacing = (-0.012).em, lineHeight = 22.sp),
        color = Schifta.colors.soft,
        // Steht auf derselben linken Kante wie der Inhalt darunter, nie eingerückt (Stefan, 28.12.2026, 13:33).
        modifier = modifier.semantics { heading() },
    )
}

/** Auswahl-Kapsel: gewählt = Graublau. */
@Composable
fun Pill(text: String, selected: Boolean, onClick: () -> Unit, modifier: Modifier = Modifier) {
    val c = Schifta.colors
    Box(
        modifier = modifier
            .clip(CircleShape)
            .background(if (selected) c.buttonBg else c.fill)
            .clickable(role = Role.RadioButton, onClick = onClick)
            .defaultMinSize(minHeight = 44.dp)
            .padding(horizontal = 16.dp, vertical = 10.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            text,
            style = MaterialTheme.typography.titleSmall,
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
    /** Am Zeilenende stehen keine Pfeile mehr (Stefan, 26.12.2026, 23:47: „überall die Pfeile raus"). */
    showArrow: Boolean = false,
) {
    val c = Schifta.colors
    Row(
        modifier = modifier
            .fillMaxWidth()
            .clickable(role = Role.Button, onClick = onClick)
            .defaultMinSize(minHeight = 54.dp)
            .padding(horizontal = 18.dp, vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (icon != null) {
            Icon(icon, contentDescription = null, tint = titleColor, modifier = Modifier.size(24.dp))
            Spacer(Modifier.width(16.dp))
        }
        Text(title, style = MaterialTheme.typography.titleSmall, color = titleColor, modifier = Modifier.weight(1f))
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
        modifier = modifier.fillMaxWidth().cardGround(CardShape).padding(vertical = 6.dp),
        content = content,
    )
}

@Composable
fun EmptyState(title: String, modifier: Modifier = Modifier, text: String? = null, @DrawableRes icon: Int = R.drawable.i3d_glocke, say: List<String> = emptyList()) {
    val c = Schifta.colors
    Column(
        modifier = modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 72.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        // Der Text steht dicht unter dem Titel.
        verticalArrangement = Arrangement.spacedBy(3.dp),
    ) {
        // Wo es eine 3D-Figur gibt, steht sie da, sonst das Zeichen.
        val figure = when (icon) {
            R.drawable.i3d_objekte -> R.drawable.figur_haus
            R.drawable.i3d_schluessel -> R.drawable.figur_schluessel
            R.drawable.i3d_kalender -> R.drawable.figur_kalender
            R.drawable.i3d_aufgaben -> R.drawable.figur_aufgaben
            R.drawable.i3d_chat, R.drawable.i3d_glocke -> R.drawable.figur_chat
            else -> null
        }
        if (figure != null) Image(painterResource(figure), contentDescription = null, modifier = Modifier.size(150.dp)) else de.schifta.app.ui.theme.SunkIcon(icon, 128.dp)
        VSpace(18.dp)
        Text(title, style = MaterialTheme.typography.headlineMedium, color = c.ink, textAlign = TextAlign.Center)
        if (text != null) {
            Text(text, style = MaterialTheme.typography.bodyLarge, color = c.soft, textAlign = TextAlign.Center)
        }
        if (say.isNotEmpty()) NelloHint(say, Modifier.padding(top = 19.dp))
    }
}

@Composable
fun LoadingBox(modifier: Modifier = Modifier) {
    Box(modifier.fillMaxWidth().padding(48.dp), contentAlignment = Alignment.Center) {
        LogoLoader(64.dp)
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
    /** Freier Text beginnt zwei Zeilen hoch und wächst bis acht mit (Stefan, 30.12.2026, 03:37). Nur die Zeile unten im Gespräch beginnt mit einer. */
    minLines: Int = if (singleLine) 1 else 2,
    /** Passwort oder Schlüssel: nur Punkte zeigen. */
    secret: Boolean = false,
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
        // Freier Text ist von Anfang an zwei Zeilen hoch und wächst mit (Stefan, 30.12.2026, 03:37).
        minLines = if (singleLine) 1 else maxOf(2, minLines),
        maxLines = if (singleLine) 1 else 8,
        visualTransformation = if (secret) PasswordVisualTransformation() else VisualTransformation.None,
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
    /** Eine Ebene zurück im selben Blatt: runder Pfeil links, auch über die Zurück-Geste. Das X schließt alles. */
    onBack: (() -> Unit)? = null,
    /** Tasten, die unten haften, auch wenn der Inhalt darüber scrollt. */
    foot: (@Composable ColumnScope.() -> Unit)? = null,
    content: @Composable ColumnScope.() -> Unit,
) {
    val c = Schifta.colors.onSheet()
    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = c.paper,
        contentColor = c.ink,
        tonalElevation = 0.dp,
        shape = RoundedCornerShape(topStart = 30.dp, topEnd = 30.dp),
        dragHandle = {
            Box(
                Modifier
                    // Etwas mehr Luft nach oben, der Griff wie auf dem iPhone 40 mal 5 (Stefan, 30.12.2026, 03:51).
                    .padding(top = 14.dp, bottom = 10.dp)
                    .size(width = 40.dp, height = 5.dp)
                    .clip(CircleShape)
                    .background(c.ink.copy(alpha = 0.18f)),
            )
        },
    ) { CompositionLocalProvider(LocalSchifta provides c) {
        BackHandler(enabled = onBack != null) { onBack?.invoke() }
        // Tastatur offen: die Taste unten bleibt erreichbar.
        Column(Modifier.fillMaxWidth().imePadding().navigationBarsPadding()) {
            Column(
                Modifier.weight(1f, fill = false).fillMaxWidth().verticalScroll(rememberScrollState())
                    .padding(start = ScreenPadding, end = ScreenPadding, bottom = if (foot == null) 24.dp else 8.dp),
            ) {
                Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth().padding(top = 8.dp, bottom = 16.dp)) {
                    if (onBack != null) RoundKey(Icons.AutoMirrored.Filled.KeyboardArrowLeft, stringResource(R.string.back_word), onBack, Modifier.offset(x = (-12).dp), plate = false)
                    Text(
                        title.orEmpty(),
                        style = MaterialTheme.typography.headlineSmall,
                        color = c.ink,
                        // Android 8 setzt den Fokus beim Öffnen auf das erste Feld und klappt die Tastatur auf. Der Titel fängt ihn ab.
                        modifier = Modifier.weight(1f).semantics { heading() }.then(if (Build.VERSION.SDK_INT < 28) Modifier.focusable() else Modifier),
                    )
                    Spacer(Modifier.width(12.dp))
                    RoundKey(Icons.Filled.Close, stringResource(R.string.close), onDismiss, Modifier.offset(x = 10.dp), plate = false)
                }
                content()
            }
            if (foot != null) Column(Modifier.fillMaxWidth().padding(start = ScreenPadding, end = ScreenPadding, top = 8.dp, bottom = 16.dp), content = foot)
        }
    } }
}

/** Eigene Seite über der App: Zurück-Pfeil und Titel links wie auf dem iPhone. */
@Composable
fun Page(
    title: String,
    /** null = ein Reiter der unteren Leiste, dort gibt es nichts zu schließen. */
    onClose: (() -> Unit)?,
    modifier: Modifier = Modifier,
    /** Liegt über einem Reiter: die Leiste unten bleibt stehen und hält schon Abstand. */
    inTab: Boolean = false,
    scroll: Boolean = true,
    content: @Composable ColumnScope.() -> Unit,
) {
    val c = Schifta.colors
    Surface(color = c.paper, contentColor = c.ink, modifier = modifier.fillMaxSize()) {
        Column(Modifier.fillMaxSize().windowInsetsPadding(if (onClose == null || inTab) WindowInsets.statusBars else WindowInsets.safeDrawing)) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier.fillMaxWidth().padding(start = if (onClose == null) ScreenPadding else 8.dp, end = ScreenPadding, top = 10.dp, bottom = 10.dp),
            ) {
                if (onClose != null) RoundKey(Icons.AutoMirrored.Filled.KeyboardArrowLeft, stringResource(R.string.close), onClose, plate = false)
                ScreenTitle(title, Modifier.weight(1f), sub = onClose != null)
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

/** Zahl an einem Zeichen: offene Aufgaben, ungelesene Nachrichten. */
@Composable
fun CountBadge(count: Int, modifier: Modifier = Modifier) {
    val c = Schifta.colors
    Box(
        modifier.defaultMinSize(minWidth = 22.dp, minHeight = 22.dp).clip(CircleShape).background(c.buttonBg).padding(horizontal = 5.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(if (count > 99) "99+" else "$count", style = MaterialTheme.typography.labelMedium, color = c.buttonFg, maxLines = 1)
    }
}

/** Namen und Titel, die nie umbrechen und nie abgeschnitten sein dürfen: wird es eng, wird die Schrift kleiner, bis 14. */
@Composable
fun OneLine(text: String, style: TextStyle, color: Color, modifier: Modifier = Modifier) {
    BasicText(
        text, modifier, style = style.copy(color = color), maxLines = 1,
        autoSize = TextAutoSize.StepBased(minFontSize = 14.sp, maxFontSize = style.fontSize, stepSize = 0.5.sp),
    )
}
