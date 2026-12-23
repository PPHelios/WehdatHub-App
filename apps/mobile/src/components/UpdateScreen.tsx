import React from 'react';
import { Linking, Platform } from 'react-native';
import { AppText as Text } from './AppText';
import type { AppConfig } from '@wehdathub/shared';
import { currentLang } from '../auth';
import { t } from '../i18n';
import { useTheme } from '../theme';
import { Button } from './Button';
import { MessageScreen } from './MessageScreen';
import { sx } from '../sharedStyles';

/** Shown instead of the app when the server no longer supports this version. */
export function UpdateScreen({ config }: { config: AppConfig }) {
  const { colors } = useTheme();
  const lang = currentLang();
  const url = Platform.OS === 'ios' ? config.storeUrl.ios : config.storeUrl.android;
  return (
    <MessageScreen testID="update-screen" title={t(lang, 'updateTitle')} hint={t(lang, 'updateHint')}>
      {url ? <Button label={t(lang, 'updateBtn')} onPress={() => Linking.openURL(url)} /> : <Text style={[{ color: colors.text }, sx.textAlignCenter]}>{t(lang, 'updateNoLink')}</Text>}
    </MessageScreen>
  );
}
