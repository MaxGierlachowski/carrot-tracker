package io.mxgi.playupdates

import android.app.Activity
import android.content.Context
import android.os.Build
import com.google.android.gms.tasks.Task
import com.google.android.play.core.appupdate.AppUpdateManager
import com.google.android.play.core.appupdate.AppUpdateManagerFactory
import com.google.android.play.core.appupdate.AppUpdateOptions
import com.google.android.play.core.install.InstallStateUpdatedListener
import com.google.android.play.core.install.model.AppUpdateType
import com.google.android.play.core.install.model.InstallStatus
import com.google.android.play.core.install.model.UpdateAvailability
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

private const val DOWNLOADED = "downloaded"

/** Google's Play In-App Updates API, flexible flow only. When to ask is decided in src/lib/updates.ts. */
class PlayUpdatesModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private var manager: AppUpdateManager? = null

  private fun manager(): AppUpdateManager =
    manager ?: AppUpdateManagerFactory.create(context).also {
      it.registerListener(listener)
      manager = it
    }

  private val listener = InstallStateUpdatedListener { state ->
    if (state.installStatus() == InstallStatus.DOWNLOADED) sendEvent(DOWNLOADED)
  }

  override fun definition() = ModuleDefinition {
    Name("PlayUpdates")

    Events(DOWNLOADED)

    OnDestroy {
      manager?.unregisterListener(listener)
      manager = null
    }

    /** The package that installed this copy, "com.android.vending" for Google Play, null for none. */
    Function("getInstaller") { installer() }

    AsyncFunction("check") { promise: Promise ->
      manager().appUpdateInfo.settle(promise) { info ->
        mapOf(
          "versionCode" to info.availableVersionCode(),
          "isAvailable" to (info.updateAvailability() == UpdateAvailability.UPDATE_AVAILABLE),
          "isFlexibleAllowed" to info.isUpdateTypeAllowed(AppUpdateType.FLEXIBLE),
          "isDownloaded" to (info.installStatus() == InstallStatus.DOWNLOADED),
        )
      }
    }.runOnQueue(Queues.MAIN)

    /** Google's dialog. The download then runs in the background and ends with the event above. */
    AsyncFunction("start") { promise: Promise ->
      val activity = appContext.currentActivity ?: throw Exceptions.MissingActivity()
      val manager = manager()
      // An AppUpdateInfo starts one flow only, so this asks for a fresh one.
      manager.appUpdateInfo
        .onSuccessTask { info ->
          manager.startUpdateFlow(info, activity, AppUpdateOptions.defaultOptions(AppUpdateType.FLEXIBLE))
        }
        .settle(promise) { result ->
          when (result) {
            Activity.RESULT_OK -> "accepted"
            Activity.RESULT_CANCELED -> "declined"
            else -> "failed"
          }
        }
    }.runOnQueue(Queues.MAIN)

    /** Installs the downloaded update, which restarts the app. */
    AsyncFunction("restart") { promise: Promise ->
      manager().completeUpdate().settle(promise) { null }
    }.runOnQueue(Queues.MAIN)
  }

  private fun installer(): String? =
    runCatching {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
        context.packageManager.getInstallSourceInfo(context.packageName).installingPackageName
      } else {
        @Suppress("DEPRECATION")
        context.packageManager.getInstallerPackageName(context.packageName)
      }
    }.getOrNull()

  private fun <T> Task<T>.settle(promise: Promise, answer: (T) -> Any?) {
    addOnSuccessListener { promise.resolve(answer(it)) }
    addOnFailureListener { promise.reject("ERR_PLAY_UPDATES", it.message, it) }
    addOnCanceledListener { promise.reject("ERR_PLAY_UPDATES", "Cancelled", null) }
  }
}
