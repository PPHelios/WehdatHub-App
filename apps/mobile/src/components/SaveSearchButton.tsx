import React, { useState } from 'react';
import { View } from 'react-native';
import { AppText as Text } from './AppText';
import { BusySwitch } from './BusySwitch';
import { ApiClientError } from '@wehdathub/shared';
import { api } from '../api';
import { currentLang } from '../auth';
import { errorText, missingAlertText } from '../errors';
import { t } from '../i18n';
import { spacing, useTheme } from '../theme';
import { Button } from './Button';
import { Field } from './Field';
import { toastError } from './Toast';
import { sx } from '../sharedStyles';

/** Saves the search just made (the server gave its filters token) under a name. */
export function SaveSearchButton({ f }: { f: string }) {
  const { colors } = useTheme();
  const lang = currentLang();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [alerts, setAlerts] = useState(false);
  const [msg, setMsg] = useState<{ text: string; failed: boolean } | null>(null);
  const [saving, setSaving] = useState(false);
  // A second press while the request runs would save the same search twice.
  const save = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const { alertsBlocked } = await api.saveSearch(f, name, alerts);
      setMsg({ text: t(lang, 'savedOk') + (alertsBlocked?.length ? `\n${missingAlertText(alertsBlocked, lang)}` : ''), failed: false });
      setOpen(false);
    } catch (e) {
      setMsg({ text: toastError(e instanceof ApiClientError && e.code === 'limit_alerts' ? t(lang, 'limitAlerts') : errorText(e, lang)), failed: true });
    } finally {
      setSaving(false);
    }
  };
  return (
    <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.md, gap: spacing.sm }}>
      {open ? (
        <>
          <Field testID="save-search-name" label={t(lang, 'savedSearchName')} value={name} onChangeText={setName} />
          <View style={sx.flexDirectionRow_alignItemsCenter_justifyContentSpaceBetween}><Text style={[{ color: colors.text }, sx.flex1]}>{t(lang, 'alertsOn')}</Text><BusySwitch testID="save-search-alerts" value={alerts} onValueChange={setAlerts} /></View>
          <Button testID="save-search-go" label={t(lang, 'save')} onPress={save} loading={saving} disabled={!name.trim() || saving} />
        </>
      ) : (
        <Button testID="save-search" variant="secondary" icon="star" label={t(lang, 'saveSearch')} onPress={() => { setMsg(null); setOpen(true); }} />
      )}
      {msg ? <Text testID="save-search-msg" accessibilityRole={msg.failed ? 'alert' : undefined} style={{ color: msg.failed ? colors.danger : colors.accentText }}>{msg.text}</Text> : null}
    </View>
  );
}
