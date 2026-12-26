import React from 'react';
import { PressableScale } from './PressableScale';
import { Linking, StyleSheet } from 'react-native';
import { currentLang } from '../auth';
import { API_BASE_URL } from '../config';
import { t } from '../i18n';
import { useTheme } from '../theme';
import { Icon } from './Icon';

/** The short picture guides, one page each, shared with the website's "?" (its slugs are in the server's GUIDES). */
export type GuideSlug = 'to-review' | 'client-shortlist' | 'owner-confirm' | 'add-edit-unit';

/** The "?" in a screen's top bar: opens that screen's guide. */
export function HelpButton({ guide }: { guide: GuideSlug }) {
  const { colors } = useTheme();
  const lang = currentLang();
  return (
    <PressableScale soft testID={`help-${guide}`} accessibilityRole="link" accessibilityLabel={t(lang, 'howTo')} hitSlop={8} style={styles.btn}
      onPress={() => { Linking.openURL(`${API_BASE_URL}/app/guide?page=${guide}&lang=${lang}&app=1`).catch(() => undefined); }}>
      <Icon name="help" color={colors.text} size={22} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({ btn: { padding: 8 } });
