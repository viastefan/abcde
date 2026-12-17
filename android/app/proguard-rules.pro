# Stundello — R8-Regeln (Release).

# kotlinx.serialization: Serializer der eigenen Modelle behalten.
-keepattributes *Annotation*, InnerClasses, Signature, RuntimeVisibleAnnotations, AnnotationDefault
-dontnote kotlinx.serialization.**
-keepclassmembers class de.schifta.app.** {
    *** Companion;
}
-keepclasseswithmembers class de.schifta.app.** {
    kotlinx.serialization.KSerializer serializer(...);
}
-keep,includedescriptorclasses class de.schifta.app.**$$serializer { *; }
-if @kotlinx.serialization.Serializable class **
-keepclassmembers class <1> {
    static <1>$Companion Companion;
}

# OkHttp / Okio (liefern eigene Regeln mit; nur Warnungen dämpfen).
-dontwarn okhttp3.internal.platform.**
-dontwarn org.conscrypt.**
-dontwarn org.bouncycastle.**
-dontwarn org.openjsse.**
