// Split out of ColdCallSheetScreen: individual row card.
import React from 'react';
import { Linking, View } from 'react-native';
import { AR_LOCALE } from '@wehdathub/shared';
import type { ColdCallRow, ColdCallStatus, Lang } from '@wehdathub/shared';
import { AppText as Text } from '../components/AppText';
import { Avatar } from '../components/Avatar';
import { Button } from '../components/Button';
import { Icon } from '../components/Icon';
import { PhoneText } from '../components/PhoneText';
import { Pill } from '../components/Pill';
import { PressableScale } from '../components/PressableScale';
import { toast } from '../components/Toast';
import { t } from '../i18n';
import { useTheme } from '../theme';
import { QUICK_OUTCOMES, STATUS_KEY, STATUS_TONE, unitSummary } from './ColdCallSheet.parts';
import { styles } from './ColdCallSheet.styles';

export function ColdCallRowCard({
  item,
  lang,
  sheetKindFallback,
  calling,
  isDataEntry,
  isManager,
  solo,
  brokersCount,
  statusPending,
  unblockPending,
  convertOwnerPending,
  convertOwnerStay,
  onLogRow,
  onStatus,
  onOpenCallback,
  onUnblock,
  onOpenConvert,
  onConvertOwner,
  onOpenLead,
  onOpenCreateUnit,
  onMore,
  onAssignRow,
}: {
  item: ColdCallRow;
  lang: Lang;
  sheetKindFallback: string;
  calling: boolean;
  isDataEntry: boolean;
  isManager: boolean;
  solo?: boolean;
  brokersCount: number;
  statusPending: boolean;
  unblockPending: boolean;
  convertOwnerPending: boolean;
  convertOwnerStay: boolean;
  onLogRow: (row: ColdCallRow) => void;
  onStatus: (row: ColdCallRow, next: ColdCallStatus) => void;
  onOpenCallback: (row: ColdCallRow) => void;
  onUnblock: (row: ColdCallRow) => void;
  onOpenConvert: (row: ColdCallRow) => void;
  onConvertOwner: (row: ColdCallRow, stay?: boolean) => void;
  onOpenLead: (ref: string) => void;
  onOpenCreateUnit?: (row: ColdCallRow) => void;
  onMore: (row: ColdCallRow) => void;
  onAssignRow?: (row: ColdCallRow) => void;
}) {
  const { colors, elev } = useTheme();
  const statusLocked = ['converted', 'existing_lead', 'need_unit', 'unit_collected'].includes(item.status);
  const canAct = item.canWork && !statusLocked;
  const blocked = item.status === 'do_not_contact';
  const canConvertLead = item.canWork && !blocked && !item.converted_lead_id && item.status !== 'existing_lead';
  const canConvertOwner = item.canWork && !blocked && !item.converted_owner_id;
  const showLeadLink = Boolean(item.converted_lead_id) && !isDataEntry && Boolean(item.converted_lead_ref);
  const sheetKind = item.sheet_kind ?? sheetKindFallback;
  // Older servers omit call_phone; null means no number on this row is callable any more.
  const dialPhone = item.call_phone === undefined ? item.phone_e164 : item.call_phone;

  return (
    <View
      testID={`cc-row-${item.id}`}
      style={[styles.card, elev('sm'), { backgroundColor: colors.card, borderColor: colors.border }]}
    >
      <View style={styles.rowHeader}>
        <View style={styles.flex}>
          <Text variant="body" weight="bold" style={{ color: colors.text }} numberOfLines={2}>
            {item.name || dialPhone}
          </Text>
          {dialPhone ? <PhoneText value={dialPhone} style={{ color: colors.muted }} /> : null}
          {item.area_or_compound ? (
            <Text variant="caption" style={{ color: colors.muted }} numberOfLines={1}>
              {item.area_or_compound}
            </Text>
          ) : null}
        </View>
      </View>
      <View style={styles.badges}>
        <View testID={`cc-status-badge-${item.id}`}>
          <Pill label={t(lang, STATUS_KEY[item.status])} tone={STATUS_TONE[item.status]} />
        </View>
        {!solo ? (
          item.canAssign && !statusLocked && brokersCount > 0 && onAssignRow ? (
            <PressableScale
              soft
              testID={`cc-assignee-tap-${item.id}`}
              accessibilityRole="button"
              accessibilityLabel={`${t(lang, 'assignTo')} ${item.assignee_name ?? t(lang, 'unassigned')}`}
              onPress={() => onAssignRow(item)}
              style={styles.person}
            >
              {item.assignee_name ? <Avatar name={item.assignee_name} uri={item.assignee_avatar_url} hidden={item.assignee_avatar_hidden} size={28} /> : null}
              <Text variant="caption" weight="bold" style={{ color: item.assignee_name ? colors.text : colors.primaryInk }}>{item.assignee_name ?? t(lang, 'unassigned')}</Text>
            </PressableScale>
          ) : (
            <View style={styles.person}>
              {item.assignee_name ? <Avatar name={item.assignee_name} uri={item.assignee_avatar_url} hidden={item.assignee_avatar_hidden} size={28} /> : null}
              <Text variant="caption" style={{ color: colors.muted }}>{item.assignee_name ?? t(lang, 'unassigned')}</Text>
            </View>
          )
        ) : null}
        {item.status === 'call_back' && item.callback_at ? (
          <Pill label={`${t(lang, 'cc_call_back')}: ${new Intl.DateTimeFormat(lang === 'ar' ? AR_LOCALE : 'en-GB', { dateStyle: 'medium', timeStyle: 'short', hour12: true, timeZone: 'Africa/Cairo' }).format(new Date(item.callback_at))}`} tone="warn" />
        ) : null}
      </View>
      {item.unit_fields ? (
        <Text testID={`cc-unit-${item.id}`} variant="caption" style={{ color: colors.muted }}>
          {t(lang, 'cc_fromSheet')}: {unitSummary(item.unit_fields, lang)}
        </Text>
      ) : null}

      {item.ownerMatch?.exists ? (
        <View testID={`cc-owner-match-${item.id}`} style={[styles.crossBox, { backgroundColor: colors.cardSubtle, borderColor: colors.border }]}>
          <Text variant="caption" weight="bold" style={{ color: colors.text }}>
            {item.ownerMatch.isVip
              ? `⭐ ${t(lang, 'cc_vipOwner')}`
              : `🏠 ${t(lang, 'cc_alreadyOwner')}${item.ownerMatch.name ? `: ${item.ownerMatch.name}` : item.ownerMatch.code ? ` (${item.ownerMatch.code})` : ''}`}
          </Text>
        </View>
      ) : null}

      {item.crossSheet ? (
        <View testID={`cc-cross-${item.id}`} style={[styles.crossBox, { backgroundColor: colors.primarySoft, borderColor: colors.primaryLine }]}>
          <Text variant="caption" weight="bold" style={{ color: colors.primaryInk }}>
            {t(lang, 'cc_inSheetsN').replace('{n}', String(item.crossSheet.count))}
            {item.crossSheet.lastStatus ? ` · ${t(lang, 'cc_lastStatus')}: ${t(lang, STATUS_KEY[item.crossSheet.lastStatus])}` : ''}
            {item.crossSheet.sheets?.length ? ` (${item.crossSheet.sheets.join(', ')})` : ''}
          </Text>
        </View>
      ) : null}

      {item.notes ? (
        <View style={[styles.noteBox, { backgroundColor: colors.cardSubtle }]}>
          <Text variant="caption" style={{ color: colors.muted }}>{item.notes}</Text>
        </View>
      ) : null}

      <View style={styles.topRow}>
        <View style={styles.flex}><Button home
          testID={`cc-call-${item.id}`}
          size="sm"
          variant="primary"
          icon="phone"
          label={t(lang, 'call')}
          disabled={!dialPhone || blocked}
          onPress={() => {
            Linking.openURL(`tel:${dialPhone}`).catch(() => toast(t(lang, 'dialerFailed'), true));
            // Back from the dialer (or cancelled), the caller logs what happened.
            if (calling && canAct) onLogRow(item);
          }}
        /></View>
        {canAct && !blocked && dialPhone && !/^\+?20(?!1)/.test(dialPhone) ? (
          <View style={styles.flex}><Button home testID={`cc-whatsapp-${item.id}`} size="sm" variant="secondary" icon="chat" label={t(lang, 'ag_whatsapp')}
            onPress={() => { Linking.openURL(`https://wa.me/${dialPhone.replace(/\D/g, '')}`).catch(() => undefined); }} /></View>
        ) : null}
      </View>
      {canAct && !blocked ? (
        <View style={[styles.sectionDivider, { borderTopColor: colors.border }]}>
          <View style={styles.actionsWrap}>
            {QUICK_OUTCOMES.filter(({ status: st }) => st === 'no_answer' || st === 'not_interested').map(({ status: st, icon }) => (
              <Button home key={st} testID={`cc-status-${st}-${item.id}`} size="sm" variant="secondary" icon={icon}
                label={t(lang, STATUS_KEY[st])} disabled={statusPending || !dialPhone}
                onPress={() => onStatus(item, st)} />
            ))}
            <PressableScale soft
              testID={`cc-status-call_back-${item.id}`}
              accessibilityRole="button"
              disabled={statusPending}
              onPress={() => onOpenCallback(item)}
              style={[styles.outcomeBtn, styles.outcomeInner, { borderColor: colors.primaryText, backgroundColor: colors.primarySoft }]}
            >
              <Icon name="calendar" color={colors.primaryInk} size={14} />
              <Text variant="caption" weight="bold" style={{ color: colors.primaryInk }}>{t(lang, 'cc_call_back')}</Text>
            </PressableScale>
          </View>
        </View>
      ) : null}

      <View style={[styles.sectionDivider, { borderTopColor: colors.border }]}>
        <View style={styles.footerBtns}>
          {blocked && isManager ? (
            <Button
              testID={`cc-unblock-${item.id}`}
              size="sm"
              variant="warn"
              icon="check"
              label={t(lang, 'cc_unblock')}
              loading={unblockPending}
              onPress={() => onUnblock(item)}
            />
          ) : null}
          {item.status === 'need_unit' && item.canWork && onOpenCreateUnit ? (
            <Button
              testID={`cc-create-unit-primary-${item.id}`}
              size="sm"
              variant="tonal"
              icon="units"
              label={t(lang, 'cc_createUnit')}
              onPress={() => onOpenCreateUnit(item)}
            />
          ) : canConvertLead && (sheetKind !== 'owners' || !canConvertOwner) ? (
            <Button
              testID={`cc-convert-btn-${item.id}`}
              size="sm"
              variant={sheetKind === 'owners' ? 'secondary' : 'tonal'}
              icon="user-plus"
              label={t(lang, 'cc_addAsLead')}
              onPress={() => onOpenConvert(item)}
            />
          ) : null}
          {canConvertOwner && (sheetKind === 'owners' || !canConvertLead) ? (
            <Button
              testID={`cc-convert-owner-${item.id}`}
              size="sm"
              variant={sheetKind === 'owners' ? 'tonal' : 'secondary'}
              icon="owners"
              label={calling ? t(lang, 'cc_ownerNext') : t(lang, 'cc_addOwner')}
              loading={convertOwnerPending && !convertOwnerStay}
              disabled={convertOwnerPending}
              onPress={() => onConvertOwner(item)}
            />
          ) : null}
          {canConvertOwner && calling && sheetKind === 'owners' ? (
            <Button
              testID={`cc-convert-owner-stay-${item.id}`}
              size="sm"
              variant="secondary"
              label={t(lang, 'cc_ownerStay')}
              loading={convertOwnerPending && convertOwnerStay}
              disabled={convertOwnerPending}
              onPress={() => onConvertOwner(item, true)}
            />
          ) : null}
          {showLeadLink ? (
            <Button
              testID={`cc-lead-link-${item.id}`}
              size="sm"
              variant="tonal"
              icon="leads"
              label={`${t(lang, 'cc_openLead')} (${item.converted_lead_ref})`}
              onPress={() => onOpenLead(item.converted_lead_ref!)}
            />
          ) : null}
          {item.canWork || (item.canAssign && !statusLocked && brokersCount > 0) ? <Button testID={`cc-more-${item.id}`} size="sm" variant="quiet" home label={t(lang, 'moreOptions')} onPress={() => onMore(item)} /> : null}
        </View>
      </View>
    </View>
  );
}
