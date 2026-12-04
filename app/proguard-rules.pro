-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
-keep class com.aurora.reservation.MainActivity$AndroidBridge { *; }
-keep class com.aurora.reservation.ServerEndpointDetector$DetectResult { *; }
-keep class com.aurora.reservation.ServerEndpointConfig { *; }
-keep class com.aurora.reservation.PingResult { *; }
-keep class com.aurora.reservation.BookingVerificationResult { *; }
-keep class com.aurora.reservation.AvailableSlotsResult { *; }
-keep class com.aurora.reservation.AccountSecretStatus { *; }
-keep class com.aurora.reservation.RuntimePolicySnapshot { *; }
-keep class com.aurora.reservation.AndroidRuntimePolicy$NetworkStateSnapshot { *; }
-keep class com.aurora.reservation.AgentSwarmConfig { *; }
-keep class com.aurora.reservation.AgentWorkerSnapshot { *; }
-keep class com.aurora.reservation.AgentSwarmSnapshot { *; }
-keep class com.aurora.reservation.AppUpdateConfig { *; }
-keep class com.aurora.reservation.AppUpdateManifest { *; }
-keep class com.aurora.reservation.AppUpdateCheckResult { *; }
-keep class com.aurora.reservation.AppUpdateProgress { *; }
-keepattributes *Annotation*
