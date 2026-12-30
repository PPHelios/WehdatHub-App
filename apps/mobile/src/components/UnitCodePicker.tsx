import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import type { Lang } from '@wehdathub/shared';
import { api } from '../api';
import { spacing, radius, useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { Button } from './Button';
import { Field } from './Field';
import { PressableScale } from './PressableScale';

/** Unit code input with an optional inline live search picker so users can pick by name/compound or type the code directly. */
export const UnitCodePicker = React.forwardRef<React.ComponentRef<typeof Field> extends never ? never : any, {
  lang: Lang;
  label: string;
  value: string;
  onChangeText: (code: string) => void;
  testID?: string;
  editable?: boolean;
  returnKeyType?: 'next' | 'done';
  submitBehavior?: 'submit' | 'blurAndSubmit';
  onSubmitEditing?: () => void;
}>(function UnitCodePickerField({ lang, label, value, onChangeText, testID, editable = true, returnKeyType, submitBehavior, onSubmitEditing }, ref) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const q = value.trim();
  const results = useQuery({
    queryKey: ['unit-code-pick', q],
    queryFn: () => api.units({ q }),
    enabled: open && editable,
    staleTime: 15_000,
  });
  const items = (results.data?.items ?? []).slice(0, 6);
  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <View style={styles.field}>
          <Field
            ref={ref}
            editable={editable}
            testID={testID}
            label={label}
            value={value}
            onChangeText={(v) => { onChangeText(v); if (v.trim() && !open) setOpen(true); }}
            autoCapitalize="characters"
            returnKeyType={returnKeyType}
            submitBehavior={submitBehavior}
            onSubmitEditing={onSubmitEditing}
          />
        </View>
        {editable ? (
          <View style={styles.btn}>
            <Button
              size="sm"
              variant="secondary"
              testID={testID ? `${testID}-pick` : undefined}
              label={open ? (lang === 'ar' ? 'إخفاء' : 'Hide') : (lang === 'ar' ? 'اختر' : 'Pick')}
              onPress={() => setOpen((o) => !o)}
            />
          </View>
        ) : null}
      </View>
      {open && editable ? (
        <View style={[styles.list, { backgroundColor: colors.card, borderColor: colors.border }]}>
          {results.isFetching && !items.length ? (
            <Text variant="caption" style={[styles.empty, { color: colors.muted }]}>{lang === 'ar' ? 'بنبحث...' : 'Searching...'}</Text>
          ) : items.length ? items.map((u, i) => {
            const name = lang === 'ar' ? (u.compound || u.district || u.title) : (u.compound || u.district || u.title);
            return (
              <PressableScale
                key={u.code}
                soft
                accessibilityRole="button"
                onPress={() => { onChangeText(u.code); setOpen(false); }}
                style={[styles.item, i < items.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border }]}
              >
                <Text variant="bodySm" weight="bold" style={{ color: colors.text }}>{u.code}</Text>
                {name ? <Text variant="caption" numberOfLines={1} style={[styles.name, { color: colors.muted }]}>{name}</Text> : null}
              </PressableScale>
            );
          }) : (
            <Text variant="caption" style={[styles.empty, { color: colors.muted }]}>{lang === 'ar' ? 'مفيش وحدات مطابقة.' : 'No matching units.'}</Text>
          )}
        </View>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.xs },
  field: { flex: 1 },
  btn: { paddingBottom: 2 },
  list: { borderWidth: 1, borderRadius: radius.md, overflow: 'hidden' },
  item: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.sm, paddingVertical: spacing.sm, minHeight: 40 },
  name: { flex: 1 },
  empty: { padding: spacing.sm },
});
