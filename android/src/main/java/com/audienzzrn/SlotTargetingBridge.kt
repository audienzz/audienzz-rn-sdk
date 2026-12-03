/*
 Copyright 2025 Audienzz AG

 Licensed under the Apache License, Version 2.0 (the "License");
 you may not use this file except in compliance with the License.
 You may obtain a copy of the License at

 http://www.apache.org/licenses/LICENSE-2.0

 Unless required by applicable law or agreed to in writing, software
 distributed under the License is distributed on an "AS IS" BASIS,
 WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 See the License for the specific language governing permissions and
 limitations under the License.
 */
package com.audienzz

import android.util.Log
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.bridge.ReadableType

/**
 * The `slotTargeting` prop: per-ad key-values handed to the native ad's `setSlotTargeting`.
 *
 * Called by reflection so the bridge builds and runs against a native SDK without per-slot
 * key-values; there it does nothing (the iOS bridge does the same with `respondsToSelector:`).
 */
internal object SlotTargetingBridge {

  /** key -> list of strings; anything else is dropped (the JS side already normalises). */
  fun read(map: ReadableMap?): Map<String, List<String>> {
    if (map == null) return emptyMap()
    val result = linkedMapOf<String, List<String>>()
    val iterator = map.keySetIterator()
    while (iterator.hasNextKey()) {
      val key = iterator.nextKey()
      val values = when (map.getType(key)) {
        ReadableType.String -> listOfNotNull(map.getString(key))
        ReadableType.Array -> map.getArray(key)?.let { array ->
          (0 until array.size())
            .filter { array.getType(it) == ReadableType.String }
            .mapNotNull { array.getString(it) }
        }.orEmpty()
        else -> emptyList()
      }.filter { it.isNotBlank() }
      if (key.isNotBlank() && values.isNotEmpty()) result[key] = values
    }
    return result
  }

  fun apply(owner: Any?, targeting: Map<String, List<String>>) {
    if (owner == null) return
    val setter = owner.javaClass.methods.firstOrNull {
      it.name == "setSlotTargeting" && it.parameterTypes.size == 1 &&
        it.parameterTypes[0].isAssignableFrom(Map::class.java)
    } ?: return
    try {
      setter.invoke(owner, targeting)
    } catch (e: ReflectiveOperationException) {
      Log.w("Audienzz", "slotTargeting not applied", e)
    }
  }
}
