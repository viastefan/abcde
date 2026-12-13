package de.schifta.app

import android.app.Application
import de.schifta.app.core.ApiClient
import de.schifta.app.core.Cache
import de.schifta.app.core.LocationProvider
import de.schifta.app.core.SessionStore
import de.schifta.app.core.Settings
import okhttp3.HttpUrl.Companion.toHttpUrl

/** Hält die wenigen gemeinsamen Bausteine der App (kein DI-Framework nötig). */
class SchiftaApp : Application() {
    lateinit var settings: Settings
        private set
    lateinit var session: SessionStore
        private set
    lateinit var api: ApiClient
        private set
    lateinit var cache: Cache
        private set
    lateinit var location: LocationProvider
        private set

    override fun onCreate() {
        super.onCreate()
        settings = Settings(this)
        // Vor dem ersten Bild: gewählte Darstellung setzen, damit nichts umspringt.
        settings.applyTheme()
        session = SessionStore(this, BuildConfig.BASE_URL.toHttpUrl())
        api = ApiClient(BuildConfig.BASE_URL, session)
        cache = Cache(this)
        location = LocationProvider(this)
    }
}
