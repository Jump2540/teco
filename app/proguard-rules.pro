-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

-keep class com.aurora.reservation.ServerEndpointDetector$DetectResult { *; }
-keep class com.aurora.reservation.ServerEndpointConfig { *; }
-keep class com.aurora.reservation.PingResult { *; }
-keep class com.aurora.reservation.AgentSwarmConfig { *; }
-keep class com.aurora.reservation.AgentWorkerSnapshot { *; }
-keep class com.aurora.reservation.AgentSwarmSnapshot { *; }
-keepattributes *Annotation*
