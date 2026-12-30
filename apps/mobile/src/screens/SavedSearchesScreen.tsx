import React, { useState } from 'react';
import { PressableScale } from '../components/PressableScale';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { AppText as Text } from '../components/AppText';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api';
import { currentLang } from '../auth';
import { Button } from '../components/Button';
import { Field } from '../components/Field';
import { EmptyView, ErrorView, Loading } from '../components/StateViews';
import { UnitCard } from '../components/UnitCard';
import { errorText } from '../errors';
import { toast } from '../components/Toast';
import { t } from '../i18n';
import { openAssistant } from '../searchLink';
import type { RootStackParams } from '../navigation';
import { radius, spacing, useTheme } from '../theme';

/** The broker's saved searches: how many units fit and how many are new; tap to see them; delete. */
export function SavedSearchesScreen() {
  const { colors, elev } = useTheme();
  const lang = currentLang();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const [open, setOpen] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [savingRename, setSavingRename] = useState(false);
  const list = useQuery({ queryKey: ['saved-searches'], queryFn: () => api.savedSearches() });
  const one = useQuery({ queryKey: ['saved-search', open], queryFn: () => api.savedSearch(open as string), enabled: Boolean(open) });
  if (list.isPending) return <Loading kind="rows" label={t(lang, 'loading')} />;
  if (!list.data) return <ErrorView message={errorText(list.error, lang)} retryLabel={t(lang, 'retry')} onRetry={async () => { await list.refetch(); }} />;
  const saveRename = async (id: string) => {
    const clean = draftName.trim();
    if (!clean) {
      toast(lang === 'ar' ? 'اكتب اسم الأول.' : 'Enter a name first.', true);
      return;
    }
    setSavingRename(true);
    try {
      await api.renameSavedSearch(id, clean);
      setRenaming(null);
      await list.refetch();
      toast(lang === 'ar' ? 'تم تغيير الاسم.' : 'Name updated.');
    } catch (e) {
      toast(errorText(e, lang), true);
    } finally {
      setSavingRename(false);
    }
  };
  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.pad} refreshControl={<RefreshControl refreshing={list.isRefetching} onRefresh={async () => { await list.refetch(); }} />}>
      {list.data.items.length === 0 ? <EmptyView title={t(lang, 'savedSearchesEmpty')} icon="bookmark" actionLabel={t(lang, 'searchNow')} onAction={() => openAssistant(nav)} /> : null}
      {list.data.items.map((s) => (
        <View key={s.id} style={[styles.card, elev('md'), { backgroundColor: colors.card, borderColor: colors.border }]}>
          <PressableScale soft testID={`saved-${s.id}`} accessibilityRole="button" onPress={() => setOpen(open === s.id ? null : s.id)}>
            <Text variant="body" weight="bold" style={{ color: colors.text }}>{s.alerts ? '🔔 ' : ''}{s.name}</Text>
            <Text style={{ color: colors.muted }}>{s.total} {t(lang, 'results')}{s.fresh ? ` · 🆕 ${s.fresh}` : ''}</Text>
          </PressableScale>
          {open === s.id && one.data ? one.data.items.map((u) => <UnitCard key={u.id} unit={u} lang={lang} onPress={() => nav.navigate('Unit', { code: u.code })} />) : null}
          {renaming === s.id ? (
            <View style={styles.renameBox}>
              <Field testID={`saved-rename-input-${s.id}`} label={lang === 'ar' ? 'الاسم الجديد' : 'New name'} value={draftName} onChangeText={setDraftName} maxLength={80} />
              <View style={styles.actions}>
                <View style={styles.flex}><Button testID={`saved-rename-save-${s.id}`} label={t(lang, 'save')} loading={savingRename} disabled={savingRename} onPress={() => saveRename(s.id)} /></View>
                <View style={styles.flex}><Button testID={`saved-rename-cancel-${s.id}`} variant="secondary" label={t(lang, 'cancel')} disabled={savingRename} onPress={() => setRenaming(null)} /></View>
              </View>
            </View>
          ) : (
            <View style={styles.actions}>
              <View style={styles.flex}><Button testID={`saved-rename-${s.id}`} variant="secondary" label={lang === 'ar' ? 'تغيير الاسم' : 'Rename'} onPress={() => { setRenaming(s.id); setDraftName(s.name); }} /></View>
              <View style={styles.flex}><Button testID={`saved-delete-${s.id}`} variant="secondary" label={t(lang, 'delete')} onPress={async () => { try { await api.deleteSavedSearch(s.id); setOpen(null); await list.refetch(); } catch (e) { toast(errorText(e, lang), true); } }} /></View>
            </View>
          )}
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  pad: { padding: spacing.xl, gap: spacing.md },
  card: { borderWidth: 1, borderRadius: radius.card, padding: spacing.md, gap: spacing.sm },
  renameBox: { gap: spacing.sm },
  actions: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
});
