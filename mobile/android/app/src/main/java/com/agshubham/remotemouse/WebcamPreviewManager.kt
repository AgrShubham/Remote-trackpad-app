package com.agshubham.remotemouse

import androidx.camera.view.PreviewView
import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext

class WebcamPreviewManager : SimpleViewManager<PreviewView>() {
    override fun getName(): String = "WebcamPreviewView"

    override fun createViewInstance(reactContext: ThemedReactContext): PreviewView {
        return PreviewView(reactContext).apply {
            scaleType = PreviewView.ScaleType.FILL_CENTER
            WebcamSession.previewView = this
        }
    }

    override fun onDropViewInstance(view: PreviewView) {
        if (WebcamSession.previewView === view) {
            WebcamSession.previewView = null
        }
        super.onDropViewInstance(view)
    }
}

