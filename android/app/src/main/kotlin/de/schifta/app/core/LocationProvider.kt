package de.schifta.app.core

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationManager
import android.os.Build
import android.os.CancellationSignal
import android.os.SystemClock
import androidx.core.content.ContextCompat
import androidx.core.location.LocationManagerCompat
import com.google.android.gms.common.ConnectionResult
import com.google.android.gms.common.GoogleApiAvailability
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import com.google.android.gms.tasks.CancellationTokenSource
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withTimeoutOrNull
import kotlin.coroutines.resume

/**
 * Ein einzelner Standort im Moment von Schichtstart oder Schichtende —
 * nur solange die App offen ist, nie im Hintergrund, nie als Verlauf.
 * Ohne Erlaubnis oder ohne Empfang kommt `null` zurück;
 * die Schicht wird dann ohne Standort erfasst.
 */
class LocationProvider(private val context: Context) {

    fun hasPermission(): Boolean =
        ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED ||
            ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED

    /** Ist der Standort am Handy überhaupt eingeschaltet? Die Erlaubnis allein reicht dafür nicht. */
    fun isOn(): Boolean =
        (context.getSystemService(Context.LOCATION_SERVICE) as? LocationManager)?.let(LocationManagerCompat::isLocationEnabled) ?: false

    private fun point(loc: Location): GeoPoint {
        // Ein künstlicher Standort (Fake-GPS) geht mit, aber gekennzeichnet: die Leitung sieht es im Protokoll.
        @Suppress("DEPRECATION")
        val mock = if (Build.VERSION.SDK_INT >= 31) loc.isMock else loc.isFromMockProvider
        return GeoPoint(loc.latitude, loc.longitude, if (loc.hasAccuracy()) loc.accuracy.toDouble() else null, simulated = if (mock) true else null)
    }

    suspend fun current(timeoutMs: Long = 8000): GeoPoint? {
        if (!hasPermission()) return null
        val google = runCatching {
            GoogleApiAvailability.getInstance().isGooglePlayServicesAvailable(context) == ConnectionResult.SUCCESS
        }.getOrDefault(false)
        val found = if (google) fromGoogle(timeoutMs) else null
        // Handys ohne Google-Dienste (zum Beispiel Huawei): der Standort des Geräts selbst.
        return (found ?: fromDevice(timeoutMs))?.let(::point)
    }

    @SuppressLint("MissingPermission")
    private suspend fun fromGoogle(timeoutMs: Long): Location? {
        val client = LocationServices.getFusedLocationProviderClient(context)
        val cancel = CancellationTokenSource()
        val fresh = withTimeoutOrNull(timeoutMs) {
            suspendCancellableCoroutine<Location?> { cont ->
                cont.invokeOnCancellation { cancel.cancel() }
                try {
                    client.getCurrentLocation(Priority.PRIORITY_HIGH_ACCURACY, cancel.token)
                        .addOnSuccessListener { loc -> if (cont.isActive) cont.resume(loc) }
                        .addOnFailureListener { if (cont.isActive) cont.resume(null) }
                } catch (e: SecurityException) {
                    if (cont.isActive) cont.resume(null)
                }
            }
        }
        if (fresh != null) return fresh
        // Kein frischer Fix in der Zeit: der zuletzt bekannte Ort, falls er ganz frisch ist.
        return withTimeoutOrNull(2000) {
            suspendCancellableCoroutine<Location?> { cont ->
                try {
                    client.lastLocation
                        .addOnSuccessListener { loc -> if (cont.isActive) cont.resume(recent(loc)) }
                        .addOnFailureListener { if (cont.isActive) cont.resume(null) }
                } catch (e: SecurityException) {
                    if (cont.isActive) cont.resume(null)
                }
            }
        }
    }

    /** Nur ein Ort der letzten zwei Minuten zählt: ein alter Ort wäre eine falsche Angabe. */
    private fun recent(loc: Location?): Location? =
        loc?.takeIf { SystemClock.elapsedRealtimeNanos() - it.elapsedRealtimeNanos < 120_000_000_000L }

    @SuppressLint("MissingPermission")
    private suspend fun fromDevice(timeoutMs: Long): Location? {
        val manager = context.getSystemService(Context.LOCATION_SERVICE) as? LocationManager ?: return null
        val sources = listOf(LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER)
            .filter { runCatching { manager.isProviderEnabled(it) }.getOrDefault(false) }
        if (sources.isEmpty()) return null
        val stop = CancellationSignal()
        val fresh = withTimeoutOrNull(timeoutMs) {
            suspendCancellableCoroutine<Location?> { cont ->
                cont.invokeOnCancellation { stop.cancel() }
                sources.forEach { source ->
                    runCatching {
                        LocationManagerCompat.getCurrentLocation(manager, source, stop, ContextCompat.getMainExecutor(context)) { loc ->
                            if (loc != null && cont.isActive) {
                                cont.resume(loc)
                                stop.cancel()
                            }
                        }
                    }
                }
            }
        }
        return fresh ?: sources.firstNotNullOfOrNull { source -> recent(runCatching { manager.getLastKnownLocation(source) }.getOrNull()) }
    }
}
