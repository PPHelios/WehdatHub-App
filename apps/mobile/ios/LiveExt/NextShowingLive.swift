import ActivityKit
import SwiftUI
import WidgetKit

@main
struct LiveExtBundle: WidgetBundle {
  var body: some Widget { NextShowingLive() }
}

/// The app's mint on dark ('brand-ink' in the dark colours of packages/shared/src/tokens.ts): both places are dark.
private let mint = Color(red: 110 / 255, green: 231 / 255, blue: 183 / 255)
private let ground = Color(red: 8 / 255, green: 45 / 255, blue: 37 / 255)

private struct Mark: View {
  var body: some View { Image(systemName: "calendar").foregroundStyle(mint).accessibilityHidden(true) }
}

/// Counts down by itself; after the start (the content is stale then) a check stands in its place.
private struct Countdown: View {
  let context: ActivityViewContext<NextShowingAttributes>
  var width: CGFloat = 62
  var body: some View {
    if context.isStale || context.state.startsAt <= .now {
      Image(systemName: "checkmark.circle").foregroundStyle(mint)
    } else {
      Text(timerInterval: Date.now...context.state.startsAt, countsDown: true)
        .monospacedDigit()
        .multilineTextAlignment(.center)
        .lineLimit(1)
        .minimumScaleFactor(0.7)
        .foregroundStyle(mint)
        .frame(maxWidth: width)
        .environment(\.locale, Locale(identifier: "en"))
    }
  }
}

private struct Words: View {
  let context: ActivityViewContext<NextShowingAttributes>
  var body: some View {
    VStack(alignment: .leading, spacing: 2) {
      Text(context.state.title).font(.headline).lineLimit(1).minimumScaleFactor(0.8)
      if context.isStale {
        Text(context.state.started).font(.subheadline).foregroundStyle(.white.opacity(0.8)).lineLimit(2)
      } else if !context.state.detail.isEmpty {
        Text(context.state.detail).font(.subheadline).foregroundStyle(.white.opacity(0.8)).lineLimit(2)
      }
    }
    .foregroundStyle(.white)
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}

struct NextShowingLive: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: NextShowingAttributes.self) { context in
      HStack(spacing: 12) {
        Mark().font(.title2)
        Words(context: context)
        Countdown(context: context, width: 90).font(.title2.weight(.bold))
      }
      .padding(16)
      .environment(\.layoutDirection, context.attributes.rtl ? .rightToLeft : .leftToRight)
      .activityBackgroundTint(ground)
      .activitySystemActionForegroundColor(.white)
      .widgetURL(URL(string: context.attributes.url))
    } dynamicIsland: { context in
      DynamicIsland {
        DynamicIslandExpandedRegion(.bottom) {
          HStack(spacing: 12) {
            Mark().font(.title2)
            Words(context: context)
            Countdown(context: context, width: 90).font(.title2.weight(.bold))
          }
          .padding(.horizontal, 6)
          .environment(\.layoutDirection, context.attributes.rtl ? .rightToLeft : .leftToRight)
        }
      } compactLeading: {
        Mark()
      } compactTrailing: {
        Countdown(context: context).font(.caption.weight(.semibold))
      } minimal: {
        Mark()
      }
      .widgetURL(URL(string: context.attributes.url))
      .keylineTint(mint)
    }
  }
}
