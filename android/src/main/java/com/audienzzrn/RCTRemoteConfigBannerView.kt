package com.audienzz

import android.content.Context
import android.util.Log
import android.view.Gravity
import android.widget.FrameLayout
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.WritableMap
import com.google.android.gms.ads.AdListener
import com.google.android.gms.ads.AdSize
import com.google.android.gms.ads.LoadAdError
import org.audienzz.mobile.AudienzzRemoteBannerView

class RCTRemoteConfigBannerView(context: Context) : FrameLayout(context) {

  var requestContext = org.audienzz.mobile.targeting.AudienzzAdRequestContext()
    private set
  private var requestContextReserved = false

  fun reserveRequestContext() {
    if (requestContextReserved) return
    requestContext = org.audienzz.mobile.targeting.AudienzzAdRequestContext.forSlot(
      requestSlotIdentifier(), pageKey)
    requestContextReserved = true
  }

  // Publisher's name for this slot within its page (see requestSlotIdentifier).
  private var slotKey: String? = null

  fun updateSlotKey(value: String?) {
    slotKey = value?.takeIf { it.isNotEmpty() }
  }

  // The SDK hands back the same request context for the same identifier until the page ends. Keyed
  // by (page, slotKey), an unmount and remount of one slot is one slot: same au_slot, and
  // hb_refresh_count continues. Without a slotKey every native view is a slot of its own.
  private fun requestSlotIdentifier(): String =
    slotKey?.let { "rn:${pageKey.orEmpty()}:$it" } ?: java.util.UUID.randomUUID().toString()

  private var configId: String? = null
  private var loadedConfigId: String? = null
  private var adWidth: Int? = null
  private var adHeight: Int? = null
  private var remoteConfigBannerView: AudienzzRemoteBannerView? = null
  // Route key reported to pageImpression when this ad mounted. Every React Native ad lives in the
  // single host Activity, so the native page coordinator can't tell one route's ads from another's
  // by host identity — this key is what it matches on instead.
  private var pageKey: String? = null

  private var slotTargeting: Map<String, List<String>> = emptyMap()

  /** Applies from the ad's next auction; no reload. A banner built later gets it in loadAd. */
  fun updateSlotTargeting(value: Map<String, List<String>>) {
    slotTargeting = value
    SlotTargetingBridge.apply(remoteConfigBannerView, value)
  }

  fun updatePageKey(value: String?) {
    pageKey = value
    value?.let { remoteConfigBannerView?.setScreen(it) }
  }

  override fun requestLayout() {
    super.requestLayout()
    removeCallbacks(measureAndLayout)
    post(measureAndLayout)
  }

  private val measureAndLayout = Runnable {
    // Yoga owns this host's frame. Only re-layout the native children inside it; changing
    // our own height here disagreed with React Native (and collapsed first loads to 1 dp).
    if (width <= 0 || height <= 0) return@Runnable
    measure(
      MeasureSpec.makeMeasureSpec(width, MeasureSpec.EXACTLY),
      MeasureSpec.makeMeasureSpec(height, MeasureSpec.EXACTLY)
    )
    layout(left, top, right, bottom)
    // React Native bypasses the platform layout traversal for this native subtree.
    // Notify geometry observers (including GAM) after its children have their final bounds.
    viewTreeObserver.takeIf { it.isAlive }?.dispatchOnGlobalLayout()
  }

  fun updateConfigId(value: String) {
    configId = value
  }

  fun updateAdWidth(value: Int) {
    adWidth = value.takeIf { it > 0 }
  }

  fun updateAdHeight(value: Int) {
    adHeight = value.takeIf { it > 0 }
  }

  fun getConfigId(): String? = configId

  /**
   * Force a fresh auction now, but only when the banner is actually on screen.
   * The pageImpression broadcast reaches every mounted banner, including those
   * on inactive (kept-mounted) screens; skip those so we don't burn an auction.
   */
  fun reloadIfVisible() {
    if (!isShown) return
    if (!getGlobalVisibleRect(android.graphics.Rect())) return
    remoteConfigBannerView?.reloadAd()
  }

  /**
   * Publisher pause, the command behind `bannerRef.current.stopAutoRefresh()`. Durable: only
   * [resumeAutoRefresh] clears it. It forwarded to the visibility pause, which any scroll undid.
   */
  fun stopAutoRefresh() {
    remoteConfigBannerView?.stopAutoRefresh()
  }

  /** Clears the publisher pause set by [stopAutoRefresh]. */
  fun resumeAutoRefresh() {
    remoteConfigBannerView?.resumeAutoRefresh()
  }

  /**
   * A cover the SDK cannot infer — a pointer-transparent veil, a painted overlay. Current state,
   * not an event, and separate from the publisher pause: clearing one must not clear the other.
   */
  fun setCovered(covered: Boolean) {
    // setHostCover, NOT onPause/onResume. Those write the same NOT_VISIBLE reason the native
    // geometry listener uses, and a RemoteBanner has that listener enabled — so a scroll back into
    // view cleared the cover, and clearing the cover cleared a genuine offscreen hold.
    remoteConfigBannerView?.setHostCover(covered)
  }

  fun loadAd() {
    val id = configId ?: return
    reserveRequestContext()

    // Lazy loading and the prefetch margin are not props: they come from the ad config alone,
    // which the native view reads when it builds the ad handler.
    if (id == loadedConfigId && remoteConfigBannerView != null) {
      Log.d(TAG, "Ad already loaded for config: $id, skipping")
      return
    }

    loadedConfigId = id
    Log.d(TAG, "Loading ad for config: $id, container size: ${width}x${height}")

    loadAdInternal(id)
  }

  fun refresh() {
    loadedConfigId = null
    loadAd()
  }

  private fun loadAdInternal(id: String) {
    // Detaching the predecessor is not enough: its handler stays registered with the page
    // coordinator and its refresh controller keeps posting, so a replaced banner went on
    // auctioning into a view nobody could see. Destroy it, and take out only our own child —
    // removeAllViews() would also drop anything React Native mounted inside this container.
    remoteConfigBannerView?.let { previous ->
      previous.destroy()
      removeView(previous)
    }
    remoteConfigBannerView = null

    val bannerView = AudienzzRemoteBannerView(context, id)

    addView(bannerView)
    bannerView.requestContext = requestContext
    // Before the config-driven load, so the first auction already carries them.
    SlotTargetingBridge.apply(bannerView, slotTargeting)
    remoteConfigBannerView = bannerView
    // Must precede the config-driven load inside AudienzzRemoteBannerView, which is where the ad
    // joins the current page. setScreen stores it as a pending key until the handler exists.
    pageKey?.let { bannerView.setScreen(it) }

    // The banner can be resized after onAdLoaded (to the Prebid creative GAM served through a
    // creative of another size); onAdLoaded alone left the host at GAM's size.
    bannerView.onAdSizeChanged = { size -> handleAdSizeChanged(size) }

    bannerView.setAdListener(object : AdListener() {
      override fun onAdLoaded() {
        val size = bannerView.getAdSize()
        Log.d(TAG, "Ad loaded successfully, size: ${size?.width}x${size?.height}")
        handleAdLoaded(size)
      }

      override fun onAdFailedToLoad(error: LoadAdError) {
        Log.e(TAG, "Ad failed to load: ${error.message}")
        handleAdFailed(error.message, error.code)
      }

      override fun onAdClicked() {
        handleAdClicked()
      }

      override fun onAdOpened() {
        handleAdOpened()
      }

      override fun onAdClosed() {
        handleAdClosed()
      }
    })

    if (adWidth != null && adHeight != null) {
      // Fixed size: use explicit dp dimensions converted to pixels
      val widthPx = (adWidth!! * resources.displayMetrics.density).toInt()
      val heightPx = (adHeight!! * resources.displayMetrics.density).toInt()
      Log.d(TAG, "Fixed size: ${adWidth}dp x ${adHeight}dp → ${widthPx}px x ${heightPx}px")
      bannerView.layoutParams = LayoutParams(widthPx, heightPx, Gravity.TOP or Gravity.CENTER_HORIZONTAL)
      bannerView.loadAd()
    } else {
      // Adaptive: AudienzzRemoteBannerView.createAdFromConfig reads `this.width` to compute
      // the adaptive AdSize. In the RN bridge the view hierarchy has 0×0 dimensions until
      // onAdLoaded fires, so `this.width` would be 0 → AdSize width 0 → GAM HTTP 400.
      // Pre-measure so the value is available synchronously, before the config-fetch coroutine
      // resumes on the Main dispatcher: with the width React Native already gave this slot, else
      // the screen width. The slot's own width matters for the ad config's fit filter, which drops
      // the sizes wider than the slot (a padded or split-screen slot is narrower than the screen).
      val screenWidthPx = width.takeIf { it > 0 } ?: resources.displayMetrics.widthPixels
      Log.d(TAG, "Adaptive mode, pre-measuring with width: ${screenWidthPx}px")
      // MATCH_PARENT, so the banner keeps following the slot after rotation or split screen; the
      // manual measure below only gives it a width before React Native's first layout.
      bannerView.layoutParams = LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT, Gravity.TOP or Gravity.CENTER_HORIZONTAL)
      bannerView.measure(
        MeasureSpec.makeMeasureSpec(screenWidthPx, MeasureSpec.EXACTLY),
        MeasureSpec.makeMeasureSpec(0, MeasureSpec.UNSPECIFIED)
      )
      bannerView.layout(0, 0, bannerView.measuredWidth, bannerView.measuredHeight)
      bannerView.loadAd()
    }
  }

  fun destroy() {
    removeCallbacks(measureAndLayout)
    remoteConfigBannerView?.destroy()
    remoteConfigBannerView = null
    loadedConfigId = null
    removeAllViews()
    removeCallbacks(measureAndLayout)
  }

  private fun handleAdLoaded(adSize: AdSize?) {
    fitChildTo(adSize)

    val size: WritableMap = Arguments.createMap()
    if (adSize != null) {
        size.putInt("width", adSize.width)
        size.putInt("height", adSize.height)
    } else {
        size.putInt("width", 0)
        size.putInt("height", 0)
    }

    emitReactEvent("onAdLoaded", size)
  }

  /**
   * The reservation is only a placeholder. A 320x50 fill must not remain in a centered 300x250
   * child after JS shrinks the host to 50 dp (which placed the ad ABOVE its slot).
   *
   * Only the height follows the ad. The child keeps the slot's width (the ad view inside centers
   * itself): its width is what the ad config's size mapping and fit filter read as the slot, and an
   * ad-wide child made a full-width slot look as narrow as its first ad after a rotation.
   */
  private fun fitChildTo(adSize: AdSize?) {
    if (adSize == null || adSize.width <= 0 || adSize.height <= 0) return
    remoteConfigBannerView?.layoutParams = LayoutParams(
      LayoutParams.MATCH_PARENT,
      adSize.getHeightInPixels(context),
      Gravity.TOP or Gravity.CENTER_HORIZONTAL
    )
    requestLayout()
  }

  private fun handleAdSizeChanged(adSize: AdSize) {
    if (adSize.width <= 0 || adSize.height <= 0) return
    fitChildTo(adSize)
    val size: WritableMap = Arguments.createMap()
    size.putInt("width", adSize.width)
    size.putInt("height", adSize.height)
    emitReactEvent("onAdSizeChanged", size)
  }

  private fun handleAdFailed(message: String, code: Int) {
    val error: WritableMap = Arguments.createMap()
    error.putString("message", message)
    // iOS always sent the code; e.g. 1001: no ad config size fits the slot (NO_FITTING_SIZE_ERROR_CODE).
    error.putInt("code", code)

    emitReactEvent("onAdFailedToLoad", error)
  }

  private fun handleAdClicked() {
    emitReactEvent("onAdClicked")
  }

  private fun handleAdOpened() {
      emitReactEvent("onAdOpened")
  }

  private fun handleAdClosed() {
    emitReactEvent("onAdClosed")
  }

  companion object {
    private const val TAG = "RCTRemoteConfigBanner"
  }
}
