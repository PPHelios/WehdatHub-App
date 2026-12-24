import ActivityKit
import Foundation
import React

/// Starts, plans, replaces and ends the live info about the next showing. Phones before iOS 16.2 show nothing.
@objc(NextShowing)
final class NextShowing: NSObject {
  /// The showing on the phone now: asked again for the same one nothing happens, so one the person closed stays closed.
  private static let key = "wehdathub.live_showing"

  @objc static func requiresMainQueueSetup() -> Bool { false }

  /// Resolves true when it is up or planned. False: too early for this iOS (the app asks again when it is next open).
  @objc(show:resolver:rejecter:)
  func show(_ showing: NSDictionary, resolver resolve: @escaping RCTPromiseResolveBlock, rejecter reject: @escaping RCTPromiseRejectBlock) {
    guard #available(iOS 16.2, *) else { return resolve(false) }
    guard let startsAt = (showing["startsAt"] as? NSNumber)?.doubleValue, let opensAt = (showing["opensAt"] as? NSNumber)?.doubleValue else {
      return reject("bad_showing", "startsAt and opensAt are needed", nil)
    }
    let text = { (key: String) in showing[key] as? String ?? "" }
    let signature = [text("id"), "\(startsAt)", text("title"), text("detail")].joined(separator: "|")
    let state = NextShowingAttributes.ContentState(
      startsAt: Date(timeIntervalSince1970: startsAt / 1000), title: text("title"), detail: text("detail"), started: text("started"))
    let attributes = NextShowingAttributes(url: text("url"), rtl: text("lang") == "ar")
    let opens = Date(timeIntervalSince1970: opensAt / 1000)
    Task { @MainActor in
      if UserDefaults.standard.string(forKey: Self.key) == signature { return resolve(true) }
      await Self.endAll()
      do {
        // Stale from the start of the showing: the countdown gives way to "started".
        let content = ActivityContent(state: state, staleDate: state.startsAt)
        if opens <= .now {
          _ = try Activity.request(attributes: attributes, content: content, pushType: nil)
        } else if #available(iOS 26.0, *) {
          let alert = AlertConfiguration(title: "\(state.title)", body: "\(state.detail)", sound: .default)
          _ = try Activity.request(attributes: attributes, content: content, pushType: nil, style: .standard, alertConfiguration: alert, start: opens)
        } else {
          return resolve(false)
        }
        UserDefaults.standard.set(signature, forKey: Self.key)
        resolve(true)
      } catch {
        reject("live_refused", error.localizedDescription, error)
      }
    }
  }

  @objc(end:rejecter:)
  func end(_ resolve: @escaping RCTPromiseResolveBlock, rejecter reject: @escaping RCTPromiseRejectBlock) {
    guard #available(iOS 16.2, *) else { return resolve(nil) }
    Task { @MainActor in
      await Self.endAll()
      resolve(nil)
    }
  }

  @available(iOS 16.2, *)
  private static func endAll() async {
    UserDefaults.standard.removeObject(forKey: key)
    for live in Activity<NextShowingAttributes>.activities { await live.end(nil, dismissalPolicy: .immediate) }
  }
}
