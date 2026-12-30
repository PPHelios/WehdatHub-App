// Split out of WhatsAppImportScreen: review list header and confirmation sheet.
import React from 'react';
import { View } from 'react-native';
import { contactPhoneSchema, type Lang, type UnitFields } from '@wehdathub/shared';
import { AppText as Text } from '../components/AppText';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { Expandable } from '../components/Expandable';
import { Chevron, Icon } from '../components/Icon';
import { PhoneField } from '../components/PhoneField';
import { PressableScale } from '../components/PressableScale';
import { useSelectionHighlight } from '../components/SelectionHighlight';
import { Sheet } from '../components/Sheet';
import { StatusBanner } from '../components/StatusBanner';
import { isSoloWorkspace, useRightsState } from '../rights';
import { useTheme } from '../theme';
import { importCounts, lacksDealType, lacksOwnerPhone, withDealType, withOwnerPhone } from '../whatsappImport';
import type { ImportPost } from '../whatsappImport';
import { fill, wi } from '../whatsappImportText';
import { styles } from './WhatsAppImport.styles';

export type WaFilter = 'all' | 'new' | 'updated' | 'fix';
export type WaAskState = { title: string; body?: string; cancel: string; go: string; destructive?: boolean; onGo: () => void } | null;
export type WaResultState = { saved: number; created: number; updated: number; unchanged: string[]; failed: number; photosFailed: string[] } | null;

export function ReviewHeader({
  W,
  lang,
  J,
  counts,
  truncated,
  videos,
  missing,
  codeStatus,
  adding,
  retryCodes,
  hasTools,
  toolsOpen,
  onToggleTools,
  bulkCount,
  bulkBusy,
  applyBulk,
  ownerAll,
  onChangeOwnerAll,
  ownerBad,
  setOwnerBad,
  bulkNote,
  discardErrors,
  selectValid,
  viewCounts,
  hideUnchanged,
  onToggleHideUnchanged,
  memCount,
  confirmForget,
  forgotNote,
  readFailed,
  retryDetails,
  showDiscarded,
  onToggleDiscarded,
  earlierN,
  restoreAll,
  list,
  restore,
  result,
  kindsShown,
  filterSelection,
  filter,
  setFilter,
  onSeeUnits,
  priorSaved,
  showPrior,
  onTogglePrior,
  bringBack,
}: {
  W: ReturnType<typeof wi>;
  lang: Lang;
  J: string;
  counts: ReturnType<typeof importCounts>;
  truncated: { shown: number; total: number; date: string } | null;
  videos: number;
  missing: number;
  codeStatus: 'checking' | 'done' | 'failed';
  adding: boolean;
  retryCodes: () => void;
  hasTools: boolean;
  toolsOpen: boolean;
  onToggleTools: () => void;
  bulkCount: { deal: number; owner: number };
  bulkBusy: 'rent' | 'sale' | 'owner' | null;
  applyBulk: (action: 'rent' | 'sale' | 'owner', change: (f: UnitFields) => UnitFields, which: (p: ImportPost) => boolean) => Promise<void>;
  ownerAll: string;
  onChangeOwnerAll: (v: string) => void;
  ownerBad: boolean;
  setOwnerBad: (v: boolean) => void;
  bulkNote: string | null;
  discardErrors: () => void;
  selectValid: () => void;
  viewCounts: { new: number; updated: number; fix: number; unchanged: number };
  hideUnchanged: boolean;
  onToggleHideUnchanged: () => void;
  memCount: number;
  confirmForget: () => void;
  forgotNote: 'ok' | 'fail' | null;
  readFailed: boolean;
  retryDetails: () => void;
  showDiscarded: boolean;
  onToggleDiscarded: () => void;
  earlierN: number;
  restoreAll: () => void;
  list: ImportPost[];
  restore: (id: string) => void;
  result: WaResultState;
  kindsShown: number;
  filterSelection: ReturnType<typeof useSelectionHighlight>;
  filter: WaFilter;
  setFilter: (f: WaFilter) => void;
  onSeeUnits: () => void;
  priorSaved: ImportPost[];
  showPrior: boolean;
  onTogglePrior: () => void;
  bringBack: (id: string) => void;
}) {
  const { colors, fills } = useTheme();
  const solo = isSoloWorkspace(useRightsState().workspace);
  return (
    <View style={styles.headerBox}>
      <Text testID="wa-summary" weight="bold" style={{ color: colors.text }}>{fill(W.readyLine, { n: counts.willSave, m: counts.errors })}</Text>
      {truncated ? <Text testID="wa-truncated" style={{ color: colors.accentText }}>{fill(W.truncated, { n: truncated.shown, m: truncated.total, d: truncated.date })}</Text> : null}
      {videos ? <Text style={{ color: colors.muted }}>{fill(W.videos, { n: videos })}</Text> : null}
      {missing ? <Text style={{ color: colors.muted }}>{fill(W.missing, { n: missing })}</Text> : null}
      {counts.saved > 0 ? <Text testID="wa-saved-line" style={{ color: colors.text }}>{fill(W.doneLine, { a: counts.saved })}</Text> : null}
      {codeStatus === 'failed' ? (
        <Card testID="wa-codes-failed" accentColor={colors.danger} variant="accent" style={styles.card}>
          <Text weight="bold" style={{ color: colors.danger }}>{W.codesFailed}</Text>
          <Button testID="wa-codes-retry" label={W.retry} variant="secondary" disabled={adding} onPress={retryCodes} />
        </Card>
      ) : null}
      {hasTools ? (
        <PressableScale soft testID="wa-tools-toggle" accessibilityRole="button" accessibilityState={{ expanded: toolsOpen }} onPress={onToggleTools} style={[styles.row, styles.toolsHead]}>
          <Icon name="tools" size={16} color={colors.text} />
          <Text weight="bold" style={[styles.flex, { color: colors.text }]}>{W.tools}</Text>
          <Chevron color={colors.muted} rtl={lang !== 'en'} expanded={toolsOpen} />
        </PressableScale>
      ) : null}
      <Expandable open={toolsOpen}>
      <View testID="wa-tools" style={styles.gap}>
      {bulkCount.deal + bulkCount.owner > 0 ? (
        <Card testID="wa-bulk" style={styles.card}>
          <View style={styles.iconRow}><Icon name="tools" size={16} color={colors.text} /><Text variant="body" weight="bold" style={{ color: colors.text }}>{W.bulkTitle}</Text></View>
          {bulkCount.deal > 0 ? (
            <View style={styles.gap}>
              <Text variant="bodySm" style={{ color: colors.text }}>{fill(W.bulkDeal, { n: bulkCount.deal })}</Text>
              <View style={styles.row}>
                <View style={styles.flex}><Button testID="wa-all-rent" label={W.allRent} variant="secondary" loading={bulkBusy === 'rent'} disabled={adding || Boolean(bulkBusy)} onPress={() => applyBulk('rent', (f) => withDealType(f, 'rent'), lacksDealType)} /></View>
                <View style={styles.flex}><Button testID="wa-all-sale" label={W.allSale} variant="secondary" loading={bulkBusy === 'sale'} disabled={adding || Boolean(bulkBusy)} onPress={() => applyBulk('sale', (f) => withDealType(f, 'sale'), lacksDealType)} /></View>
              </View>
            </View>
          ) : null}
          {bulkCount.owner > 0 ? (
            <View style={styles.gap}>
              <Text variant="bodySm" style={{ color: colors.text }}>{fill(W.bulkOwner, { n: bulkCount.owner })}</Text>
              <PhoneField lang={lang} testID="wa-owner-all" label="" value={ownerAll} onChangeText={onChangeOwnerAll} placeholder={W.bulkOwnerPlaceholder} invalid={ownerBad} />
              <Button testID="wa-owner-apply" label={W.bulkOwnerApply} variant="secondary" loading={bulkBusy === 'owner'} disabled={adding || Boolean(bulkBusy)} onPress={() => {
                const ok = contactPhoneSchema.safeParse(ownerAll.trim());
                if (!ok.success) { setOwnerBad(true); return undefined; }
                return applyBulk('owner', (f) => withOwnerPhone(f, ownerAll.trim()), lacksOwnerPhone);
              }} />
            </View>
          ) : null}
          {bulkNote && counts.remaining > 0 ? <StatusBanner tone="success" testID="wa-bulk-done" message={bulkNote} /> : null}
        </Card>
      ) : bulkNote && counts.remaining > 0 ? <StatusBanner tone="success" testID="wa-bulk-done" message={bulkNote} /> : null}
      {counts.errors + counts.unchanged > 0 ? <Button testID="wa-discard-errors" label={fill(W.discardErrors, { x: counts.errors, y: counts.unchanged })} variant="secondary" size="sm" disabled={adding} onPress={discardErrors} /> : null}
      {counts.remaining > 0 ? <Button testID="wa-select-valid" label={W.selectValid} variant="secondary" size="sm" disabled={adding} onPress={selectValid} /> : null}
      {viewCounts.unchanged > 0 ? (
        <PressableScale soft testID="wa-hide-unchanged" accessibilityRole="checkbox" accessibilityState={{ checked: hideUnchanged }} onPress={onToggleHideUnchanged} style={styles.row}>
          <View style={[styles.box, { borderColor: colors.primaryText }, hideUnchanged && { backgroundColor: colors.primary }]}>
            {hideUnchanged ? <Icon name="check" size={16} color={colors.onPrimary} /> : null}
          </View>
          <Text style={[styles.flex, { color: colors.text }]}>{W.hideUnchanged}</Text>
        </PressableScale>
      ) : null}
      {memCount > 0 ? <PressableScale soft testID="wa-forget" accessibilityRole="button" disabled={adding} style={styles.hit} onPress={confirmForget}><Text style={[styles.underline, { color: colors.muted }]}>{solo ? W.forgetSolo : W.forget}</Text></PressableScale> : null}
      {forgotNote === 'ok' ? <StatusBanner tone="success" testID="wa-forgot-note" message={solo ? W.forgottenSolo : W.forgotten} /> : null}
      {forgotNote === 'fail' ? <StatusBanner tone="danger" testID="wa-forgot-failed" message={W.forgetFailed} /> : null}
      </View>
      </Expandable>
      {readFailed ? (
        <Card testID="wa-read-failed" accentColor={colors.danger} variant="accent" style={styles.card}>
          <Text weight="bold" style={{ color: colors.danger }}>{W.readFailed}</Text>
          <Button testID="wa-read-retry" label={W.retry} variant="secondary" onPress={retryDetails} />
        </Card>
      ) : null}
      {counts.discarded > 0 ? (
        <Card testID="wa-discarded-bar" style={styles.card}>
          <View style={styles.row}>
            <PressableScale soft testID="wa-discarded-toggle" accessibilityRole="button" style={styles.flex} onPress={onToggleDiscarded}>
              <Text style={{ color: colors.text }}>{fill(W.discardedLine, { n: counts.discarded })}</Text>
              {earlierN > 0 ? <Text testID="wa-earlier-line" variant="caption" style={{ color: colors.muted }}>{fill(W.earlierLine, { n: earlierN })}</Text> : null}
            </PressableScale>
            <PressableScale soft testID="wa-restore-all" accessibilityRole="button" disabled={adding} style={styles.hit} onPress={restoreAll}><Text weight="bold" style={{ color: colors.primaryInk }}>{W.restoreAll}</Text></PressableScale>
          </View>
          {showDiscarded ? list.filter((p) => p.discarded && p.state !== 'saved').map((p) => (
            <View key={p.id} style={styles.row}>
              <Text variant="caption" style={[styles.flex, { color: colors.muted }]} numberOfLines={1}>{p.post.code ? `${p.post.code} · ` : ''}{p.post.orig || p.post.text}</Text>
              <PressableScale soft testID={`wa-restore-${p.id}`} accessibilityRole="button" accessibilityLabel={fill(W.restorePost, { c: p.post.code ?? p.id })} disabled={adding} style={styles.hit} onPress={() => restore(p.id)}><Text weight="bold" style={{ color: colors.primaryInk }}>{W.restore}</Text></PressableScale>
            </View>
          )) : null}
        </Card>
      ) : null}
      {result ? (
        <Card testID="wa-result" style={styles.card}>
          <Text weight="bold" style={{ color: colors.text }}>{W.resultTitle}</Text>
          <Text style={{ color: colors.text }}>{fill(W.resultLine, { n: result.saved, a: result.created, b: result.updated, y: result.unchanged.length })}</Text>
          {result.unchanged.length ? <Text testID="wa-result-unchanged" style={{ color: colors.muted }}>{fill(W.resultUnchanged, { list: result.unchanged.join(J) })}</Text> : null}
          {result.photosFailed.length ? <Text testID="wa-result-photos" style={{ color: colors.danger }}>{fill(W.resultPhotosFailed, { list: result.photosFailed.join(J) })}</Text> : null}
          {result.failed ? <Text style={{ color: colors.danger }}>{fill(W.resultFailed, { n: result.failed })} · {W.failedNext}</Text> : <Text style={{ color: colors.muted }}>{W.resultNext}</Text>}
        </Card>
      ) : null}
      {kindsShown > 1 ? (
        <View style={styles.chips}>
          {filterSelection.highlight}
          {([['all', W.filterAll, viewCounts.new + viewCounts.updated + viewCounts.fix + (hideUnchanged ? 0 : viewCounts.unchanged)], ['new', W.filterNew, viewCounts.new], ['updated', W.filterUpdated, viewCounts.updated], ['fix', W.filterFix, viewCounts.fix]] as const).map(([k, label, n]) => (
            <PressableScale soft key={k} onLayout={filterSelection.measure(k)} testID={`wa-filter-${k}`} accessibilityRole="button" accessibilityState={{ selected: filter === k }} onPress={() => setFilter(k)}
              style={[styles.chip, { borderColor: filter === k ? colors.primary : colors.border }, filter === k && !filterSelection.highlight && fills.action]}>
              <Text weight={filter === k ? 'bold' : 'regular'} style={{ color: filter === k ? colors.onPrimary : colors.text }}>{label} ({n})</Text>
            </PressableScale>
          ))}
        </View>
      ) : null}
      {counts.remaining === 0 ? (
        <View style={styles.gap}>
          <Text testID="wa-all-added" weight="bold" style={[styles.tc, { color: colors.text }]}>{W.allAdded}</Text>
          <Button testID="wa-see-units" label={W.seeUnits} onPress={onSeeUnits} />
        </View>
      ) : null}
      {priorSaved.length > 0 ? (
        <Card testID="wa-prior-bar" style={styles.card}>
          <View style={styles.row}>
            <Text testID="wa-prior-line" style={[styles.flex, { color: colors.text }]}>{fill(W.priorLine, { n: priorSaved.length })}</Text>
            <PressableScale soft testID="wa-prior-toggle" accessibilityRole="button" style={styles.hit} onPress={onTogglePrior}><Text weight="bold" style={{ color: colors.primaryInk }}>{showPrior ? W.priorHide : W.priorShow}</Text></PressableScale>
          </View>
          {showPrior ? priorSaved.map((p) => (
            <View key={p.id} style={styles.row}>
              <Text variant="caption" style={[styles.flex, { color: colors.muted }]} numberOfLines={1}>{p.post.code ? `${p.post.code} · ` : ''}{p.post.orig || p.post.text}</Text>
              <PressableScale soft testID={`wa-bring-${p.id}`} accessibilityRole="button" accessibilityLabel={fill(W.restorePost, { c: p.post.code ?? p.id })} disabled={adding} style={styles.hit} onPress={() => bringBack(p.id)}><Text weight="bold" style={{ color: colors.primaryInk }}>{W.restore}</Text></PressableScale>
            </View>
          )) : null}
        </Card>
      ) : null}
    </View>
  );
}

export function AskSheet({ ask, onClose }: { ask: WaAskState; onClose: () => void }) {
  const { colors } = useTheme();
  return (
    <Sheet visible={Boolean(ask)} onClose={onClose} title={ask?.title} testID="wa-ask">
      {ask?.body ? <Text testID="wa-ask-body" style={{ color: colors.muted }}>{ask.body}</Text> : null}
      <Button testID="wa-ask-go" label={ask?.go ?? ''} variant={ask?.destructive ? 'danger' : 'primary'} onPress={() => { const go = ask?.onGo; onClose(); go?.(); }} />
      <Button testID="wa-ask-cancel" label={ask?.cancel ?? ''} variant="secondary" onPress={onClose} />
    </Sheet>
  );
}
