import React, { useState } from 'react';
import { PressableScale } from './PressableScale';
import { Linking, StyleSheet, View } from 'react-native';
import { pt } from '../projectText';
import { spacing, typeScale, useTheme } from '../theme';
import type { Lang } from '@wehdathub/shared';
import { AppText as Text } from './AppText';
import { Button } from './Button';
import { sendOnWhatsApp } from './ProjectList';
import { toast } from './Toast';

type Row = Record<string, unknown>;

/** May this file go to a client? The server's rule (services/catalogue.js clientMaterials). */
const sendable = (m: Row) => Boolean(m.client_visible) && m.kind !== 'price_sheet' && m.check_status !== 'broken';

/** A project's files and links: a tap opens one in the phone's own app; ticked ones go to a client as one WhatsApp message. */
export function ProjectFiles({ materials, projectName, lang }: { materials: Row[]; projectName: string; lang: Lang }) {
  const [sending, setSending] = useState(false);
  const { colors } = useTheme();
  const T = pt(lang);
  const [picked, setPicked] = useState<string[]>([]);
  const open = (url: string) => Linking.openURL(url).catch(() => toast(T.cannotOpen, true));
  const chosen = materials.filter((m) => sendable(m) && picked.includes(String(m.id)));
  return (
    <View style={styles.list}>
      {materials.map((m) => {
        const id = String(m.id);
        const on = picked.includes(id);
        return (
          <View key={id} style={styles.row}>
            {sendable(m) ? (
              <PressableScale soft testID={`file-tick-${id}`} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={String(m.label)} hitSlop={8} style={styles.tick}
                onPress={() => setPicked(on ? picked.filter((x) => x !== id) : [...picked, id])}>
                <Text style={[styles.box, { color: on ? colors.primaryInk : colors.muted }]}>{on ? '☑' : '☐'}</Text>
              </PressableScale>
            ) : <View style={styles.tick}><Text style={{ color: colors.muted }}>🔒</Text></View>}
            <PressableScale soft testID={`file-open-${id}`} accessibilityRole="link" style={styles.name} onPress={() => open(String(m.url))}>
              <Text style={{ color: colors.primaryInk }}>{String(m.label)}</Text>
            </PressableScale>
          </View>
        );
      })}
      {chosen.length ? <Button testID="files-send" label={T.whatsapp} loading={sending} onPress={async () => { if (sending) return; setSending(true); try { await sendOnWhatsApp([projectName, ...chosen.map((m) => `${m.label}: ${m.url}`)].join('\n')); } finally { setSending(false); } }} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  tick: { width: 32, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  box: { ...typeScale.title },
  name: { flex: 1, minHeight: 44, justifyContent: 'center' },
});
