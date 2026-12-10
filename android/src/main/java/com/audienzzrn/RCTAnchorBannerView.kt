package com.audienzz

import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import android.util.Log
import android.view.View
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.ReactContext
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.bridge.WritableMap
import com.facebook.react.uimanager.events.RCTEventEmitter
import com.google.android.gms.ads.AdListener
import com.google.android.gms.ads.LoadAdError
import org.audienzz.mobile.AudienzzAnchoredBannerView

/**
 * Ties an [AudienzzAnchoredBannerView] to the React tree. The view itself takes no space: while it
 * is attached to a window the anchor is docked to the activity's content view (the React root view
 * shrinks by its height); detached (unmounted, or its screen replaced), the anchor is removed.
 */
class RCTAnchorBannerView(context: Context) : View(context) {

  private var adConfigId: String? = null
  private var pageKey: String? = null
  private var position: String? = null
  private var controlStyle: String? = null
  private var collapsible: Boolean? = null
  private var collapsibleMaxPerSession: Int? = null
  private var collapsibleMinIntervalSeconds: Int? = null
  private var closeDuration: String? = null
  private var showAfterScrollPoints: Double? = null
  private var showAfterSeconds: Double? = null
  private var colors: ReadableMap? = null
  private var slotTargeting: Map<String, List<String>> = emptyMap()

  private var redockNeeded = false
  private var colorsChanged = false
  private var anchor: AudienzzAnchoredBannerView? = null

  fun updateAdConfigId(value: String?) = setRedock(adConfigId != value) { adConfigId = value }
  fun updatePageKey(value: String?) = setRedock(pageKey != value) { pageKey = value }
  fun updatePosition(value: String?) = setRedock(position != value) { position = value }
  fun updateControlStyle(value: String?) = setRedock(controlStyle != value) { controlStyle = value }
  fun updateCollapsible(value: Boolean?) = setRedock(collapsible != value) { collapsible = value }
  fun updateCollapsibleMaxPerSession(value: Int?) =
    setRedock(collapsibleMaxPerSession != value) { collapsibleMaxPerSession = value }
  fun updateCollapsibleMinIntervalSeconds(value: Int?) =
    setRedock(collapsibleMinIntervalSeconds != value) { collapsibleMinIntervalSeconds = value }
  fun updateCloseDuration(value: String?) = setRedock(closeDuration != value) { closeDuration = value }
  fun updateShowAfterScrollPoints(value: Double?) =
    setRedock(showAfterScrollPoints != value) { showAfterScrollPoints = value }
  fun updateShowAfterSeconds(value: Double?) =
    setRedock(showAfterSeconds != value) { showAfterSeconds = value }

  /**
   * Applied in place, from the anchor's next auction; no re-dock. Set on the anchor, not its
   * banner: the anchor makes a new banner per load and hands the keys to each one. A native SDK
   * without `AudienzzAnchoredBannerView.setSlotTargeting` ignores them.
   */
  fun updateSlotTargeting(value: Map<String, List<String>>) {
    slotTargeting = value
    SlotTargetingBridge.apply(anchor, value)
  }

  fun updateColors(value: ReadableMap?) {
    colors = value
    colorsChanged = true
  }

  private inline fun setRedock(changed: Boolean, apply: () -> Unit) {
    apply()
    if (changed) redockNeeded = true
  }

  /** After a batch of prop changes: dock again for what needs a fresh ad, recolor in place. */
  fun commitProps() {
    if (redockNeeded) removeAnchor()
    redockNeeded = false
    anchor?.takeIf { colorsChanged }?.let {
      applyColors(it)
      it.applyAppearance()
    }
    colorsChanged = false
    dockIfPossible()
  }

  fun setCollapsed(collapsed: Boolean) {
    anchor?.setCollapsed(collapsed)
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    dockIfPossible()
  }

  override fun onDetachedFromWindow() {
    removeAnchor()
    super.onDetachedFromWindow()
  }

  fun destroy() = removeAnchor()

  private fun dockIfPossible() {
    if (anchor != null || !isAttachedToWindow) return
    val id = adConfigId ?: return
    val activity = findActivity() ?: run {
      Log.w(TAG, "No activity for anchor $id")
      return
    }
    val view = AudienzzAnchoredBannerView(activity, id)
    // Only what the app set: an unset property leaves the value to the backend anchorConfig.
    when (position) {
      "top" -> view.position = AudienzzAnchoredBannerView.Position.TOP
      "bottom" -> view.position = AudienzzAnchoredBannerView.Position.BOTTOM
    }
    when (controlStyle) {
      "none" -> view.controlStyle = AudienzzAnchoredBannerView.ControlStyle.NONE
      "collapse" -> view.controlStyle = AudienzzAnchoredBannerView.ControlStyle.COLLAPSE
      "close" -> view.controlStyle = AudienzzAnchoredBannerView.ControlStyle.CLOSE
    }
    collapsible?.let { view.collapsible = it }
    collapsibleMaxPerSession?.let { view.collapsibleMaxPerSession = maxOf(0, it) }
    collapsibleMinIntervalSeconds?.let { view.collapsibleMinIntervalSeconds = maxOf(0, it) }
    applyCloseDuration(view)
    showAfterScrollPoints?.let { view.showAfterScrollDp = maxOf(0.0, it).toFloat() }
    showAfterSeconds?.let { view.showAfterSeconds = maxOf(0.0, it) }
    applyColors(view)
    // Must precede attach, which is where the ad joins the page.
    pageKey?.let { view.setScreen(it) }
    SlotTargetingBridge.apply(view, slotTargeting)

    view.adListener = object : AdListener() {
      override fun onAdLoaded() {
        val size = view.banner?.getAdSize()
        emit("onAdLoaded", Arguments.createMap().apply {
          putInt("width", size?.width ?: 0)
          putInt("height", size?.height ?: 0)
        })
      }

      override fun onAdFailedToLoad(error: LoadAdError) {
        emit("onAdFailedToLoad", Arguments.createMap().apply {
          putInt("code", error.code)
          putString("message", error.message)
        })
      }

      override fun onAdClicked() = emit("onAdClicked", Arguments.createMap())
      override fun onAdOpened() = emit("onAdOpened", Arguments.createMap())
      override fun onAdClosed() = emit("onAdClosed", Arguments.createMap())
    }
    view.onAdSizeChanged = { size ->
      if (size.width > 0 && size.height > 0) {
        emit("onAdSizeChanged", Arguments.createMap().apply {
          putInt("width", size.width)
          putInt("height", size.height)
        })
      }
    }
    view.onCollapseChanged = { collapsed ->
      emit("onCollapseChanged", Arguments.createMap().apply { putBoolean("collapsed", collapsed) })
    }
    view.onClose = { emit("onClose", Arguments.createMap()) }

    anchor = view
    view.attach(activity)
  }

  private fun removeAnchor() {
    val view = anchor ?: return
    anchor = null
    view.adListener = null
    view.onAdSizeChanged = null
    view.onCollapseChanged = null
    view.onClose = null
    view.detach()
  }

  private fun applyColors(view: AudienzzAnchoredBannerView) {
    fun color(key: String): AudienzzAnchoredBannerView.AnchorColor? {
      val map = colors ?: return null
      if (!map.hasKey(key) || map.isNull(key)) return null
      val pair = runCatching { map.getMap(key) }.getOrNull() ?: return null
      fun hex(k: String) = if (pair.hasKey(k) && !pair.isNull(k)) runCatching { pair.getString(k) }.getOrNull() else null
      return AudienzzAnchoredBannerView.AnchorColor.fromHex(hex("light"), hex("dark"))
    }
    view.appearance = AudienzzAnchoredBannerView.Appearance().apply {
      background = color("background")
      hairline = color("hairline")
      tab = color("tab")
      icon = color("icon")
    }
  }

  private fun findActivity(): Activity? {
    (context as? ReactContext)?.currentActivity?.let { return it }
    var c: Context? = context
    while (c is ContextWrapper) {
      if (c is Activity) return c
      c = c.baseContext
    }
    return null
  }

  private fun emit(event: String, payload: WritableMap) {
    (context as? ReactContext)
      ?.getJSModule(RCTEventEmitter::class.java)
      ?.receiveEvent(id, event, payload)
  }

  companion object {
    private const val TAG = "RCTAnchorBannerView"
  }

  /** "session" | "page" | "<n>m|h|d" (case-insensitive); anything else leaves the backend/SDK value. */
  private fun applyCloseDuration(view: AudienzzAnchoredBannerView) {
    val raw = closeDuration?.trim()?.lowercase() ?: return
    when (raw) {
      "" -> return
      "session" -> view.closeDuration = AudienzzAnchoredBannerView.CloseDuration.SESSION
      "page" -> view.closeDuration = AudienzzAnchoredBannerView.CloseDuration.PAGE
      else -> {
        val factor = when (raw.last()) { 'm' -> 60L; 'h' -> 3600L; 'd' -> 86400L; else -> return }
        val n = raw.dropLast(1).toLongOrNull()?.takeIf { it > 0 } ?: return
        view.closeDurationSeconds = n * factor
        view.closeDuration = AudienzzAnchoredBannerView.CloseDuration.TIMED
      }
    }
  }
}
