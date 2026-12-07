package com.audienzz

import android.view.View
import com.facebook.react.uimanager.UIManagerHelper
import com.facebook.react.uimanager.events.Event
import com.facebook.react.uimanager.events.EventDispatcher
import com.facebook.react.uimanager.events.RCTEventEmitter
import io.mockk.every
import io.mockk.mockk
import io.mockk.mockkStatic

/**
 * The views send their events through the view's EventDispatcher (`emitReactEvent`). Routes every
 * dispatched Audienzz event to [emitter] as `receiveEvent(viewTag, name, payload)`, so a test can
 * verify what JS receives. Undone by `unmockkAll()`.
 */
fun routeReactEventsTo(emitter: RCTEventEmitter) {
  val dispatcher = mockk<EventDispatcher>(relaxed = true)
  mockkStatic(UIManagerHelper::class)
  every { UIManagerHelper.getEventDispatcherForReactTag(any(), any()) } returns dispatcher
  every { UIManagerHelper.getSurfaceId(any<View>()) } returns 1
  every { dispatcher.dispatchEvent(any()) } answers {
    val event = firstArg<Event<*>>() as AudienzzViewEvent
    emitter.receiveEvent(event.viewTag, event.eventName, event.payload)
  }
}
