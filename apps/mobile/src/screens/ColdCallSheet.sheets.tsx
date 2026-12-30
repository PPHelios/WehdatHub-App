// Split out of ColdCallSheetScreen: bottom sheets.
import React from 'react';
import { ScrollView, View } from 'react-native';
import type { ColdCallRow, ColdCallStatus, Lang, LeadRequestCriteria } from '@wehdathub/shared';
import { AppText as Text } from '../components/AppText';
import { Button } from '../components/Button';
import { Chips } from '../components/Chips';
import { cairoToday, DayPicker } from '../components/DayPicker';
import { Field } from '../components/Field';
import { LeadRequestFields } from '../components/LeadRequestFields';
import { PressableScale } from '../components/PressableScale';
import { Sheet, type ChoiceAsk } from '../components/Sheet';
import { viewingInstant } from '../components/ViewingForm';
import { t } from '../i18n';
import { useTheme } from '../theme';
import { CB_HOURS, QUICK_OUTCOMES, STATUS_KEY } from './ColdCallSheet.parts';
import { styles } from './ColdCallSheet.styles';

export type AssignTarget = { kind: 'sheet' } | { kind: 'row'; row: ColdCallRow } | null;

export function MoreRowSheet({
  moreRow,
  lang,
  sheetKindFallback,
  calling,
  includeNotes,
  solo,
  brokersCount,
  statusPending,
  removalPending,
  onClose,
  onToggleIncludeNotes,
  onOpenConvert,
  onConvertOwner,
  onOpenCreateUnit,
  onQuickNote,
  onAssignRow,
  onStatus,
  onAsk,
  onRequestRemoval,
}: {
  moreRow: ColdCallRow | null;
  lang: Lang;
  sheetKindFallback?: string;
  calling: boolean;
  includeNotes: boolean;
  solo?: boolean;
  brokersCount: number;
  statusPending: boolean;
  removalPending: boolean;
  onClose: () => void;
  onToggleIncludeNotes: () => void;
  onOpenConvert: (row: ColdCallRow) => void;
  onConvertOwner: (row: ColdCallRow, stay?: boolean) => void;
  onOpenCreateUnit: (row: ColdCallRow) => void;
  onQuickNote: (row: ColdCallRow) => void;
  onAssignRow: (row: ColdCallRow) => void;
  onStatus: (row: ColdCallRow, next: ColdCallStatus) => void;
  onAsk: (ask: ChoiceAsk) => void;
  onRequestRemoval: (row: ColdCallRow) => void;
}) {
  const { colors } = useTheme();
  return (
    <Sheet visible={Boolean(moreRow)} onClose={onClose} title={t(lang, 'moreOptions')} testID="cc-row-more">
      {moreRow ? (() => {
        const item = moreRow;
        const statusLocked = ['converted', 'existing_lead', 'need_unit', 'unit_collected'].includes(item.status);
        const canAct = item.canWork && !statusLocked;
        const dialPhone = item.call_phone === undefined ? item.phone_e164 : item.call_phone;
        return (
          <ScrollView contentContainerStyle={styles.modalBody}>
            {item.canWork && item.status !== 'do_not_contact' && !item.converted_owner_id && !item.converted_lead_id && item.status !== 'existing_lead' ? (
              (item.sheet_kind ?? sheetKindFallback) === 'owners'
                ? <Button home variant="secondary" label={t(lang, 'cc_addAsLead')} onPress={() => { onClose(); onOpenConvert(item); }} />
                : <Button home variant="secondary" label={t(lang, calling ? 'cc_ownerNext' : 'cc_addOwner')} onPress={() => { onClose(); onConvertOwner(item); }} />
            ) : null}
            {calling && (item.sheet_kind ?? sheetKindFallback) !== 'owners' && item.canWork && !item.converted_owner_id && item.status !== 'do_not_contact' ?
              <Button home variant="secondary" label={t(lang, 'cc_ownerStay')} onPress={() => { onClose(); onConvertOwner(item, true); }} /> : null}
            {item.canWork && item.status !== 'unit_collected' ? (
              <Button
                testID={`cc-create-unit-${item.id}`}
                size="sm"
                variant="secondary"
                icon="building"
                label={t(lang, 'cc_createUnit')}
                onPress={() => { onClose(); onOpenCreateUnit(item); }}
              />
            ) : null}
            <PressableScale soft
              testID="cc-include-notes-toggle"
              accessibilityRole="checkbox"
              accessibilityState={{ checked: includeNotes }}
              onPress={onToggleIncludeNotes}
              style={styles.notesToggleRow}
            >
              <Text variant="caption" weight="bold" style={{ color: includeNotes ? colors.primaryInk : colors.muted }}>
                {includeNotes ? '☑' : '☐'} {t(lang, 'cc_includeNotes')}
              </Text>
            </PressableScale>
            {item.canWork ? (
              <Button
                testID={`cc-note-btn-${item.id}`}
                size="sm"
                variant="quiet" home
                icon="edit"
                label={t(lang, 'cc_quickNote')}
                onPress={() => { onClose(); onQuickNote(item); }}
              />
            ) : null}
            {item.canAssign && !statusLocked && brokersCount > 0 ? (
              <Button
                testID={`cc-assign-btn-${item.id}`}
                size="sm"
                variant="quiet" home
                icon="team"
                label={t(lang, 'cc_assignRow')}
                onPress={() => { onClose(); onAssignRow(item); }}
              />
            ) : null}
            {canAct && dialPhone && item.status !== 'do_not_contact' ? <>
              <Button home variant="secondary" testID={`cc-status-wrong_number-${item.id}`} label={t(lang, 'cc_wrong_number')} disabled={statusPending}
                onPress={() => { onClose(); onStatus(item, 'wrong_number'); }} />
              <Button home variant="critical" testID={`cc-status-do_not_contact-${item.id}`} label={t(lang, 'cc_do_not_contact')} disabled={statusPending}
                onPress={() => { onClose(); onAsk({ title: t(lang, 'cc_dncAsk'), body: t(lang, 'cc_dncAskBody'), actions: [{ label: t(lang, 'cc_do_not_contact'), variant: 'danger', testID: 'cc-dnc-confirm', onPress: () => onStatus(item, 'do_not_contact') }] }); }} />
            </> : null}
            {!solo && canAct && dialPhone ? (
              <Button
                testID={`cc-removal-${item.id}`}
                size="sm"
                variant="quiet" home
                icon="trash"
                label={t(lang, 'cc_requestRemoval')}
                loading={removalPending}
                onPress={() => { onClose(); onAsk({ title: t(lang, 'cc_requestRemoval'), body: t(lang, 'cc_requestRemovalBody'), actions: [{ label: t(lang, 'cc_requestRemoval'), variant: 'primary', testID: 'cc-removal-confirm', onPress: () => onRequestRemoval(item) }] }); }}
              />
            ) : null}
          </ScrollView>
        );
      })() : null}
    </Sheet>
  );
}

export function SheetManageSheet({
  visible,
  lang,
  isManager,
  canManage,
  solo,
  brokersCount,
  sheetStatus,
  onClose,
  onShowResults,
  onShowRuns,
  onShowReview,
  onShowBlocked,
  onAssignSheet,
  onAskArchive,
}: {
  visible: boolean;
  lang: Lang;
  isManager: boolean;
  canManage: boolean;
  solo?: boolean;
  brokersCount: number;
  sheetStatus?: string;
  onClose: () => void;
  onShowResults: () => void;
  onShowRuns: () => void;
  onShowReview: () => void;
  onShowBlocked: () => void;
  onAssignSheet: () => void;
  onAskArchive: (archived: boolean) => void;
}) {
  return (
    <Sheet visible={visible} onClose={onClose} title={t(lang, 'cc_manageSheet')} testID="cc-management-sheet">
      <ScrollView style={styles.pickerScroll} contentContainerStyle={styles.modalBody}>
        {isManager ? <>
          <Button testID="cc-open-results" variant="secondary" label={t(lang, 'cc_results')} onPress={() => { onClose(); onShowResults(); }} />
          <Button variant="secondary" label={t(lang, 'cc_campaigns')} onPress={() => { onClose(); onShowRuns(); }} />
          {!solo ? <Button testID="cc-open-review" variant="secondary" label={t(lang, 'cc_reviewNumbers')} onPress={() => { onClose(); onShowReview(); }} /> : null}
          <Button testID="cc-open-blocked" variant="secondary" label={t(lang, 'cc_do_not_contact')} onPress={() => { onClose(); onShowBlocked(); }} />
        </> : null}
        {canManage && brokersCount > 0 ? <Button testID="cc-assign-sheet" variant="secondary" label={t(lang, 'cc_assignSheet')} onPress={() => { onClose(); onAssignSheet(); }} /> : null}
        {canManage ? <Button testID="cc-archive-sheet" variant="quiet" home label={t(lang, sheetStatus === 'archived' ? 'cc_restoreSheet' : 'cc_archiveSheet')} onPress={() => {
          onClose();
          onAskArchive(sheetStatus !== 'archived');
        }} /> : null}
      </ScrollView>
    </Sheet>
  );
}

export function LogOutcomeSheet({
  logRow,
  lang,
  statusPending,
  pendingStatus,
  onClose,
  onStatus,
  onAskDnc,
  onOpenCallback,
  onOpenConvert,
}: {
  logRow: ColdCallRow | null;
  lang: Lang;
  statusPending: boolean;
  pendingStatus?: ColdCallStatus;
  onClose: () => void;
  onStatus: (row: ColdCallRow, next: ColdCallStatus) => void;
  onAskDnc: (row: ColdCallRow) => void;
  onOpenCallback: (row: ColdCallRow) => void;
  onOpenConvert?: (row: ColdCallRow) => void;
}) {
  return (
    <Sheet visible={Boolean(logRow)} onClose={onClose} title={t(lang, 'cc_logOutcome')} testID="cc-log-sheet">
      <View style={styles.modalBody}>
        {QUICK_OUTCOMES.map(({ status: st }) => (
          <Button
            key={st}
            testID={`cc-log-${st}`}
            variant={st === 'do_not_contact' ? 'danger' : 'secondary'}
            label={t(lang, STATUS_KEY[st])}
            disabled={statusPending}
            loading={statusPending && pendingStatus === st}
            onPress={() => {
              if (!logRow) return;
              if (st === 'do_not_contact') {
                onClose();
                onAskDnc(logRow);
              } else onStatus(logRow, st);
            }}
          />
        ))}
        <Button testID="cc-log-call_back" variant="secondary" label={t(lang, 'cc_call_back')} onPress={() => { const row = logRow; onClose(); if (row) onOpenCallback(row); }} />
        {onOpenConvert && logRow ? (
          <Button testID="cc-log-convert" variant="tonal" icon="user-plus" label={t(lang, 'cc_addAsLead')} onPress={() => { const row = logRow; onClose(); onOpenConvert(row); }} />
        ) : null}
        <Button variant="quiet" home label={t(lang, 'cancel')} onPress={onClose} />
      </View>
    </Sheet>
  );
}

export function CallbackSheet({
  callbackRow,
  lang,
  cbDay,
  cbHour,
  cbNotes,
  loading,
  onClose,
  onChangeDay,
  onChangeHour,
  onChangeNotes,
  onSave,
}: {
  callbackRow: ColdCallRow | null;
  lang: Lang;
  cbDay: number;
  cbHour: number;
  cbNotes: string;
  loading: boolean;
  onClose: () => void;
  onChangeDay: (d: number) => void;
  onChangeHour: (h: number) => void;
  onChangeNotes: (v: string) => void;
  onSave: (row: ColdCallRow, atIso: string, notes?: string) => void;
}) {
  return (
    <Sheet visible={Boolean(callbackRow)} onClose={onClose} title={t(lang, 'cc_callbackWhen')} testID="cc-callback-modal">
      <View style={styles.modalBody}>
        <DayPicker testID="cc-cb-day" today={cairoToday()} value={cbDay} onChange={onChangeDay} lang={lang} />
        <Chips testID="cc-cb-hour" options={CB_HOURS.map((h) => ({ value: String(h), label: lang === 'ar' ? (h < 12 ? `${h} ص` : h === 12 ? '12 م' : `${h - 12} م`) : (h < 12 ? `${h} AM` : h === 12 ? '12 PM' : `${h - 12} PM`) }))} value={String(cbHour)} onChange={(v) => onChangeHour(Number(v))} />
        <Field label={t(lang, 'cc_notesPh')} value={cbNotes} onChangeText={onChangeNotes} multiline />
        <Button
          testID="cc-cb-save"
          label={t(lang, 'save')}
          loading={loading}
          onPress={() => {
            if (!callbackRow) return;
            const at = new Date(viewingInstant(cbDay, cbHour)).toISOString();
            onSave(callbackRow, at, cbNotes.trim() || undefined);
          }}
        />
        <Button variant="secondary" label={t(lang, 'cancel')} onPress={onClose} />
      </View>
    </Sheet>
  );
}

export function AssignSheet({
  assignTarget,
  sheetRowCount,
  lang,
  brokers,
  assignPending,
  activeAssignee,
  onClose,
  onAssign,
}: {
  assignTarget: AssignTarget;
  sheetRowCount?: number;
  lang: Lang;
  brokers: { id: string; name: string }[];
  assignPending: boolean;
  activeAssignee: string | null;
  onClose: () => void;
  onAssign: (target: NonNullable<AssignTarget>, assigneeId: string | null) => void;
}) {
  const { colors } = useTheme();
  const isSheet = assignTarget?.kind === 'sheet';
  const title = isSheet ? (lang === 'ar' ? 'توزيع الشيت بالكامل' : 'Assign entire sheet') : t(lang, 'assignTo');
  return (
    <Sheet visible={Boolean(assignTarget)} onClose={onClose} title={title} testID="cc-assign-modal">
      <ScrollView style={styles.pickerScroll} contentContainerStyle={styles.modalBody}>
        {isSheet ? (
          <Text variant="caption" weight="bold" style={{ color: colors.danger }}>
            {lang === 'ar'
              ? `هيتم توزيع كل الأرقام (${sheetRowCount ?? 0}) في الشيت على البروكر اللي هتختاره واستبدال أي توزيع حالي.`
              : `This will assign all ${sheetRowCount ?? 0} rows in this sheet to the chosen broker and replace existing assignments.`}
          </Text>
        ) : null}
        <Button
          variant="secondary"
          label={t(lang, 'unassigned')}
          loading={activeAssignee === '__none__'}
          disabled={assignPending}
          onPress={() => { if (assignTarget) onAssign(assignTarget, null); }}
        />
        {brokers.map((b) => (
          <Button
            key={b.id}
            testID={`cc-pick-broker-${b.id}`}
            variant="secondary"
            label={b.name}
            loading={activeAssignee === b.id}
            disabled={assignPending}
            onPress={() => { if (assignTarget) onAssign(assignTarget, b.id); }}
          />
        ))}
      </ScrollView>
    </Sheet>
  );
}

export function ConvertLeadSheet({
  convertRow,
  lang,
  convName,
  convKind,
  convRequest,
  convNotes,
  convRoute,
  isDataEntry,
  canRoundRobin,
  solo,
  calling,
  loading,
  onClose,
  onChangeName,
  onChangeKind,
  onChangeRequest,
  onChangeNotes,
  onChangeRoute,
  onSubmit,
}: {
  convertRow: ColdCallRow | null;
  lang: Lang;
  convName: string;
  convKind: 'buyer' | 'tenant';
  convRequest: LeadRequestCriteria;
  convNotes: string;
  convRoute: 'self' | 'round_robin';
  isDataEntry: boolean;
  canRoundRobin: boolean;
  solo?: boolean;
  calling: boolean;
  loading: boolean;
  onClose: () => void;
  onChangeName: (v: string) => void;
  onChangeKind: (v: 'buyer' | 'tenant') => void;
  onChangeRequest: (v: LeadRequestCriteria) => void;
  onChangeNotes: (v: string) => void;
  onChangeRoute: (v: 'self' | 'round_robin') => void;
  onSubmit: (row: ColdCallRow, stay?: boolean) => void;
}) {
  const { colors } = useTheme();
  return (
    <Sheet visible={Boolean(convertRow)} onClose={onClose} title={t(lang, 'cc_addAsLead')} testID="cc-convert-modal">
      <ScrollView style={styles.pickerScroll} contentContainerStyle={styles.modalBody} keyboardShouldPersistTaps="handled">
        <Field testID="cc-conv-name" label={t(lang, 'leadName')} value={convName} onChangeText={onChangeName} />
        <Chips value={convKind} onChange={onChangeKind} options={[
          { value: 'buyer', label: t(lang, 'requestBuyer') },
          { value: 'tenant', label: t(lang, 'requestTenant') },
        ]} />
        <LeadRequestFields key={convertRow?.id} lang={lang} tenant={convKind === 'tenant'} value={convRequest} onChange={onChangeRequest} />
        <Field testID="cc-conv-notes" label={t(lang, 'leadNotes')} value={convNotes} onChangeText={onChangeNotes} multiline />
        {isDataEntry ? (
          <Text variant="caption" style={{ color: colors.muted }}>{t(lang, 'cc_rrHint')}</Text>
        ) : solo ? null : (
          <View style={styles.routeRow}>
            <PressableScale soft
              testID="cc-route-keep"
              accessibilityRole="button"
              accessibilityState={{ selected: convRoute === 'self' }}
              onPress={() => onChangeRoute('self')}
              style={[styles.routeBtn, { borderColor: convRoute === 'self' ? colors.primaryText : colors.muted, backgroundColor: convRoute === 'self' ? colors.primarySoft : colors.card }]}
            >
              <Text variant="caption" weight="bold" style={{ color: convRoute === 'self' ? colors.primaryInk : colors.text }}>{t(lang, 'cc_keepForMe')}</Text>
            </PressableScale>
            {canRoundRobin ? (
              <PressableScale soft
                testID="cc-route-rr"
                accessibilityRole="button"
                accessibilityState={{ selected: convRoute === 'round_robin' }}
                onPress={() => onChangeRoute('round_robin')}
                style={[styles.routeBtn, { borderColor: convRoute === 'round_robin' ? colors.primaryText : colors.muted, backgroundColor: convRoute === 'round_robin' ? colors.primarySoft : colors.card }]}
              >
                <Text variant="caption" weight="bold" style={{ color: convRoute === 'round_robin' ? colors.primaryInk : colors.text }}>{t(lang, 'cc_roundRobin')}</Text>
              </PressableScale>
            ) : null}
          </View>
        )}
        <Button
          testID="cc-convert-confirm"
          label={calling ? t(lang, 'cc_saveNext') : t(lang, 'cc_addAsLead')}
          loading={loading}
          onPress={() => { if (convertRow) onSubmit(convertRow); }}
        />
        {calling ? (
          <Button
            testID="cc-convert-stay"
            variant="secondary"
            label={t(lang, 'cc_saveStay')}
            disabled={loading}
            onPress={() => { if (convertRow) onSubmit(convertRow, true); }}
          />
        ) : null}
        <Button variant="secondary" label={t(lang, 'cancel')} onPress={onClose} />
      </ScrollView>
    </Sheet>
  );
}

export function QuickNoteSheet({
  noteRow,
  lang,
  inlineNote,
  loading,
  onClose,
  onChangeNote,
  onSave,
}: {
  noteRow: ColdCallRow | null;
  lang: Lang;
  inlineNote: string;
  loading: boolean;
  onClose: () => void;
  onChangeNote: (v: string) => void;
  onSave: (row: ColdCallRow, notes: string) => void;
}) {
  return (
    <Sheet visible={Boolean(noteRow)} onClose={onClose} title={t(lang, 'cc_quickNote')}>
      <View style={styles.modalBody}>
        <Field label={t(lang, 'cc_notesPh')} value={inlineNote} onChangeText={onChangeNote} multiline />
        <Button
          testID="cc-save-note"
          label={t(lang, 'cc_saveNote')}
          loading={loading}
          onPress={() => { if (noteRow) onSave(noteRow, inlineNote); }}
        />
        <Button variant="secondary" label={t(lang, 'cancel')} onPress={onClose} />
      </View>
    </Sheet>
  );
}
