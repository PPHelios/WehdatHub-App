import React from 'react';
import { PressableScale } from '../PressableScale';
import { View } from 'react-native';
import type { AssistantCardLink } from '@wehdathub/shared';
import { CardBlock } from '../SectionCard';

/** Shared shell of a chart block inside an answer card: the summary is its accessibility label; a block with a link opens that screen on tap. */
export function ChartFrame({ testID, title, subtitle, summary, link, onNavigate, children }: {
  testID: string;
  title?: string;
  subtitle?: string;
  summary?: string;
  link?: AssistantCardLink;
  onNavigate?: (screen: string, params?: Record<string, unknown>) => void;
  children: React.ReactNode;
}) {
  const linked = Boolean(link && onNavigate);
  const body = <View accessible={Boolean(summary) && !linked} accessibilityLabel={linked ? undefined : summary}>{children}</View>;
  return (
    <CardBlock testID={testID} title={title} subtitle={subtitle}>
      {link && onNavigate ? <PressableScale soft accessibilityRole="button" accessibilityLabel={summary} onPress={() => onNavigate(link.screen, link.params)}>{body}</PressableScale> : body}
    </CardBlock>
  );
}
