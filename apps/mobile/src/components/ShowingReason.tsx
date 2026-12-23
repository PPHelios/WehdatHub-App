import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { SHOWING_REASONS } from '@wehdathub/shared';
import { api } from '../api';
import { currentLang } from '../auth';
import { errorText } from '../errors';
import { t } from '../i18n';
import { spacing, useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { Button } from './Button';
import { Card } from './Card';
import { toast } from './Toast';

/** One tap after a showing: what the client made of it. Leaving it is fine. */
export function ShowingReason({ leadRef }: { leadRef: string }) {
  const { colors } = useTheme();
  const lang = currentLang();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['lead', leadRef, 'showing-reason'], queryFn: () => api.showingReason(leadRef), retry: false });
  const [busy, setBusy] = useState(false);
  const eventId = q.data?.ask?.eventId;
  if (!eventId) return null;
  const save = async (reaction: (typeof SHOWING_REASONS)[number]) => {
    setBusy(true);
    try {
      const out = await api.saveShowingReason(leadRef, eventId, reaction);
      if (out.suggestStage) toast(t(lang, 'srSuggest'));
    } catch (e) {
      toast(errorText(e, lang), true);
    }
    await qc.invalidateQueries({ queryKey: ['lead', leadRef] });
    setBusy(false);
  };
  return (
    <Card>
      <View testID="showing-reason" style={styles.body}>
        <Text weight="bold" style={{ color: colors.text }}>{t(lang, 'srTitle')}</Text>
        {SHOWING_REASONS.map((r) => <Button key={r} size="sm" variant="secondary" testID={`reason-${r}`} label={t(lang, `sr_${r}`)} disabled={busy} onPress={() => { void save(r); }} />)}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({ body: { gap: spacing.sm } });
