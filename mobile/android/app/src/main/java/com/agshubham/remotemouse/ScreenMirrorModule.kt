package com.agshubham.remotemouse

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.media.projection.MediaProjectionManager
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.BaseActivityEventListener
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule

class ScreenMirrorModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    companion object {
        private const val REQUEST_MEDIA_PROJECTION = 9101
    }

    private var pendingPromise: Promise? = null
    private var pendingWsUrl: String = ""
    private var pendingMaxWidth: Int = 720
    private var pendingQuality: Int = 68

    private val activityListener = object : BaseActivityEventListener() {
        override fun onActivityResult(
            activity: Activity,
            requestCode: Int,
            resultCode: Int,
            data: Intent?
        ) {
            if (requestCode != REQUEST_MEDIA_PROJECTION) return
            val promise = pendingPromise
            pendingPromise = null

            if (resultCode == Activity.RESULT_OK && data != null) {
                val serviceIntent = Intent(reactContext, ScreenMirrorService::class.java).apply {
                    action = ScreenMirrorService.ACTION_START
                    putExtra(ScreenMirrorService.EXTRA_RESULT_CODE, resultCode)
                    putExtra(ScreenMirrorService.EXTRA_RESULT_DATA, data)
                    putExtra(ScreenMirrorService.EXTRA_WS_URL, pendingWsUrl)
                    putExtra(ScreenMirrorService.EXTRA_MAX_WIDTH, pendingMaxWidth)
                    putExtra(ScreenMirrorService.EXTRA_QUALITY, pendingQuality)
                }
                ContextCompat.startForegroundService(reactContext, serviceIntent)
                promise?.resolve(true)
            } else {
                promise?.reject("PERMISSION_DENIED", "Screen capture permission was denied")
            }
        }
    }

    init {
        reactContext.addActivityEventListener(activityListener)
        ScreenMirrorService.stateListener = { active, paused, fps, error ->
            val map = Arguments.createMap().apply {
                putBoolean("active", active)
                putBoolean("paused", paused)
                putInt("fps", fps)
                if (error != null) putString("error", error) else putNull("error")
            }
            if (reactContext.hasActiveReactInstance()) {
                reactContext
                    .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                    .emit("onMirrorStateChanged", map)
            }
        }
    }

    override fun getName(): String = "ScreenMirrorModule"

    @ReactMethod
    fun startMirror(wsUrl: String, maxWidth: Int, quality: Int, promise: Promise) {
        val activity = reactContext.currentActivity
        if (activity == null) {
            promise.reject("NO_ACTIVITY", "No active activity available to request screen capture")
            return
        }
        pendingPromise = promise
        pendingWsUrl = wsUrl
        pendingMaxWidth = maxWidth
        pendingQuality = quality

        val projectionManager =
            reactContext.getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
        activity.startActivityForResult(
            projectionManager.createScreenCaptureIntent(),
            REQUEST_MEDIA_PROJECTION
        )
    }

    @ReactMethod
    fun stopMirror() {
        val intent = Intent(reactContext, ScreenMirrorService::class.java).apply {
            action = ScreenMirrorService.ACTION_STOP
        }
        reactContext.startService(intent)
    }

    @ReactMethod
    fun setPaused(paused: Boolean) {
        if (!ScreenMirrorService.isRunning) return
        val intent = Intent(reactContext, ScreenMirrorService::class.java).apply {
            action = ScreenMirrorService.ACTION_SET_PAUSED
            putExtra(ScreenMirrorService.EXTRA_PAUSED, paused)
        }
        reactContext.startService(intent)
    }

    @ReactMethod
    fun getState(promise: Promise) {
        val map = Arguments.createMap().apply {
            putBoolean("active", ScreenMirrorService.isRunning)
            putBoolean("paused", ScreenMirrorService.isPaused)
        }
        promise.resolve(map)
    }

    @ReactMethod
    fun addListener(eventName: String) {}

    @ReactMethod
    fun removeListeners(count: Int) {}
}
