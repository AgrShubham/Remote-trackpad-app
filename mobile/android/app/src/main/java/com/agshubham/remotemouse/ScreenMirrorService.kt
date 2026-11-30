package com.agshubham.remotemouse

import android.app.Activity
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Bitmap
import android.graphics.PixelFormat
import android.hardware.display.DisplayManager
import android.hardware.display.VirtualDisplay
import android.media.ImageReader
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.IBinder
import android.util.DisplayMetrics
import android.view.WindowManager
import androidx.core.app.NotificationCompat
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import okio.ByteString.Companion.toByteString
import java.io.ByteArrayOutputStream
import java.util.concurrent.TimeUnit

class ScreenMirrorService : Service() {

    companion object {
        const val CHANNEL_ID = "remote_trackpad_mirror"
        const val NOTIFICATION_ID = 7001
        const val ACTION_START = "com.agshubham.remotemouse.MIRROR_START"
        const val ACTION_STOP = "com.agshubham.remotemouse.MIRROR_STOP"
        const val ACTION_SET_PAUSED = "com.agshubham.remotemouse.MIRROR_SET_PAUSED"

        const val EXTRA_RESULT_CODE = "result_code"
        const val EXTRA_RESULT_DATA = "result_data"
        const val EXTRA_WS_URL = "ws_url"
        const val EXTRA_MAX_WIDTH = "max_width"
        const val EXTRA_QUALITY = "quality"
        const val EXTRA_PAUSED = "paused"

        @Volatile
        var isRunning = false
            private set

        @Volatile
        var isPaused = false
            private set

        var stateListener: ((active: Boolean, paused: Boolean, fps: Int, error: String?) -> Unit)? = null
    }

    private var mediaProjection: MediaProjection? = null
    private var virtualDisplay: VirtualDisplay? = null
    private var imageReader: ImageReader? = null
    private var handlerThread: HandlerThread? = null
    private var handler: Handler? = null

    private var webSocket: WebSocket? = null
    private val httpClient = OkHttpClient.Builder()
        .connectTimeout(5, TimeUnit.SECONDS)
        .readTimeout(0, TimeUnit.MILLISECONDS)
        .build()

    private var targetWidth = 720
    private var targetHeight = 1280
    private var jpegQuality = 68
    private var lastFrameSentAt = 0L
    private var fpsCounter = 0
    private var fpsWindowStart = System.currentTimeMillis()
    private var currentFps = 0

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP -> {
                stopMirroring()
                return START_NOT_STICKY
            }
            ACTION_SET_PAUSED -> {
                isPaused = intent.getBooleanExtra(EXTRA_PAUSED, false)
                notifyState(isRunning, isPaused, currentFps, null)
                return START_STICKY
            }
            ACTION_START -> {
                val resultCode = intent.getIntExtra(EXTRA_RESULT_CODE, Activity.RESULT_CANCELED)
                val resultData: Intent? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    intent.getParcelableExtra(EXTRA_RESULT_DATA, Intent::class.java)
                } else {
                    @Suppress("DEPRECATION")
                    intent.getParcelableExtra(EXTRA_RESULT_DATA)
                }
                val wsUrl = intent.getStringExtra(EXTRA_WS_URL)
                val maxWidth = intent.getIntExtra(EXTRA_MAX_WIDTH, 720)
                jpegQuality = intent.getIntExtra(EXTRA_QUALITY, 68).coerceIn(35, 92)

                if (resultCode != Activity.RESULT_OK || resultData == null || wsUrl.isNullOrEmpty()) {
                    stopSelf()
                    return START_NOT_STICKY
                }

                startForegroundWithNotification()
                startProjection(resultCode, resultData, wsUrl, maxWidth)
                return START_STICKY
            }
        }
        return START_NOT_STICKY
    }

    private fun startForegroundWithNotification() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            val channel = NotificationChannel(
                CHANNEL_ID,
                "Screen Mirroring",
                NotificationManager.IMPORTANCE_LOW
            )
            nm.createNotificationChannel(channel)
        }

        val stopIntent = Intent(this, ScreenMirrorService::class.java).apply {
            action = ACTION_STOP
        }
        val stopPending = PendingIntent.getService(
            this,
            0,
            stopIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val notification: Notification = NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("Remote Trackpad Pro")
            .setContentText("Screen Mirroring active on PC")
            .setSmallIcon(R.mipmap.ic_launcher)
            .setOngoing(true)
            .addAction(0, "Stop Mirroring", stopPending)
            .build()

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(
                NOTIFICATION_ID,
                notification,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION
            )
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }
    }

    private fun startProjection(resultCode: Int, resultData: Intent, wsUrl: String, maxWidth: Int) {
        cleanupProjection()

        val wm = getSystemService(Context.WINDOW_SERVICE) as WindowManager
        val metrics = DisplayMetrics()
        @Suppress("DEPRECATION")
        wm.defaultDisplay.getRealMetrics(metrics)

        val srcW = metrics.widthPixels.coerceAtLeast(360)
        val srcH = metrics.heightPixels.coerceAtLeast(360)
        val scale = (maxWidth.toFloat() / minOf(srcW, srcH).toFloat()).coerceAtMost(1.0f)
        targetWidth = ((srcW * scale).toInt() / 2) * 2
        targetHeight = ((srcH * scale).toInt() / 2) * 2
        val density = metrics.densityDpi

        handlerThread = HandlerThread("ScreenMirrorThread").apply { start() }
        handler = Handler(handlerThread!!.looper)

        val projectionManager = getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
        val projection = projectionManager.getMediaProjection(resultCode, resultData)
        mediaProjection = projection

        projection.registerCallback(object : MediaProjection.Callback() {
            override fun onStop() {
                stopMirroring()
            }
        }, handler)

        connectWebSocket(wsUrl)

        val reader = ImageReader.newInstance(targetWidth, targetHeight, PixelFormat.RGBA_8888, 2)
        imageReader = reader
        reader.setOnImageAvailableListener({ r ->
            processImage(r)
        }, handler)

        virtualDisplay = projection.createVirtualDisplay(
            "RemoteTrackpadMirror",
            targetWidth,
            targetHeight,
            density,
            DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,
            reader.surface,
            null,
            handler
        )

        isRunning = true
        isPaused = false
        notifyState(true, false, 0, null)
    }

    private fun connectWebSocket(wsUrl: String) {
        val request = Request.Builder().url(wsUrl).build()
        webSocket = httpClient.newWebSocket(request, object : WebSocketListener() {
            override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
                notifyState(isRunning, isPaused, currentFps, t.message ?: "Stream connection lost")
            }

            override fun onClosed(webSocket: WebSocket, code: Int, reason: String) {
                if (isRunning) {
                    notifyState(isRunning, isPaused, currentFps, null)
                }
            }
        })
    }

    private fun processImage(reader: ImageReader) {
        val image = try {
            reader.acquireLatestImage()
        } catch (_: Exception) {
            null
        } ?: return

        try {
            if (!isRunning || isPaused) return
            val ws = webSocket ?: return
            val now = System.currentTimeMillis()
            if (now - lastFrameSentAt < 28L) return // ~35fps cap
            if (ws.queueSize() > 262_144L) return // drop frame if network is congested

            val plane = image.planes[0]
            val buffer = plane.buffer
            val pixelStride = plane.pixelStride
            val rowStride = plane.rowStride
            val rowPadding = rowStride - pixelStride * targetWidth

            val bitmapWidth = targetWidth + rowPadding / pixelStride
            val rawBitmap = Bitmap.createBitmap(bitmapWidth, targetHeight, Bitmap.Config.ARGB_8888)
            rawBitmap.copyPixelsFromBuffer(buffer)

            val cropped = if (rowPadding == 0) {
                rawBitmap
            } else {
                Bitmap.createBitmap(rawBitmap, 0, 0, targetWidth, targetHeight).also {
                    rawBitmap.recycle()
                }
            }

            val baos = ByteArrayOutputStream()
            cropped.compress(Bitmap.CompressFormat.JPEG, jpegQuality, baos)
            cropped.recycle()

            val bytes = baos.toByteArray()
            ws.send(bytes.toByteString(0, bytes.size))
            lastFrameSentAt = now

            fpsCounter++
            if (now - fpsWindowStart >= 1000L) {
                currentFps = fpsCounter
                fpsCounter = 0
                fpsWindowStart = now
                notifyState(isRunning, isPaused, currentFps, null)
            }
        } catch (_: Exception) {
        } finally {
            image.close()
        }
    }

    private fun notifyState(active: Boolean, paused: Boolean, fps: Int, error: String?) {
        stateListener?.invoke(active, paused, fps, error)
    }

    private fun cleanupProjection() {
        try {
            webSocket?.close(1000, "Stopped")
        } catch (_: Exception) {}
        webSocket = null

        try {
            virtualDisplay?.release()
        } catch (_: Exception) {}
        virtualDisplay = null

        try {
            imageReader?.setOnImageAvailableListener(null, null)
            imageReader?.close()
        } catch (_: Exception) {}
        imageReader = null

        try {
            mediaProjection?.stop()
        } catch (_: Exception) {}
        mediaProjection = null

        try {
            handlerThread?.quitSafely()
        } catch (_: Exception) {}
        handlerThread = null
        handler = null
    }

    private fun stopMirroring() {
        isRunning = false
        isPaused = false
        currentFps = 0
        cleanupProjection()
        notifyState(false, false, 0, null)
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    override fun onDestroy() {
        isRunning = false
        isPaused = false
        cleanupProjection()
        super.onDestroy()
    }
}

