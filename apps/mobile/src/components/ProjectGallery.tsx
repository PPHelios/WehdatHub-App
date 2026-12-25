import React, { useState } from 'react';
import { PressableScale } from './PressableScale';
import { StyleSheet, View } from 'react-native';
import { AppText as Text } from './AppText';
import { ApiClientError } from '@wehdathub/shared';
import type { Lang, ProjectImage, ProjectImageRole, UploadFile } from '@wehdathub/shared';
import { api } from '../api';
import { compressPhotos } from '../compress';
import { errorText } from '../errors';
import { MAX_PROJECT_PHOTOS } from '../projectRules';
import { fill, pt } from '../projectText';
import { pickPhotos } from '../photos';
import { radius, spacing, useTheme } from '../theme';
import { Button } from './Button';
import { Sheet } from './Sheet';
import { SmartImage } from './SmartImage';
import { toastError } from './Toast';

const ROLES: ProjectImageRole[] = ['shared', 'layout', 'hidden'];

/** What the server's gallery answers mean, in the broker's words. OFF, SORT_PDF and ALLOWANCE (pages left and needed) come back as errors. */
export function galleryError(e: unknown, lang: Lang): string {
  const T = pt(lang);
  if (e instanceof ApiClientError) {
    if (e.code === 'OFF') return T.galleryOff;
    if (e.code === 'SORT_PDF') return T.gallerySortPdf;
    if (e.code === 'ALLOWANCE') return fill(T.galleryAllowance, { left: String(e.extra.left ?? 0), needed: String(e.extra.needed ?? 0) });
  }
  return errorText(e, lang);
}

/** A project's photos for managers: add photos (all shared, no AI), the explicit "Sort with AI" (its cost shown first), a role per photo, delete. */
export function ProjectGallery({ projectId, images, lang, onChanged, canSort = true }: { canSort?: boolean; projectId: string; images: ProjectImage[]; lang: Lang; onChanged: () => void }) {
  const { colors } = useTheme();
  const T = pt(lang);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setMsg(null);
    setFailed(false);
    try { await fn(); setMsg(T.galleryDone); onChanged(); } catch (e) { setMsg(toastError(galleryError(e, lang))); setFailed(true); } finally { setBusy(false); }
  };
  const pick = async (): Promise<UploadFile[]> => compressPhotos(await pickPhotos(MAX_PROJECT_PHOTOS));
  const add = () => run(async () => { const f = await pick(); if (f.length) await api.projectPhotos(projectId, f); });
  // Spends pages of the month's allowance: ask first, with the cost.
  const [asking, setAsking] = useState(false);
  const sort = () => setAsking(true);
  const doSort = () => { setAsking(false); run(async () => { const f = await pick(); if (f.length) await api.projectGallery(projectId, f, { sort: true }); }); };
  const roleText = (r: ProjectImageRole) => (r === 'shared' ? T.roleShared : r === 'layout' ? T.roleLayout : T.roleHidden);
  return (
    <View testID="project-gallery" style={[styles.box, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <Text variant="heading" style={{ color: colors.text }}>{T.gallery}</Text>
      {images.map((i) => (
        <View key={i.id} style={styles.row}>
          <SmartImage uri={i.url} style={styles.thumb} />
          <View style={styles.flex}>
            <View style={styles.roles}>
              {ROLES.map((r) => (
                <PressableScale soft key={r} testID={`role-${i.id}-${r}`} accessibilityRole="button" accessibilityState={{ selected: i.role === r }} disabled={busy || i.role === r} onPress={() => run(() => api.projectImageRole(projectId, i.id, r))} style={[styles.role, { borderColor: i.role === r ? colors.primaryText : colors.muted }, i.role === r && { backgroundColor: colors.primarySoft }]}>
                  <Text variant="bodySm" style={{ color: i.role === r ? colors.primaryInk : colors.text }}>{roleText(r)}</Text>
                </PressableScale>
              ))}
            </View>
            <PressableScale soft testID={`delete-${i.id}`} accessibilityRole="button" disabled={busy} onPress={() => run(() => api.deleteProjectImage(projectId, i.id))} style={styles.del}>
              <Text style={{ color: colors.danger }}>{T.galleryDelete}</Text>
            </PressableScale>
          </View>
        </View>
      ))}
      <View style={styles.row}>
        <View style={styles.flex}><Button testID="gallery-add" label={T.galleryAdd} variant="secondary" disabled={busy} onPress={add} /></View>
        {canSort ? <View style={styles.flex}><Button testID="gallery-sort" label={T.gallerySort} variant="secondary" disabled={busy} onPress={sort} /></View> : null}
      </View>
      <Text testID="gallery-hint" variant="bodySm" style={{ color: colors.muted }}>{canSort ? T.gallerySortCost : T.gallerySortOff}</Text>
      {msg ? <Text testID="gallery-msg" accessibilityRole={failed ? 'alert' : undefined} style={{ color: failed ? colors.danger : colors.accentText }}>{msg}</Text> : null}
      <Sheet visible={asking} onClose={() => setAsking(false)} title={T.galleryConfirm} testID="gallery-sort-sheet">
        <Text variant="bodySm" style={{ color: colors.muted }}>{T.gallerySortCost}</Text>
        <Button testID="gallery-sort-go" label={T.gallerySort} onPress={doSort} />
        <Button testID="gallery-sort-cancel" label={T.cancel} variant="secondary" onPress={() => setAsking(false)} />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 1, borderRadius: radius.lg, padding: spacing.md, gap: spacing.sm },
  row: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
  flex: { flex: 1 },
  thumb: { width: 64, height: 64, borderRadius: radius.sm, overflow: 'hidden' },
  roles: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  role: { minHeight: 36, borderWidth: 1, borderRadius: 999, paddingHorizontal: spacing.md, justifyContent: 'center' },
  del: { minHeight: 44, justifyContent: 'center' },
});
