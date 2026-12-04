package com.aurora.reservation

import android.app.AlarmManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.PowerManager

/**
 * Receives exact reservation alarms and OS lifecycle broadcasts, delegating work
 * to StellaReservationService while safely scoping its short WakeLock in try/finally
 * and capturing Android background execution policy restrictions transparently.
 */
class StellaAlarmReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent?) {
        val action = intent?.action ?: return
        val needsWakeLock = action == ACTION_EXECUTE_ALARM ||
            action == ACTION_PREWARM_ALARM ||
            StellaReservationService.getPrefs(context).getBoolean(StellaReservationService.KEY_IS_SCHEDULED, false)
        var wakeLock: PowerManager.WakeLock? = null
        try {
            if (needsWakeLock) {
                val pm = context.getSystemService(Context.POWER_SERVICE) as PowerManager
                wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Teco::AlarmReceiverWakeLock").apply {
                    setReferenceCounted(false)
                    acquire(30_000L)
                }
            }
            when (action) {
                ACTION_EXECUTE_ALARM -> {
                    dispatchServiceAction(context, StellaReservationService.ACTION_EXECUTE_SCHEDULED_BATCH)
                }
                ACTION_PREWARM_ALARM -> {
                    dispatchServiceAction(context, StellaReservationService.ACTION_PREWARM_BATCH)
                }
                Intent.ACTION_BOOT_COMPLETED -> {
                    StellaReservationService.restoreScheduleOnBoot(context, fromBootBroadcast = true)
                }
                Intent.ACTION_MY_PACKAGE_REPLACED,
                AlarmManager.ACTION_SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED,
                Intent.ACTION_TIME_CHANGED,
                Intent.ACTION_TIMEZONE_CHANGED -> {
                    StellaReservationService.restoreScheduleOnBoot(context, fromBootBroadcast = false)
                }
            }
        } finally {
            try {
                if (wakeLock?.isHeld == true) {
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
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(serviceIntent)
            } else {
                context.startService(serviceIntent)
            }
        } catch (e: Exception) {
            val prefs = StellaReservationService.getPrefs(context)
            val errDetail = "OS 백그라운드 실행 제한으로 서비스 시작이 차단되었습니다 (${e.javaClass.simpleName}: ${e.message ?: "제한됨"})"
            AndroidRuntimePolicy.recordPolicyError(prefs, errDetail)
            if (serviceAction == StellaReservationService.ACTION_EXECUTE_SCHEDULED_BATCH) {
                StellaReservationService.recordPolicyBlockedSchedule(context, errDetail)
            }
        }
    }

    companion object {
        const val ACTION_EXECUTE_ALARM = "com.aurora.reservation.ACTION_EXECUTE_ALARM"
        const val ACTION_PREWARM_ALARM = "com.aurora.reservation.ACTION_PREWARM_ALARM"
    }
}
