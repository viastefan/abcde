package de.schifta.app

import android.os.Bundle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.appcompat.app.AppCompatActivity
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
        setContent {
            SchiftaTheme {
                SchiftaRoot(vm)
            }
        }
    }
}
