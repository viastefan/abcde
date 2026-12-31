package de.schifta.app.ui.web

import android.annotation.SuppressLint
import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Color
import android.net.Uri
import android.provider.MediaStore
import android.util.Base64
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.GeolocationPermissions
import android.webkit.JavascriptInterface
import android.webkit.JsResult
import android.webkit.MimeTypeMap
import android.webkit.PermissionRequest
import android.webkit.RenderProcessGoneDetail
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AlertDialog
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.FileProvider
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import de.schifta.app.BuildConfig
import de.schifta.app.R
import de.schifta.app.ui.Intents
import de.schifta.app.ui.MainViewModel
import de.schifta.app.ui.UiText
import de.schifta.app.ui.admin.RegionSheet
import de.schifta.app.ui.components.BirthSheet
import de.schifta.app.ui.components.CountrySheet
import de.schifta.app.ui.components.FileSheet
import de.schifta.app.ui.components.LoadingBox
import de.schifta.app.ui.components.Page
import de.schifta.app.ui.components.PrimaryButton
import de.schifta.app.ui.components.QuietButton
import de.schifta.app.ui.components.ScreenPadding
import de.schifta.app.ui.components.VSpace
import de.schifta.app.ui.components.mimeOf
import de.schifta.app.ui.home.appLocale
import de.schifta.app.ui.home.rememberLocationGate
import de.schifta.app.ui.theme.Schifta
import de.schifta.app.ui.toUiText
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import java.io.File
import java.util.UUID

private val HOST: String? = Uri.parse(BuildConfig.BASE_URL).host
/** Im Betrieb immer https; nur der Testbau spricht mit einem Prüf-Server ohne TLS. */
private val SCHEME: String? = Uri.parse(BuildConfig.BASE_URL).scheme

/**
 * Was der Browser sonst selbst macht, muss hier von Hand geregelt sein: Rückfragen,
 * Dateien hoch und runter, Kamera, fremde Links, Zurück-Geste, Ladefehler, Absturz
 * der Web-Anzeige. Ohne das tut ein Tipp einfach nichts.
 */
@Composable
fun WebAreaPage(vm: MainViewModel, title: String, query: String, onClose: () -> Unit) {
    val c = Schifta.colors
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    // Jeder Neustart (Fehler, Absturz der Web-Anzeige) bekommt eine frische Ansicht.
    var run by remember { mutableIntStateOf(0) }

    key(run) {
        var ready by remember { mutableStateOf(false) }
        var failed by remember { mutableStateOf(false) }
        val files = remember { FilePick() }
        var geoAsk by remember { mutableStateOf<((Boolean) -> Unit)?>(null) }
        // Geladene PDF oder Tabelle: ansehen oder weitergeben (L8). Bilder gehen gleich auf.
        var got by remember { mutableStateOf<File?>(null) }
        got?.let { file -> FileSheet(file) { got = null } }

        val picker = rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            files.finish(result.resultCode == Activity.RESULT_OK, result.data)
        }
        // Braucht eine Seite den Standort (Rundgang, Marktplatz): erst die eigene Erklär-Seite, dann das System.
        val gate = rememberLocationGate(vm, onClosed = {
            geoAsk?.invoke(false)
            geoAsk = null
        })

        // Geburtsdatum, Geburtsland und Bundesland: statt der Auswahl des Browsers unsere großen Räder (Stefan, 31.12.2026, 13:33).
        var wheel by remember { mutableStateOf<WheelAsk?>(null) }

        val locale = appLocale().language
        val web = remember {
            // Auf manchen Geräten fehlt die System-WebView, ist veraltet oder wird gerade aktualisiert.
            if (!webIsCurrent()) return@remember null
            runCatching {
                build(
                    context = context,
                    vm = vm,
                    scope = scope,
                    onReady = { ready = true },
                    onFailed = { failed = true },
                    onGone = { run++ },
                    onFile = { file -> if (mimeOf(file).startsWith("image/")) show(context, vm, file) else got = file },
                    onPick = { callback, params ->
                        files.start(context, callback, params) { intent ->
                            try {
                                picker.launch(intent)
                                true
                            } catch (e: ActivityNotFoundException) {
                                false
                            }
                        }
                    },
                    onWheel = { wheel = it },
                    onGeo = { answer ->
                        geoAsk = answer
                        gate.run { allowed ->
                            geoAsk = null
                            answer(allowed)
                        }
                    },
                ).also { it.open(vm, query, dark = c.isDark, locale = locale) }
            }.getOrNull()
        }

        val lifecycle = LocalLifecycleOwner.current.lifecycle
        DisposableEffect(web) {
            val observer = LifecycleEventObserver { _, event ->
                if (event == Lifecycle.Event.ON_RESUME) web?.onResume()
                if (event == Lifecycle.Event.ON_PAUSE) web?.onPause()
            }
            lifecycle.addObserver(observer)
            onDispose {
                lifecycle.removeObserver(observer)
                files.cancel()
                web?.let {
                    (it.parent as? ViewGroup)?.removeView(it)
                    it.stopLoading()
                    it.destroy()
                }
            }
        }

        wheel?.let { ask ->
            val put: (String) -> Unit = { v ->
                wheel = null
                web?.evaluateJavascript("window.__radSetzen&&window.__radSetzen(" + org.json.JSONObject.quote(v) + ")", null)
            }
            when (ask.kind) {
                "geburt" -> BirthSheet(ask.value, onDismiss = { wheel = null }, onDone = put)
                "land" -> CountrySheet(stringResource(R.string.wheel_birth_land), ask.value, onDismiss = { wheel = null }, onDone = put)
                // Die Region gilt für die ganze Seite: nach dem Speichern lädt sie neu.
                "region" -> RegionSheet(vm, onDismiss = { wheel = null }, onSaved = { web?.reload() })
                else -> Unit
            }
        }

        // Zurück: erst eine Stufe in der Seite, dann die Seite schließen.
        BackHandler {
            if (web == null || !ready || failed) {
                onClose()
            } else {
                web.evaluateJavascript(BACK_JS) { if (it != "1") onClose() }
            }
        }

        Page(title, onClose = onClose, modifier = Modifier.imePadding(), scroll = false) {
            Box(Modifier.fillMaxWidth().weight(1f).background(c.paper)) {
                if (web != null && !failed) {
                    AndroidView(factory = { web }, modifier = Modifier.fillMaxSize())
                }
                when {
                    web == null || failed -> Column(
                        Modifier.fillMaxSize().padding(horizontal = ScreenPadding),
                        verticalArrangement = Arrangement.Center,
                        horizontalAlignment = Alignment.CenterHorizontally,
                    ) {
                        Text(
                            stringResource(if (web == null) R.string.web_missing else R.string.error_network),
                            style = MaterialTheme.typography.bodyLarge,
                            color = c.ink,
                            textAlign = TextAlign.Center,
                            modifier = Modifier.padding(bottom = 20.dp),
                        )
                        if (web == null) {
                            PrimaryButton(stringResource(R.string.open_play), {
                                val id = "com.google.android.webview"
                                if (!Intents.openUrl(context, "market://details?id=$id")) Intents.openUrl(context, "https://play.google.com/store/apps/details?id=$id", ask = false)
                            })
                            VSpace(8.dp)
                            QuietButton(stringResource(R.string.retry), { run++ }, Modifier.fillMaxWidth())
                        } else {
                            PrimaryButton(stringResource(R.string.retry), { run++ })
                        }
                    }
                    !ready -> Box(Modifier.fillMaxSize().background(c.paper), contentAlignment = Alignment.TopCenter) { LoadingBox() }
                }
            }
        }
    }
}

/** Ein Feld der Seite möchte ein großes Rad: [kind] „geburt" (1990-05-12), „land" (deutscher Name) oder „region". */
private data class WheelAsk(val kind: String, val value: String)

/** Die Seiten brauchen eine WebView ab Version 111 (2023). Ältere zeigen nur Bruchstücke, dann lieber ein klarer Hinweis. */
private fun webIsCurrent(): Boolean {
    val version = runCatching { WebView.getCurrentWebViewPackage()?.versionName }.getOrNull() ?: return true
    val major = version.substringBefore('.').toIntOrNull() ?: return true
    return major >= 111
}

/**
 * Zurück im Web-Bereich (Stefan, 17.12.2026: im Marktplatz ging „zurück" nicht): zuerst das oberste offene Blatt
 * (Auftrag, Profil, Gewerbe …) schließen, erst dann die eigene Zurück-Taste des Bereichs, sonst den Bereich verlassen.
 */
private const val BACK_JS =
    "(function(){var d=[].slice.call(document.querySelectorAll('[role=dialog][aria-modal=true],[role=alertdialog][aria-modal=true]')).filter(function(x){return x.style.pointerEvents!=='none'});" +
    "var t=d[d.length-1];if(t){var c=t.querySelector('button[aria-label=\"Eine Ebene zurück\"]')||t.querySelector('button.sheet-x')||t.querySelector('button[aria-label=\"Schließen\"]');if(c){c.click();return 1}" +
    // Eine Rückfrage ohne X (NativeConfirm) schließt wie am Rechner mit Escape, nie gleich der ganze Bereich.
    "document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));return 1}" +
    "var b=document.querySelector('.embed-back');if(b){b.click();return 1}return 0})()"

/** Sitzung und Sprache mitgeben, dann laden. */
private fun WebView.open(vm: MainViewModel, query: String, dark: Boolean, locale: String) {
    val cookies = CookieManager.getInstance()
    cookies.setAcceptCookie(true)
    val base = BuildConfig.BASE_URL
    // Der Prüf-Server im Testbau spricht http, dort nimmt der Browser keine sicheren Cookies an.
    val safe = if (BuildConfig.DEBUG && base.startsWith("http:")) "" else " Secure;"
    if (locale in listOf("de", "en", "pl", "ru")) cookies.setCookie(base, "schifta-lang=$locale; Path=/; Max-Age=31536000;$safe SameSite=Lax")
    // Ein gescanntes Raum-Schild hat seine eigene Seite, alles andere kommt aus der App im Web.
    val target = if (query.startsWith("schild=")) "$base/r/${query.removePrefix("schild=")}" else "$base/app?embed=1&thema=${if (dark) "dunkel" else "hell"}&$query"
    val session = vm.sessionCookie()
    if (session == null) {
        loadUrl(target)
    } else {
        cookies.setCookie(base, "$session; Path=/;$safe HttpOnly; SameSite=Lax") { post { loadUrl(target) } }
    }
}

@SuppressLint("SetJavaScriptEnabled", "AddJavascriptInterface")
private fun build(
    context: Context,
    vm: MainViewModel,
    scope: CoroutineScope,
    onReady: () -> Unit,
    onFailed: () -> Unit,
    onGone: () -> Unit,
    onFile: (File) -> Unit,
    onPick: (ValueCallback<Array<Uri>>, WebChromeClient.FileChooserParams) -> Boolean,
    onWheel: (WheelAsk) -> Unit,
    onGeo: ((Boolean) -> Unit) -> Unit,
): WebView {
    val web = WebView(context)
    web.layoutParams = ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
    web.setBackgroundColor(Color.TRANSPARENT)
    web.overScrollMode = WebView.OVER_SCROLL_NEVER
    web.settings.apply {
        javaScriptEnabled = true
        domStorageEnabled = true
        mediaPlaybackRequiresUserGesture = false
        allowFileAccess = false
        mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
        setSupportMultipleWindows(false)
        setGeolocationEnabled(true)
        // Große Schrift des Geräts gilt, sprengt aber keine Seite.
        textZoom = textZoom.coerceIn(90, 130)
        userAgentString = "$userAgentString Schifta-Android"
    }

    fun openFile(url: String) {
        scope.launch {
            val result = vm.downloadFile(url)
            val file = result.getOrNull()
            if (file == null) vm.say(result.exceptionOrNull()?.toUiText() ?: UiText.Res(R.string.file_failed)) else onFile(file)
        }
    }

    // Dateien, die die Seite selbst baut (blob:), gibt sie hier ab. Der Schlüssel
    // steht nur im Hauptfenster: fremde Rahmen (Karten) können nichts ablegen.
    val token = UUID.randomUUID().toString()
    web.addJavascriptInterface(
        object {
            @JavascriptInterface
            fun save(key: String, name: String, data: String) {
                if (key != token || data.length > 60_000_000) return
                scope.launch(Dispatchers.IO) {
                    val file = runCatching {
                        vm.newSharedFile(name).apply { writeBytes(Base64.decode(data.substringAfter(','), Base64.DEFAULT)) }
                    }.getOrNull()
                    launch(Dispatchers.Main) { if (file == null) vm.say(UiText.Res(R.string.file_failed)) else onFile(file) }
                }
            }
        },
        "SchiftaDateien",
    )
    // Dieselbe Sicherung für die Räder. Angetippte Felder erkennt die Seite an `data-rad`, das Geburtsdatum auch an `autocomplete=bday`.
    web.addJavascriptInterface(
        object {
            @JavascriptInterface
            fun open(key: String, kind: String, value: String) {
                if (key == token && kind in listOf("geburt", "land", "region")) web.post { onWheel(WheelAsk(kind, value.take(80))) }
            }
        },
        "StundelloRad",
    )
    val wheels = """
        (function(){if(window.__rad)return;window.__rad=1;var k='$token',now=null;
        function hit(t){if(!t||!t.closest)return null;var e=t.closest('[data-rad]')||t.closest('input[type=date][autocomplete=bday]');if(!e||e.disabled||e.readOnly)return null;return{e:e,k:e.getAttribute('data-rad')||'geburt'}}
        function halt(ev){var h=hit(ev.target);if(h&&h.k!=='region')ev.preventDefault()}
        document.addEventListener('mousedown',halt,true);
        document.addEventListener('click',function(ev){var h=hit(ev.target);if(!h)return;ev.preventDefault();ev.stopPropagation();now=h.k==='region'?null:h.e;if(h.e.blur)h.e.blur();StundelloRad.open(k,h.k,h.e.value||'')},true);
        window.__radSetzen=function(v){var f=now;now=null;if(!f)return;Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(f,v);f.dispatchEvent(new Event('input',{bubbles:true}));f.dispatchEvent(new Event('change',{bubbles:true}))};})()
    """.trimIndent()
    val hook = """
        (function(){if(window.__sd)return;window.__sd=1;var m={},k='$token',o=URL.createObjectURL;
        URL.createObjectURL=function(b){var u=o.call(URL,b);if(b instanceof Blob){m[u]=b;setTimeout(function(){delete m[u]},600000)}return u};
        function go(a){var h=a.href||'';if(!a.hasAttribute('download'))return false;
        if(h.indexOf('blob:')===0&&m[h]){var r=new FileReader();r.onload=function(){SchiftaDateien.save(k,a.download||'Datei',String(r.result))};r.readAsDataURL(m[h]);return true}
        if(h.indexOf('data:')===0){SchiftaDateien.save(k,a.download||'Datei',h);return true}return false}
        var c=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=function(){if(!go(this))c.call(this)};
        document.addEventListener('click',function(e){var a=e.target&&e.target.closest&&e.target.closest('a[download]');if(a&&go(a)){e.preventDefault()}},true);})()
    """.trimIndent()

    web.webViewClient = object : WebViewClient() {
        override fun onPageStarted(view: WebView, url: String?, favicon: Bitmap?) {
            view.evaluateJavascript(hook, null)
            view.evaluateJavascript(wheels, null)
        }

        override fun onPageCommitVisible(view: WebView, url: String?) {
            view.evaluateJavascript(hook, null)
            view.evaluateJavascript(wheels, null)
            onReady()
        }

        override fun onPageFinished(view: WebView, url: String?) {
            view.evaluateJavascript(hook, null)
            view.evaluateJavascript(wheels, null)
            onReady()
        }

        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
            // Karten im Rahmen dürfen fremd sein; die Seite selbst bleibt bei Stundello.
            if (!request.isForMainFrame) return false
            val url = request.url
            val path = url.path.orEmpty()
            val ours = url.scheme == SCHEME && url.host == HOST
            return when {
                ours && path.startsWith("/login") -> {
                    // Anmeldung abgelaufen: nie die Login-Seite der Website in der App zeigen.
                    onFailed()
                    vm.checkSession()
                    true
                }
                ours && (path.startsWith("/api/") || path.startsWith("/uploads/")) -> {
                    openFile(url.toString())
                    true
                }
                ours && (path == "/app" || path.startsWith("/app/") || path.startsWith("/r/")) -> false
                else -> {
                    if (url.scheme in listOf("https", "http", "mailto", "tel", "sms", "geo")) {
                        if (!Intents.openUrl(context, url.toString())) vm.say(UiText.Res(R.string.error_generic))
                    }
                    true
                }
            }
        }

        override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
            if (request.isForMainFrame) onFailed()
        }

        override fun onReceivedHttpError(view: WebView, request: WebResourceRequest, response: WebResourceResponse) {
            if (request.isForMainFrame && response.statusCode >= 400) onFailed()
        }

        /** Auf Geräten mit wenig Speicher beendet Android die Web-Anzeige: neu aufbauen statt abstürzen. */
        override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
            view.post { onGone() }
            return true
        }
    }

    web.webChromeClient = object : WebChromeClient() {
        private fun ask(message: String?, result: JsResult, confirm: Boolean): Boolean {
            val activity = context as? Activity
            if (activity == null || activity.isFinishing) {
                result.cancel()
                return true
            }
            val dialog = AlertDialog.Builder(context)
                .setMessage(message.orEmpty())
                .setPositiveButton(if (confirm) R.string.yes else R.string.ok) { _, _ -> result.confirm() }
                .setOnCancelListener { result.cancel() }
            if (confirm) dialog.setNegativeButton(R.string.cancel) { _, _ -> result.cancel() }
            dialog.show()
            return true
        }

        override fun onJsAlert(view: WebView, url: String?, message: String?, result: JsResult) = ask(message, result, confirm = false)
        override fun onJsConfirm(view: WebView, url: String?, message: String?, result: JsResult) = ask(message, result, confirm = true)

        override fun onShowFileChooser(view: WebView, callback: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean = onPick(callback, params)

        override fun onGeolocationPermissionsShowPrompt(origin: String, callback: GeolocationPermissions.Callback) {
            if (Uri.parse(origin).host != HOST) callback.invoke(origin, false, false) else onGeo { ok -> callback.invoke(origin, ok, false) }
        }

        /** Kamera geht über die Kamera-App, Mikrofon braucht hier keine Seite. */
        override fun onPermissionRequest(request: PermissionRequest) = request.deny()
    }

    web.setDownloadListener { url, _, _, _, _ ->
        if (Uri.parse(url).let { it.scheme == SCHEME && it.host == HOST }) openFile(url)
    }
    return web
}

private fun show(context: Context, vm: MainViewModel, file: File) {
    val mime = mimeOf(file)
    if (!Intents.openFile(context, file, mime) && !Intents.shareFile(context, file, mime, file.name)) vm.say(UiText.Res(R.string.file_failed))
}

/** Datei-Auswahl der Seite: Dateien, Fotos oder direkt die Kamera-App. */
private class FilePick {
    private var callback: ValueCallback<Array<Uri>>? = null
    private var photo: File? = null
    private var photoUri: Uri? = null

    fun start(
        context: Context,
        next: ValueCallback<Array<Uri>>,
        params: WebChromeClient.FileChooserParams,
        launch: (Intent) -> Boolean,
    ): Boolean {
        // Eine offene Auswahl muss beantwortet werden, sonst öffnet sich nie wieder eine.
        cancel()
        callback = next
        val types = params.acceptTypes.orEmpty().flatMap { it.split(',') }.map { it.trim() }.filter { it.isNotEmpty() }.map { t ->
            if (t.startsWith(".")) MimeTypeMap.getSingleton().getMimeTypeFromExtension(t.drop(1).lowercase()) ?: "*/*" else t
        }.distinct()
        val images = types.isEmpty() || types.any { it == "*/*" || it.startsWith("image/") }

        val camera = if (images) cameraIntent(context) else null
        // Will die Seite direkt die Kamera, fragt die App zuerst (Datenschutz, 31.12.2026). Bei „Abbrechen" bekommt die Seite ihre Antwort.
        if (params.isCaptureEnabled && camera != null) {
            de.schifta.app.ui.Intents.askCamera(context, denied = { cancel() }) { if (!launch(camera)) cancel() }
            return true
        }

        val pick = Intent(Intent.ACTION_GET_CONTENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType(types.singleOrNull() ?: "*/*")
            .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, params.mode == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE)
        if (types.size > 1 && "*/*" !in types) pick.putExtra(Intent.EXTRA_MIME_TYPES, types.toTypedArray())
        val chooser = Intent.createChooser(pick, context.getString(R.string.choose_file))
        if (camera != null) chooser.putExtra(Intent.EXTRA_INITIAL_INTENTS, arrayOf(camera))
        if (launch(chooser)) return true
        cancel()
        return true
    }

    private fun cameraIntent(context: Context): Intent? = runCatching {
        val dir = File(context.cacheDir, "shared").apply { mkdirs() }
        val file = File(dir, "foto-${System.currentTimeMillis()}.jpg")
        val uri = FileProvider.getUriForFile(context, context.packageName + ".files", file)
        photo = file
        photoUri = uri
        Intent(MediaStore.ACTION_IMAGE_CAPTURE)
            .putExtra(MediaStore.EXTRA_OUTPUT, uri)
            .addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_READ_URI_PERMISSION)
            .apply { clipData = android.content.ClipData.newRawUri("", uri) }
    }.getOrNull()

    fun finish(ok: Boolean, data: Intent?) {
        val clip = data?.clipData
        val uris = when {
            !ok -> emptyList()
            (photo?.length() ?: 0L) > 0L -> listOfNotNull(photoUri)
            clip != null && clip.itemCount > 0 -> (0 until clip.itemCount).mapNotNull { clip.getItemAt(it).uri }
            else -> listOfNotNull(data?.data)
        }
        callback?.onReceiveValue(if (uris.isEmpty()) null else uris.toTypedArray())
        clear()
    }

    fun cancel() {
        callback?.onReceiveValue(null)
        clear()
    }

    private fun clear() {
        callback = null
        photo = null
        photoUri = null
    }
}
