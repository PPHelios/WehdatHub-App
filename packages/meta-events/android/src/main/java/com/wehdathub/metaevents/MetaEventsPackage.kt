package com.wehdathub.metaevents

import android.view.View
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.uimanager.ReactShadowNode
import com.facebook.react.uimanager.ViewManager

class MetaEventsPackage : ReactPackage {
    @Deprecated("Deprecated in React Native")
    override fun createNativeModules(context: ReactApplicationContext): List<NativeModule> = listOf(MetaEventsModule(context))

    override fun createViewManagers(context: ReactApplicationContext): List<ViewManager<View, ReactShadowNode<*>>> = emptyList()
}
