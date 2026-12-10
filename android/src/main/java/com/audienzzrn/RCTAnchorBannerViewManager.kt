package com.audienzz

import com.facebook.react.bridge.Dynamic
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.annotations.ReactProp

class RCTAnchorBannerViewManager : SimpleViewManager<RCTAnchorBannerView>() {

  override fun getName(): String = "RNAnchorBanner"

  override fun createViewInstance(reactContext: ThemedReactContext): RCTAnchorBannerView =
    RCTAnchorBannerView(reactContext)

  @ReactProp(name = "adConfigId")
  fun setAdConfigId(view: RCTAnchorBannerView, value: String?) = view.updateAdConfigId(value)

  @ReactProp(name = "pageKey")
  fun setPageKey(view: RCTAnchorBannerView, value: String?) = view.updatePageKey(value)

  @ReactProp(name = "position")
  fun setPosition(view: RCTAnchorBannerView, value: String?) = view.updatePosition(value)

  @ReactProp(name = "controlStyle")
  fun setControlStyle(view: RCTAnchorBannerView, value: String?) = view.updateControlStyle(value)

  @ReactProp(name = "collapsible")
  fun setCollapsible(view: RCTAnchorBannerView, value: Boolean?) = view.updateCollapsible(value)

  @ReactProp(name = "collapsibleMaxPerSession")
  fun setCollapsibleMaxPerSession(view: RCTAnchorBannerView, value: Int?) =
    view.updateCollapsibleMaxPerSession(value)

  @ReactProp(name = "collapsibleMinIntervalSeconds")
  fun setCollapsibleMinIntervalSeconds(view: RCTAnchorBannerView, value: Int?) =
    view.updateCollapsibleMinIntervalSeconds(value)

  @ReactProp(name = "closeDuration")
  fun setCloseDuration(view: RCTAnchorBannerView, value: String?) = view.updateCloseDuration(value)

  @ReactProp(name = "showAfterScrollPoints")
  fun setShowAfterScrollPoints(view: RCTAnchorBannerView, value: Dynamic) =
    view.updateShowAfterScrollPoints(value.asNullableDouble())

  @ReactProp(name = "showAfterSeconds")
  fun setShowAfterSeconds(view: RCTAnchorBannerView, value: Dynamic) =
    view.updateShowAfterSeconds(value.asNullableDouble())

  @ReactProp(name = "inline")
  fun setInline(view: RCTAnchorBannerView, value: Boolean) = view.updateInline(value)

  @ReactProp(name = "colors")
  fun setColors(view: RCTAnchorBannerView, value: ReadableMap?) = view.updateColors(value)

  @ReactProp(name = "slotTargeting")
  fun setSlotTargeting(view: RCTAnchorBannerView, value: ReadableMap?) =
    view.updateSlotTargeting(SlotTargetingBridge.read(value))

  override fun onAfterUpdateTransaction(view: RCTAnchorBannerView) {
    super.onAfterUpdateTransaction(view)
    view.commitProps()
  }

  override fun onDropViewInstance(view: RCTAnchorBannerView) {
    super.onDropViewInstance(view)
    view.destroy()
  }

  override fun receiveCommand(view: RCTAnchorBannerView, commandId: Int, args: ReadableArray?) {
    if (commandId == COMMAND_SET_COLLAPSED) {
      view.setCollapsed(args?.let { it.size() > 0 && it.getBoolean(0) } ?: false)
    }
  }

  override fun receiveCommand(view: RCTAnchorBannerView, commandId: String, args: ReadableArray?) {
    getCommandsMap()[commandId]?.let { receiveCommand(view, it, args) }
  }

  override fun getCommandsMap(): Map<String, Int> = mapOf("setCollapsed" to COMMAND_SET_COLLAPSED)

  override fun getExportedCustomDirectEventTypeConstants(): Map<String, Any> =
    listOf(
      "onAdLoaded", "onAdFailedToLoad", "onAdSizeChanged", "onAdClicked", "onAdOpened",
      "onAdClosed", "onCollapseChanged", "onClose", "onInlineHeightChanged",
    ).associateWith { mapOf("registrationName" to it) }

  companion object {
    private const val COMMAND_SET_COLLAPSED = 0
  }
}

// The old-architecture prop cache has no setter for a boxed Double (it throws
// "Unrecognized type: class java.lang.Double" when the manager registers), so
// optional numbers come in as Dynamic.
private fun Dynamic.asNullableDouble(): Double? = if (isNull) null else asDouble()
