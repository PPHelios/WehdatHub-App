import ActivityKit
import Foundation

/// What the Dynamic Island and the lock screen show about the next showing. Compiled into the app and into LiveExt.
/// Every word comes from the app (src/nextShowing.ts), in the app's language. No client name: a locked phone shows it.
@available(iOS 16.2, *)
struct NextShowingAttributes: ActivityAttributes {
  struct ContentState: Codable, Hashable {
    var startsAt: Date
    var title: String
    var detail: String
    var started: String
  }

  var url: String
  var rtl: Bool
}
