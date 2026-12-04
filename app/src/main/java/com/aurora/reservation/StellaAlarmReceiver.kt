package com.aurora.reservation

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.PowerManager

/**
 * Receives exact reservation alarms and BOOT_COMPLETED broadcasts, delegating work
 * to StellaReservationService while safely scoping its short WakeLock in try/finally.
 */
class StellaAlarmReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent?) {
        val pm = context.getSystemService(Context.POWER_SERVICE) as PowerManager
        val wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Teco::AlarmReceiverWakeLock")
        try {
            wakeLock.acquire(30_000L)
            when (intent?.action) {
                ACTION_EXECUTE_ALARM -> {
                    dispatchServiceAction(context, StellaReservationService.ACTION_EXECUTE_SCHEDULED_BATCH)
                }
                ACTION_PREWARM_ALARM -> {
                    dispatchServiceAction(context, StellaReservationService.ACTION_PREWARM_BATCH)
                }
                Intent.ACTION_BOOT_COMPLETED -> {
                    StellaReservationService.restoreScheduleOnBoot(context, fromBootBroadcast = true)
                }
                Intent.ACTION_MY_PACKAGE_REPLACED -> {
                    StellaReservationService.restoreScheduleOnBoot(context, fromBootBroadcast = false)
                }
            }
        } finally {
            try {
                if (wakeLock.isHeld) {
                    wakeLock.release()
                }
            } catch (_: Exception) {
            }
        }
    }

    private fun dispatchServiceAction(context: Context, serviceAction: String) {
        val serviceIntent = Intent(context, StellaReservationService::class.java).apply {
            action = serviceAction
        }
        runCatching {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(serviceIntent)
            } else {
                context.startService(serviceIntent)
            }
        }
    }

    companion object {
        const val ACTION_EXECUTE_ALARM = "com.aurora.reservation.ACTION_EXECUTE_ALARM"
        const val ACTION_PREWARM_ALARM = "com.aurora.reservation.ACTION_PREWARM_ALARM"
    }
}
