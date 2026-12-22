import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText as Text } from '../components/AppText';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { currentLang } from '../auth';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { pickContact } from '../contacts';
import { t } from '../i18n';
import type { RootStackParams } from '../navigation';
import { spacing, useTheme } from '../theme';

/** Opens the phone's contact picker and puts the chosen person on the new-lead form. Cancel goes back. */
export function ContactsScreen() {
  const { colors } = useTheme();
  const lang = currentLang();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const [failed, setFailed] = useState(false);
  const launch = useCallback(() => {
    setFailed(false);
    pickContact().then((c) => {
      if (c) nav.navigate('NewLead', { name: c.name, phone: c.phone });
      else if (nav.canGoBack()) nav.goBack();
      else nav.navigate('NewLead');
    }).catch(() => setFailed(true));
  }, [nav]);
  useEffect(() => { launch(); }, [launch]);

  if (!failed) return <View style={[styles.center, { backgroundColor: colors.bg }]} />;
  return (
    <View style={[styles.center, { backgroundColor: colors.bg }]}>
      <Card style={styles.card}>
        <Text testID="contacts-error" variant="body" accessibilityRole="alert" style={[styles.msg, { color: colors.danger }]}>{t(lang, 'contactsFailed')}</Text>
        <Button testID="contacts-retry" label={t(lang, 'retry')} onPress={launch} />
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  card: { alignSelf: 'stretch', padding: spacing.lg, gap: spacing.md },
  msg: { textAlign: 'center' },
});
