package de.schifta.app

import android.content.Intent
import android.os.Bundle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.appcompat.app.AppCompatActivity
import de.schifta.app.core.Countdown
import de.schifta.app.core.GoogleLogin
import de.schifta.app.ui.MainViewModel
import de.schifta.app.ui.SchiftaRoot
import de.schifta.app.ui.theme.SchiftaTheme

/** Die eine Activity. Alles Weitere ist Compose. */
class MainActivity : AppCompatActivity() {
    private val vm: MainViewModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        // Inhalt läuft bis unter Status- und Navigationsleiste; die Ansichten halten die Ränder selbst ein.
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
        vm.listenGoogle()
        GoogleLogin.handle(this, intent?.data)
        // Beim Drehen kommt derselbe Aufruf noch einmal, dann nicht erneut fragen.
        if (savedInstanceState == null) {
            vm.wantStart(intent?.getStringExtra(Countdown.START))
            vm.wantSign(intent?.data)
        }
        setContent {
            SchiftaTheme {
                SchiftaRoot(vm)
            }
        }
    }

    /** Rückweg der Google-Anmeldung aus dem Browser (`schifta://auth`). */
    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        GoogleLogin.handle(this, intent.data)
        vm.wantStart(intent.getStringExtra(Countdown.START))
        vm.wantSign(intent.data)
    }
}
