package com.wehdathub.contactpicker

import android.app.Activity
import android.content.Intent
import android.provider.ContactsContract
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ActivityEventListener
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.uimanager.ViewManager

/**
 * Opens the system contact picker. Each phone number is its own row, so the person picks the exact number.
 * The picker grants a temporary read on the returned row, so the app needs no contacts permission.
 */
class ContactPickerModule(private val ctx: ReactApplicationContext) : ReactContextBaseJavaModule(ctx), ActivityEventListener {
  private var pending: Promise? = null

  init {
    ctx.addActivityEventListener(this)
  }

  override fun getName(): String = "ContactPicker"

  @ReactMethod
  fun pickContact(promise: Promise) {
    if (pending != null) return promise.reject("busy", "A contact picker is already open")
    val activity = ctx.currentActivity ?: return promise.reject("no_activity", "No screen to open the contact picker from")
    pending = promise
    try {
      activity.startActivityForResult(Intent(Intent.ACTION_PICK, ContactsContract.CommonDataKinds.Phone.CONTENT_URI), REQUEST_CODE)
    } catch (e: Exception) {
      pending = null
      promise.reject("no_picker", e.message, e)
    }
  }

  override fun onActivityResult(activity: Activity, requestCode: Int, resultCode: Int, data: Intent?) {
    if (requestCode != REQUEST_CODE) return
    val promise = pending ?: return
    pending = null
    val uri = data?.data
    if (resultCode != Activity.RESULT_OK || uri == null) return promise.resolve(null)
    try {
      val columns = arrayOf(ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME, ContactsContract.CommonDataKinds.Phone.NUMBER)
      val row = reactApplicationContext.contentResolver.query(uri, columns, null, null, null)?.use { c ->
        if (c.moveToFirst()) Pair(c.getString(0).orEmpty().trim(), c.getString(1).orEmpty().trim()) else null
      }
      if (row == null || row.second.isEmpty()) return promise.reject("no_phone", "The contact has no number")
      val result = Arguments.createMap()
      result.putString("name", row.first)
      result.putString("phone", row.second)
      promise.resolve(result)
    } catch (e: Exception) {
      promise.reject("read_failed", e.message, e)
    }
  }

  override fun onNewIntent(intent: Intent) {}

  private companion object {
    const val REQUEST_CODE = 7341
  }
}

class ContactPickerPackage : ReactPackage {
  override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> = listOf(ContactPickerModule(reactContext))
  override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> = emptyList()
}
