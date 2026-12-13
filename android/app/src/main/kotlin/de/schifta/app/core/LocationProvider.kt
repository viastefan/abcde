package de.schifta.app.core

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import androidx.core.content.ContextCompat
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
 * Ohne Erlaubnis, ohne Play-Dienste oder ohne Empfang kommt `null` zurück;
 * die Schicht wird dann ohne Standort erfasst.
 */
class LocationProvider(private val context: Context) {

    fun hasPermission(): Boolean =
        ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED ||
            ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED

    @SuppressLint("MissingPermission")
    suspend fun current(timeoutMs: Long = 8000): GeoPoint? {
        if (!hasPermission()) return null
        val available = runCatching {
            GoogleApiAvailability.getInstance().isGooglePlayServicesAvailable(context) == ConnectionResult.SUCCESS
        }.getOrDefault(false)
        if (!available) return null
        val client = LocationServices.getFusedLocationProviderClient(context)
        val fresh = withTimeoutOrNull(timeoutMs) {
            suspendCancellableCoroutine<GeoPoint?> { cont ->
                val cancel = CancellationTokenSource()
                cont.invokeOnCancellation { cancel.cancel() }
                try {
                    client.getCurrentLocation(Priority.PRIORITY_HIGH_ACCURACY, cancel.token)
                        .addOnSuccessListener { loc ->
                            if (cont.isActive) {
                                cont.resume(
                                    loc?.let { GeoPoint(it.latitude, it.longitude, if (it.hasAccuracy()) it.accuracy.toDouble() else null) },
                                )
                            }
                        }
                        .addOnFailureListener { if (cont.isActive) cont.resume(null) }
                } catch (e: SecurityException) {
                    if (cont.isActive) cont.resume(null)
                }
            }
        }
        if (fresh != null) return fresh
        // Kein frischer Fix in der Zeit: der zuletzt bekannte Ort, falls er ganz frisch ist.
        return withTimeoutOrNull(2000) {
            suspendCancellableCoroutine<GeoPoint?> { cont ->
                try {
                    client.lastLocation
                        .addOnSuccessListener { loc ->
                            if (cont.isActive) {
                                // Nur ein Ort der letzten zwei Minuten zählt — ein alter Ort wäre eine falsche Angabe.
                                val recent = loc != null && System.currentTimeMillis() - loc.time < 120_000
                                cont.resume(
                                    if (recent && loc != null) {
                                        GeoPoint(loc.latitude, loc.longitude, if (loc.hasAccuracy()) loc.accuracy.toDouble() else null)
                                    } else {
                                        null
                                    },
                                )
                            }
                        }
                        .addOnFailureListener { if (cont.isActive) cont.resume(null) }
                } catch (e: SecurityException) {
                    if (cont.isActive) cont.resume(null)
                }
            }
        }
    }
}
