package com.audienzz

import android.view.View
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.ReactContext
import com.facebook.react.bridge.WritableMap
import com.facebook.react.uimanager.UIManagerHelper
import com.facebook.react.uimanager.events.Event

/**
 * Sends a direct event (registered in the view manager's `getExportedCustomDirectEventTypeConstants`)
 * from this view to JS through the view's [com.facebook.react.uimanager.events.EventDispatcher].
 *
 * Replaces `getJSModule(RCTEventEmitter::class.java).receiveEvent(...)`, which the new architecture
 * reports as a SoftException on every call (bridgeless has no JS modules; it only wraps the call in
 * an event for the same dispatcher). The event name and payload reach JS unchanged on both
 * architectures. A view no longer attached to a React surface has no dispatcher and is skipped.
 */
internal fun View.emitReactEvent(name: String, payload: WritableMap? = null) {
  val reactContext = context as? ReactContext ?: return
  val dispatcher = UIManagerHelper.getEventDispatcherForReactTag(reactContext, id) ?: return
  dispatcher.dispatchEvent(
    AudienzzViewEvent(UIManagerHelper.getSurfaceId(this), id, name, payload ?: Arguments.createMap())
  )
}

/** One event from an Audienzz view. Never coalesced: every ad callback reaches JS. */
internal class AudienzzViewEvent(
  surfaceId: Int,
  viewTag: Int,
  private val name: String,
  /** The payload JS receives as `nativeEvent`. Exposed for tests. */
  val payload: WritableMap,
) : Event<AudienzzViewEvent>(surfaceId, viewTag) {
  override fun getEventName(): String = name
  override fun canCoalesce(): Boolean = false
  override fun getEventData(): WritableMap = payload
}
