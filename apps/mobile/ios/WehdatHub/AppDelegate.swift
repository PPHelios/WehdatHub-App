import FBSDKCoreKit
import UIKit

@main
class AppDelegate: UIResponder, UIApplicationDelegate {
  func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
  ) -> Bool {
    // The app is Arabic first: on the very first launch the layout is right-to-left even on an English phone.
    // After that the app's own language setting decides (see src/direction.ts).
    let defaults = UserDefaults.standard
    if !defaults.bool(forKey: "wehdathub.rtl_default_set") {
      defaults.set(true, forKey: "RCTI18nUtil_allowRTL")
      defaults.set(true, forKey: "RCTI18nUtil_forceRTL")
      defaults.set(true, forKey: "wehdathub.rtl_default_set")
    }
    // Meta app events (installs, app opens, sign-ups): only in a build that has the client token.
    if let token = Bundle.main.object(forInfoDictionaryKey: "FacebookClientToken") as? String, !token.isEmpty, !token.hasPrefix("$(") {
      ApplicationDelegate.shared.application(application, didFinishLaunchingWithOptions: launchOptions)
    }
    return true
  }
}
