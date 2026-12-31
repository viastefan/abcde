package de.schifta.app.ui.settings

import de.schifta.app.ui.components.NameLine
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.wrapContentSize
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import de.schifta.app.R
import de.schifta.app.ui.components.Avatar
import de.schifta.app.ui.components.CardShape
import de.schifta.app.ui.theme.Schifta
import de.schifta.app.ui.theme.SunkMark
import de.schifta.app.ui.theme.cardGround

// Die Karten oben in „Mehr", Stück für Stück wie auf dem iPhone (Stefan, 27.12.2026, 01:02).

/** Tarif als Marke: Ultra himmelblau mit einem Lichtstreif, Plus zart hellblau, Free ruhig grau. */
@Composable
fun TarifTag(tarif: String?) {
    val c = Schifta.colors
    val ultra = tarif == "ultra"
    val plus = tarif == "team"
    val run = rememberInfiniteTransition(label = "ultra")
    val at by run.animateFloat(0f, 1f, infiniteRepeatable(tween(4_200, easing = LinearEasing)), label = "streif")
    Box(
        Modifier.clip(CircleShape).drawBehind {
            if (ultra) {
                drawRect(Brush.linearGradient(listOf(Color(0xFF8FD0FF), Color(0xFF55A5F5), Color(0xFF74BCFD)), start = Offset.Zero, end = Offset(size.width, size.height)))
                val w = size.width * 0.5f
                val x = size.width * (at * 3.2f - 0.8f)
                drawRect(Brush.horizontalGradient(listOf(Color.White.copy(alpha = 0f), Color.White.copy(alpha = 0.5f), Color.White.copy(alpha = 0f)), startX = x, endX = x + w), topLeft = Offset(x, 0f), size = Size(w, size.height))
            } else drawRect(if (plus) c.buttonBg.copy(alpha = 0.16f) else c.ink.copy(alpha = 0.06f))
        }.heightIn(min = 28.dp).padding(horizontal = 12.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            if (ultra) "Ultra" else if (plus) "Plus" else "Free", style = MaterialTheme.typography.labelLarge.copy(fontSize = 14.sp, lineHeight = 18.sp),
            color = if (ultra) Color.White else if (plus) (if (c.isDark) Color(0xFF7DB9F7) else Color(0xFF2F83DA)) else c.soft, maxLines = 1,
        )
    }
}

/** Ruhige Marke daneben, zum Beispiel „Inhaber". */
@Composable
fun SoftTag(text: String) {
    val c = Schifta.colors
    Box(Modifier.clip(CircleShape).background(c.ink.copy(alpha = 0.06f)).heightIn(min = 28.dp).padding(horizontal = 12.dp), contentAlignment = Alignment.Center) {
        Text(text, style = MaterialTheme.typography.labelLarge.copy(fontSize = 14.sp, lineHeight = 18.sp), color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
}

/** Links Name, Marken und Adresse, rechts groß das eigene Bild, darunter der Weg zur eigenen Karte. */
@Composable
fun ProfileHero(name: String, photo: String?, role: String, tarif: String?, email: String, company: String?, note: String?, onCard: () -> Unit) {
    val c = Schifta.colors
    Row(Modifier.fillMaxWidth().cardGround(CardShape).clickable(role = Role.Button, onClick = onCard).padding(20.dp), verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            Text(name, style = MaterialTheme.typography.titleLarge.copy(fontSize = 22.sp, lineHeight = 27.sp), color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Row(Modifier.padding(top = 7.dp, bottom = 8.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                if (tarif != null) TarifTag(tarif)
                SoftTag(role)
            }
            if (company != null) Text(company, style = MaterialTheme.typography.bodySmall, color = c.soft, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(email, style = MaterialTheme.typography.bodySmall, color = c.soft, maxLines = 1, overflow = TextOverflow.MiddleEllipsis)
            if (note != null) Text(note, style = MaterialTheme.typography.bodySmall, color = c.soft, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Box(Modifier.padding(top = 12.dp).clip(CircleShape).background(c.ink.copy(alpha = 0.06f)).heightIn(min = 40.dp).padding(horizontal = 16.dp), contentAlignment = Alignment.Center) {
                Text(stringResource(R.string.card_view), style = MaterialTheme.typography.titleSmall, color = c.ink, maxLines = 1)
            }
        }
        Spacer(Modifier.width(12.dp))
        Avatar(name, size = 88.dp, photo = photo, email = email)
    }
}

/** Erst sagen, was es ist, dann die Zeichen der KIs in einer Reihe. */
@Composable
fun ConnectCard(onOpen: () -> Unit) {
    val c = Schifta.colors
    Column(Modifier.fillMaxWidth().cardGround(CardShape).clickable(role = Role.Button, onClick = onOpen).padding(18.dp)) {
        Text(stringResource(R.string.connect_title), style = MaterialTheme.typography.titleLarge, color = c.ink, maxLines = 1)
        Text(stringResource(R.string.connect_sub), style = MaterialTheme.typography.bodyMedium, color = c.soft, modifier = Modifier.padding(top = 3.dp))
        BrandCircles(Modifier.padding(top = 14.dp), 46.dp)
    }
}

@Composable
private fun BrandCircles(modifier: Modifier, size: Dp) {
    val c = Schifta.colors
    val plate = if (c.isDark) Color(0xFF22252A) else Color(0xFFEFEFEF)
    Row(modifier, horizontalArrangement = Arrangement.spacedBy((-9).dp)) {
        listOf(R.drawable.brand_claude, R.drawable.brand_openai, R.drawable.brand_gemini, R.drawable.brand_meta, R.drawable.brand_cursor).forEach { mark ->
            Box(Modifier.clip(CircleShape).background(c.card).padding(2.dp).size(size).clip(CircleShape).background(plate), contentAlignment = Alignment.Center) {
                val ink = mark == R.drawable.brand_openai || mark == R.drawable.brand_cursor
                Image(painterResource(mark), contentDescription = null, modifier = Modifier.size(size * 0.5f), colorFilter = if (ink) ColorFilter.tint(c.ink) else null)
            }
        }
        Box(Modifier.clip(CircleShape).background(c.card).padding(2.dp).size(size).clip(CircleShape).background(plate), contentAlignment = Alignment.Center) {
            Text("+", style = MaterialTheme.typography.titleMedium, color = c.ink)
        }
    }
}

/** Verwaltung: das Zeichen liegt groß in der Karte eingelassen, daneben steht, was drin ist. */
@Composable
fun HubCard(onOpen: () -> Unit) {
    val c = Schifta.colors
    Box(Modifier.fillMaxWidth().cardGround(CardShape).clickable(role = Role.Button, onClick = onOpen).heightIn(min = 112.dp)) {
        SunkMark(R.drawable.i3d_einstellungen, 118.dp, Modifier.align(Alignment.TopEnd))
        Column(Modifier.align(Alignment.CenterStart).padding(start = 20.dp, top = 20.dp, bottom = 20.dp, end = 112.dp)) {
            Text(stringResource(R.string.hub_title), style = MaterialTheme.typography.titleLarge.copy(fontSize = 22.sp, lineHeight = 27.sp), color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(stringResource(R.string.hub_sub), style = MaterialTheme.typography.bodyMedium, color = c.soft, modifier = Modifier.padding(top = 3.dp))
        }
    }
}

/** Marktplatz: der Stand steht groß in der Karte, rechts und unten angeschnitten; die ganze Karte öffnet ihn (Stefan, 27.12.2026, 00:54). */
@Composable
fun MarketTeaser(lead: Boolean, onOpen: () -> Unit) {
    val c = Schifta.colors
    Box(
        Modifier.fillMaxWidth().clip(CardShape).background(c.card).drawBehind {
            drawRect(Brush.linearGradient(0.25f to c.buttonBg.copy(alpha = 0f), 1f to c.buttonBg.copy(alpha = if (c.isDark) 0.11f else 0.22f), start = Offset(0f, size.height / 2), end = Offset(size.width, 0f)))
            drawRect(Brush.radialGradient(listOf(Color(0xFFEBD3A2).copy(alpha = if (c.isDark) 0.1f else 0.42f), Color(0xFFEBD3A2).copy(alpha = 0f)), center = Offset(size.width * 0.9f, size.height * 1.05f), radius = 170.dp.toPx()))
        }.border(1.dp, c.edge, CardShape).clickable(role = Role.Button, onClick = onOpen).heightIn(min = 184.dp),
    ) {
        Image(
            de.schifta.app.ui.theme.painterResource(R.drawable.figur_markt), contentDescription = null,
            // Im Dunkeln läuft der Stand unten in die Karte aus, statt hart abzuschneiden (Stefan, 27.12.2026, 14:27: „eingebettet").
            modifier = Modifier.matchParentSize().wrapContentSize(Alignment.BottomEnd, unbounded = true).offset(x = 58.dp, y = 32.dp).size(width = 238.dp, height = 210.dp)
                .graphicsLayer { compositingStrategy = CompositingStrategy.Offscreen }
                .drawWithContent {
                    drawContent()
                    if (c.isDark) drawRect(Brush.verticalGradient(0.6f to Color.Black, 0.86f to Color.Black.copy(alpha = 0.3f)), blendMode = BlendMode.DstIn)
                },
        )
        Column(Modifier.align(Alignment.CenterStart).padding(start = 20.dp, top = 22.dp, bottom = 22.dp, end = 180.dp)) {
            de.schifta.app.ui.home.BetaTag(Modifier.padding(bottom = 9.dp))
            NameLine(stringResource(R.string.area_market), MaterialTheme.typography.titleLarge.copy(fontSize = 22.sp, lineHeight = 27.sp), c.ink)
            Text(stringResource(if (lead) R.string.market_lead else R.string.market_worker), style = MaterialTheme.typography.bodyMedium, color = c.ink.copy(alpha = 0.86f), modifier = Modifier.padding(top = 4.dp))
        }
    }
}
