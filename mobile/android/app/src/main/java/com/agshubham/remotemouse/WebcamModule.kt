package com.agshubham.remotemouse

import android.graphics.Bitmap
import android.graphics.ImageFormat
import android.graphics.Matrix
import android.graphics.Rect
import android.graphics.YuvImage
import android.util.Size
import androidx.camera.core.Camera
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageProxy
import androidx.camera.core.Preview
import androidx.camera.core.resolutionselector.ResolutionSelector
import androidx.camera.core.resolutionselector.ResolutionStrategy
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.core.content.ContextCompat
import androidx.lifecycle.LifecycleOwner
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import okio.ByteString.Companion.toByteString
import java.io.ByteArrayOutputStream
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

object WebcamSession {
    var previewView: PreviewView? = null
    var active = false
    var facing = "front"
    var torchEnabled = false
    var mirrorHorizontal = true
    var targetWidth = 1280
    var targetHeight = 720
    var jpegQuality = 72
    var currentFps = 0
}

class WebcamModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    private val cameraExecutor = Executors.newSingleThreadExecutor()
    private val httpClient = OkHttpClient.Builder()
        .connectTimeout(5, TimeUnit.SECONDS)
        .readTimeout(0, TimeUnit.MILLISECONDS)
        .build()

    private var cameraProvider: ProcessCameraProvider? = null
    private var camera: Camera? = null
    private var webSocket: WebSocket? = null
    private var wsUrl: String = ""

    private var lastFrameSentAt = 0L
    private var fpsCounter = 0
    private var fpsWindowStart = System.currentTimeMillis()

    override fun getName(): String = "WebcamModule"

    @ReactMethod
    fun startWebcam(
        url: String,
        facing: String,
        width: Int,
        height: Int,
        quality: Int,
        mirror: Boolean,
        promise: Promise
    ) {
        val activity = reactContext.currentActivity
        if (activity !is LifecycleOwner) {
            promise.reject("NO_LIFECYCLE", "Current activity is not a LifecycleOwner")
            return
        }

        wsUrl = url
        WebcamSession.facing = facing
        WebcamSession.targetWidth = width
        WebcamSession.targetHeight = height
        WebcamSession.jpegQuality = quality.coerceIn(40, 92)
        WebcamSession.mirrorHorizontal = mirror
        WebcamSession.torchEnabled = false

        connectWebSocket(url)

        val providerFuture = ProcessCameraProvider.getInstance(reactContext)
        providerFuture.addListener({
            try {
                cameraProvider = providerFuture.get()
                bindCamera(activity)
                WebcamSession.active = true
                emitState(null)
                promise.resolve(true)
            } catch (exc: Exception) {
                stopInternal()
                promise.reject("CAMERA_ERROR", exc.message ?: "Failed to start CameraX")
            }
        }, ContextCompat.getMainExecutor(reactContext))
    }

    private fun bindCamera(lifecycleOwner: LifecycleOwner) {
        val provider = cameraProvider ?: return
        provider.unbindAll()

        val selector = if (WebcamSession.facing == "back") {
            CameraSelector.DEFAULT_BACK_CAMERA
        } else {
            CameraSelector.DEFAULT_FRONT_CAMERA
        }

        val resSelector = ResolutionSelector.Builder()
            .setResolutionStrategy(
                ResolutionStrategy(
                    Size(WebcamSession.targetWidth, WebcamSession.targetHeight),
                    ResolutionStrategy.FALLBACK_RULE_CLOSEST_HIGHER_THEN_LOWER
                )
            )
            .build()

        val preview = Preview.Builder()
            .setResolutionSelector(resSelector)
            .build()
        WebcamSession.previewView?.let { pv ->
            preview.surfaceProvider = pv.surfaceProvider
        }

        val analysis = ImageAnalysis.Builder()
            .setResolutionSelector(resSelector)
            .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
            .build()

        analysis.setAnalyzer(cameraExecutor) { image ->
            processFrame(image)
        }

        camera = provider.bindToLifecycle(lifecycleOwner, selector, preview, analysis)
    }

    private fun connectWebSocket(url: String) {
        try {
            webSocket?.close(1000, "Restarting")
        } catch (_: Exception) {}

        val request = Request.Builder().url(url).build()
        webSocket = httpClient.newWebSocket(request, object : WebSocketListener() {
            override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
                emitState(t.message ?: "Webcam stream connection lost")
            }
        })
    }

    private fun processFrame(image: ImageProxy) {
        try {
            if (!WebcamSession.active) return
            val ws = webSocket ?: return
            val now = System.currentTimeMillis()
            if (now - lastFrameSentAt < 30L) return // ~30fps cap
            if (ws.queueSize() > 262_144L) return

            val rotation = image.imageInfo.rotationDegrees
            val needsFlip = WebcamSession.mirrorHorizontal && WebcamSession.facing == "front"
            val bytes: ByteArray
            if (rotation != 0 || needsFlip) {
                val bmp = image.toBitmap()
                val matrix = Matrix().apply {
                    if (rotation != 0) postRotate(rotation.toFloat())
                    if (needsFlip) postScale(-1f, 1f)
                }
                val transformed = Bitmap.createBitmap(bmp, 0, 0, bmp.width, bmp.height, matrix, true)
                if (transformed !== bmp) {
                    bmp.recycle()
                }
                val out = ByteArrayOutputStream()
                transformed.compress(Bitmap.CompressFormat.JPEG, WebcamSession.jpegQuality, out)
                transformed.recycle()
                bytes = out.toByteArray()
            } else {
                val nv21 = yuv420ToNv21(image)
                val yuvImage = YuvImage(nv21, ImageFormat.NV21, image.width, image.height, null)
                val rawOut = ByteArrayOutputStream()
                yuvImage.compressToJpeg(Rect(0, 0, image.width, image.height), WebcamSession.jpegQuality, rawOut)
                bytes = rawOut.toByteArray()
            }

            ws.send(bytes.toByteString(0, bytes.size))
            lastFrameSentAt = now

            fpsCounter++
            if (now - fpsWindowStart >= 1000L) {
                WebcamSession.currentFps = fpsCounter
                fpsCounter = 0
                fpsWindowStart = now
                emitState(null)
            }
        } catch (_: Exception) {
        } finally {
            image.close()
        }
    }

    private fun yuv420ToNv21(image: ImageProxy): ByteArray {
        val w = image.width
        val h = image.height
        val ySize = w * h
        val uvSize = w * h / 4
        val nv21 = ByteArray(ySize + uvSize * 2)

        val yPlane = image.planes[0]
        val uPlane = image.planes[1]
        val vPlane = image.planes[2]

        val yBuffer = yPlane.buffer
        val yRowStride = yPlane.rowStride
        var pos = 0
        for (row in 0 until h) {
            yBuffer.position(row * yRowStride)
            yBuffer.get(nv21, pos, w)
            pos += w
        }

        val uBuffer = uPlane.buffer
        val vBuffer = vPlane.buffer
        val uvRowStride = vPlane.rowStride
        val uvPixelStride = vPlane.pixelStride
        val halfH = h / 2
        val halfW = w / 2

        for (row in 0 until halfH) {
            for (col in 0 until halfW) {
                val idx = row * uvRowStride + col * uvPixelStride
                nv21[pos++] = vBuffer.get(idx)
                nv21[pos++] = uBuffer.get(idx)
            }
        }
        return nv21
    }

    @ReactMethod
    fun switchCamera(promise: Promise) {
        val activity = reactContext.currentActivity
        if (activity !is LifecycleOwner || !WebcamSession.active) {
            promise.resolve(false)
            return
        }
        WebcamSession.facing = if (WebcamSession.facing == "front") "back" else "front"
        WebcamSession.torchEnabled = false
        ContextCompat.getMainExecutor(reactContext).execute {
            try {
                bindCamera(activity)
                emitState(null)
                promise.resolve(WebcamSession.facing)
            } catch (exc: Exception) {
                promise.reject("SWITCH_ERROR", exc.message)
            }
        }
    }

    @ReactMethod
    fun setTorch(enabled: Boolean) {
        WebcamSession.torchEnabled = enabled
        camera?.cameraControl?.enableTorch(enabled)
        emitState(null)
    }

    @ReactMethod
    fun setMirror(enabled: Boolean) {
        WebcamSession.mirrorHorizontal = enabled
        emitState(null)
    }

    @ReactMethod
    fun stopWebcam() {
        ContextCompat.getMainExecutor(reactContext).execute {
            stopInternal()
            emitState(null)
        }
    }

    private fun stopInternal() {
        WebcamSession.active = false
        WebcamSession.torchEnabled = false
        WebcamSession.currentFps = 0
        try {
            cameraProvider?.unbindAll()
        } catch (_: Exception) {}
        camera = null
        try {
            webSocket?.close(1000, "Stopped")
        } catch (_: Exception) {}
        webSocket = null
    }

    private fun emitState(error: String?) {
        val map = Arguments.createMap().apply {
            putBoolean("active", WebcamSession.active)
            putString("facing", WebcamSession.facing)
            putBoolean("torch", WebcamSession.torchEnabled)
            putBoolean("mirror", WebcamSession.mirrorHorizontal)
            putInt("fps", WebcamSession.currentFps)
            if (error != null) putString("error", error) else putNull("error")
        }
        if (reactContext.hasActiveReactInstance()) {
            reactContext
                .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                .emit("onWebcamStateChanged", map)
        }
    }

    @ReactMethod
    fun addListener(eventName: String) {}

    @ReactMethod
    fun removeListeners(count: Int) {}
}

