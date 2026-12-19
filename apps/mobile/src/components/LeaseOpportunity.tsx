import React, { useState } from 'react';
import { View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useQueryClient } from '@tanstack/react-query';
import type { RootStackParams } from '../navigation';
import { api } from '../api';
import { currentLang, useAuth } from '../auth';
import { t } from '../i18n';
import { errorText } from '../errors';
import { spacing, useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { Button } from './Button';

type Kind = 'buyer' | 'tenant' | 'seller' | 'landlord';

export function LeaseOpportunity({ code, party, contact, onClose }: {
  code: string;
  party: 'tenant' | 'owner';
  contact: { name: string | null; phone: string; ref?: string } | null;
  onClose: () => void;
}) {
  const lang = currentLang();
  const assigns = useAuth((s) => ['owner', 'manager', 'admin', 'team_lead'].includes(s.broker?.role ?? ''));
  const { colors } = useTheme();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const queries = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const choices: { kind: Kind; label: string }[] = party === 'tenant'
    ? [{ kind: 'tenant', label: t(lang, 'leaseActionRent') }, { kind: 'buyer', label: t(lang, 'leaseActionBuy') }]
    : [{ kind: 'landlord', label: t(lang, 'leaseActionFindTenant') }, { kind: 'seller', label: t(lang, 'leaseActionFindBuyer') }];

  const open = async (kind: Kind, label: string) => {
    if (busy) return;
    setError(null);
    const note = `${code} · ${label}`;
    if (contact?.ref) {
      setBusy(true);
      try {
        const { lead } = await api.lead(contact.ref);
        await api.leadNote(lead.ref, lead.version, note);
        for (const key of [['lead', lead.ref], ['leads'], ['today'], ['inbox']]) await queries.invalidateQueries({ queryKey: key });
        onClose();
        nav.navigate('Lead', { ref: lead.ref });
      } catch (e) {
        setError(errorText(e, lang));
      } finally {
        setBusy(false);
      }
    } else {
      onClose();
      nav.navigate('NewLead', { name: contact?.name ?? undefined, phone: contact?.phone, kind, notes: note });
    }
  };

  return <View style={{ gap: spacing.sm }}>
    <Text style={{ color: colors.muted }}>{contact?.ref
      ? (t(lang, assigns ? 'leaseActionNoteHint' : 'leaseActionNoteHintOwn'))
      : (t(lang, 'leaseActionIntentHint'))}</Text>
    {choices.map(({ kind, label }) => <Button key={kind} testID={`lease-opportunity-${kind}`} variant="secondary" home disabled={busy} label={label} onPress={() => open(kind, label)} />)}
    {error ? <Text accessibilityRole="alert" style={{ color: colors.danger }}>{error}</Text> : null}
  </View>;
}
