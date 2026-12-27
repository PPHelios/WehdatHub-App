// Split out of WhatsAppImportScreen: same code, smaller files.
import React, { memo } from 'react';
import { PressableScale } from '../components/PressableScale';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { AppText as Text } from '../components/AppText';
import { pick } from '@react-native-documents/picker';
import { displayPhone, looksLikePhone, ltr } from '@wehdathub/shared';
import type { ChatPlanChange } from '@wehdathub/shared';
import { currentLang } from '../auth';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { Icon } from '../components/Icon';
import type { IconName } from '../components/Icon';
import { SmartImage } from '../components/SmartImage';
import { placeLabel } from '../unitBoxRules';
import { ALL_TYPES, FINISHING, FURNISHING, labelOf } from '../unitOptions';
import { useTheme } from '../theme';
import { changesOf, keptOf, kindOf, missingFor } from '../whatsappImport';
import type { CodeBadge, ImportPost } from '../whatsappImport';
import { fill, wi } from '../whatsappImportText';
import { styles } from './WhatsAppImport.styles';

/** Photos drawn per card before the "+N" chip (the rest load when it is tapped). */
const THUMB_CAP = 4;

type SummaryColors = { text: string; muted: string; border: string; danger: string; card: string; badSoft: string; badInk: string; primary: string; primarySoft: string; primaryInk: string };

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '');

/** The unit read from the post as an organised summary (type, place, price, rooms, finishing...), the mandatory things it lacks in red. */
function SummaryGrid({ W, lang, J, post, colors, changed }: { W: ReturnType<typeof wi>; lang: string; J: string; post: ImportPost; colors: SummaryColors; changed: Set<string> }) {
  const f = post.fields;
  if (!f) return null;
  const L2 = lang === 'en' ? 'en' : 'ar';
  const miss = new Set(missingFor(post));
  const lt = str(f.listing_type);
  const price = str(f.price_value);
  const cells: { k: string; label: string; value: string }[] = [
    { k: 'listing_type', label: W.f_listing_type, value: lt === 'sale' ? W.sale : lt === 'rent' ? W.rent : '' },
    { k: 'property_type', label: W.f_property_type, value: labelOf(ALL_TYPES, str(f.property_type), L2) ?? '' },
    { k: 'compound', label: W.f_compound, value: placeLabel(f) },
    { k: 'price_value', label: W.f_price_value, value: price ? `${Number(price).toLocaleString('en')}${str(f.currency) === 'USD' ? ` ${W.usd}` : ''}` : '' },
    { k: 'area_value', label: W.f_area_value, value: str(f.area_value) ? `${str(f.area_value)} ${W.sqm}` : '' },
    { k: 'land_area', label: W.fLand, value: str(f.land_area) ? `${str(f.land_area)} ${W.sqm}` : '' },
    { k: 'garden_area', label: W.fGarden, value: str(f.garden_area) ? `${str(f.garden_area)} ${W.sqm}` : '' },
    { k: 'floor_level', label: W.fFloor, value: str(f.floor_level) },
    { k: 'rent_period', label: W.fRent, value: f.rent_period === 'monthly' ? W.monthly : f.rent_period === 'yearly' ? W.yearly : '' },
    { k: 'bedrooms', label: W.f_bedrooms, value: str(f.bedrooms) },
    { k: 'bathrooms', label: W.baths, value: str(f.bathrooms) },
    { k: 'finishing', label: W.fFinishing, value: labelOf(FINISHING, str(f.finishing), L2) ?? '' },
    { k: 'furnishing', label: W.fFurnishing, value: labelOf(FURNISHING, str(f.furnishing), L2) ?? '' },
    { k: 'owner_phone', label: W.f_owner_phone, value: f.owner_phone ? ltr(displayPhone(str(f.owner_phone))) : '' },
  ];
  const alwaysShown = ['listing_type', 'property_type', 'compound', 'price_value', 'area_value', 'owner_phone'];
  const shown = cells.filter((c) => c.value || miss.has(c.k) || alwaysShown.includes(c.k));
  const missingNames = [...miss].map((k) => (W as unknown as Record<string, string>)[`f_${k}`] ?? k);
  return (
    <View testID={`wa-summary-${post.id}`} style={styles.summary}>
      <View style={styles.grid}>
        {shown.map((c) => {
          const bad = miss.has(c.k);
          const diff = !bad && changed.has(c.k);
          return (
            <View key={c.k} testID={bad ? `wa-missing-${post.id}-${c.k}` : undefined} style={[styles.cell, { backgroundColor: bad ? colors.badSoft : diff ? colors.primarySoft : colors.card, borderColor: bad ? colors.danger : diff ? colors.primary : colors.border }]}>
              <View style={styles.iconRow}>
                {diff ? <Icon name="edit" size={12} color={colors.text} /> : null}
                <Text variant="bodySm" style={{ color: bad ? colors.badInk : diff ? colors.text : colors.muted }}>{c.label}</Text>
              </View>
              {bad && !c.value
                ? <Marked icon="alert" color={colors.badInk}><Text weight="bold" style={[styles.shrink, { color: colors.badInk }]}>{W.missingCell}</Text></Marked>
                : <Text weight="bold" style={{ color: bad ? colors.badInk : colors.text }}>{c.value}</Text>}
            </View>
          );
        })}
      </View>
      {missingNames.length ? <Marked icon="alert" color={colors.badInk}><Text testID={`wa-missing-note-${post.id}`} weight="bold" style={[styles.shrink, { color: colors.badInk }]}>{fill(W.missingNote, { list: missingNames.join(J) })}</Text></Marked> : null}
    </View>
  );
}

type Handler = (id: string) => void;

type PostCardProps = {
  p: ImportPost; badge: CodeBadge; open: boolean; moreOpen: boolean; locked: boolean;
  onPick: Handler; onToggleText: Handler; onTogglePhoto: (id: string, uri: string) => void; onMore: Handler; onEdit: Handler; onDiscard: Handler;
};

/** One post to decide on. Memoized: it redraws only when its own post, badge or flags change (the badge object is rebuilt on every list change, so it is compared by value). */
export const PostCard = memo(function PostCardView({ p, badge, open, moreOpen, locked, onPick, onToggleText, onTogglePhoto, onMore, onEdit, onDiscard }: PostCardProps) {
  const { colors } = useTheme();
  const lang = currentLang();
  const W = wi(lang);
  const J = lang === 'en' ? ', ' : '، ';
  const changeName = (g: string) => (g === 'finishing' ? W.finishingName : (W as unknown as Record<string, string>)[`fc_${g}`] ?? g);
  const changeLine = (c: ChatPlanChange) => `${changeName(c.field)}: ${lang === 'en' ? c.from_en : c.from_ar} → ${lang === 'en' ? c.to_en : c.to_ar}`;
  const kept = keptOf(p).length;
  const kind = kindOf(p, badge);
  const changes = changesOf(p, badge);
  const label = p.post.code ?? p.id;
  const blockNote = p.blocker === 'other_unit' ? W.noteOtherUnit : p.blocker === 'older' ? W.noteOlder : p.blocker === 'invalid' ? W.noteInvalid : p.blocker === 'forbidden' ? W.noteForbidden : p.blocker === 'compare_failed' || (badge.kind === 'update' && !p.plan) ? W.noteCompare : null;
  return (
    <Card testID={`wa-post-${p.id}`} variant="accent" accentColor={missingFor(p).length ? colors.danger : colors.border} style={styles.card}>
      <View style={styles.row}>
        <PressableScale soft testID={`wa-pick-${p.id}`} accessibilityRole="checkbox" accessibilityLabel={fill(W.selectPost, { c: label })} accessibilityState={{ checked: p.picked, disabled: kind === 'error' || locked }} disabled={kind === 'error' || locked} onPress={() => onPick(p.id)} style={styles.hit}>
          <View style={[styles.box, { borderColor: colors.primaryText }, p.picked && { backgroundColor: colors.primary }]}>
            {p.picked ? <Icon name="check" size={16} color={colors.onPrimary} /> : null}
          </View>
        </PressableScale>
        <View style={styles.flex}>
          <BadgeLine W={W} badge={badge} colors={colors} willChange={p.plan?.kind === 'update'} />
          {kind === 'unchanged' ? <Text testID={`wa-unchanged-${p.id}`} weight="bold" style={{ color: colors.muted }}>{W.unchangedBadge}</Text> : null}
          {kind === 'updated' && changes?.length ? <Text testID={`wa-changes-${p.id}`} weight="bold" style={{ color: colors.accentText }}>{fill(W.changesLine, { list: changes.map((c) => changeLine(c)).join(J) })}</Text> : null}
          {blockNote ? <Text testID={`wa-blocker-${p.id}`} weight="bold" style={{ color: colors.danger }}>{blockNote}</Text> : null}
          {p.blocker === 'other_unit' && changes?.length ? <Text testID={`wa-diff-${p.id}`} weight="bold" style={{ color: colors.primaryInk }}>{fill(W.otherDiff, { list: changes.map((c) => changeLine(c)).join(J) })}</Text> : null}
          <Text variant="caption" style={{ color: colors.muted }} numberOfLines={1}>{[p.post.sender && looksLikePhone(p.post.sender) ? ltr(displayPhone(p.post.sender)) : p.post.sender, p.post.at].filter(Boolean).join('  ·  ')}</Text>
        </View>
        {p.state === 'working' ? <ActivityIndicator color={colors.spinner} /> : null}
      </View>
      <SummaryGrid W={W} lang={lang} J={J} post={p} colors={colors} changed={new Set((changes ?? []).map((c) => c.field.replace(/^details./, '')))} />
      {missingFor(p).length > 0 && badge.kind !== 'taken' ? (
        <PressableScale soft testID={`wa-fix-${p.id}`} accessibilityRole="button" disabled={locked} accessibilityState={{ disabled: locked }} onPress={() => onEdit(p.id)} style={[styles.hit, styles.selfStart]}>
          <Text weight="bold" style={[styles.underline, { color: colors.primaryInk }]}>{W.fixNow}</Text>
        </PressableScale>
      ) : null}
      <PressableScale soft testID={`wa-desc-${p.id}`} accessibilityRole="button" accessibilityLabel={`${W.originalTitle}: ${open ? W.showLess : W.showMore}`} accessibilityState={{ expanded: open }} onPress={() => onToggleText(p.id)}>
        <View style={styles.iconRow}><Icon name="chat" size={14} color={colors.muted} /><Text variant="caption" weight="bold" style={{ color: colors.muted }}>{W.originalTitle}</Text></View>
        <Text variant="caption" style={{ color: colors.muted }} numberOfLines={open ? undefined : 3}>{p.post.orig || p.post.text}</Text>
        <Text variant="caption" style={{ color: colors.primaryInk }}>{open ? W.showLess : W.showMore}</Text>
      </PressableScale>
      {p.photos.length ? (
        <View style={styles.photos}>
          <Text testID={`wa-count-${p.id}`} style={{ color: colors.muted }}>{fill(W.kept, { k: kept })}{p.post.videos ? `  ·  ${fill(W.videos, { n: p.post.videos })}` : ''}</Text>
          {p.photos.length > 15 ? <Text style={{ color: colors.accentText }}>{W.pickNote}</Text> : null}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
            {(moreOpen ? p.photos : p.photos.slice(0, THUMB_CAP)).map((f, n) => (
              <PressableScale soft key={f.uri} testID={`wa-photo-${p.id}-${n}`} accessibilityRole="checkbox" accessibilityLabel={`${fill(W.photoN, { n: n + 1 })}: ${f.notKept ? W.photoOut : W.photoKept}`} accessibilityState={{ checked: !f.notKept, disabled: locked }} disabled={locked} onPress={() => onTogglePhoto(p.id, f.uri)} style={f.notKept ? styles.dim : undefined}>
                <SmartImage uri={f.uri} style={styles.thumb} />
                {f.notKept ? null : <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={[styles.tick, { backgroundColor: colors.primary }]}><Icon name="check" size={14} color={colors.onPrimary} /></View>}
              </PressableScale>
            ))}
            {!moreOpen && p.photos.length > THUMB_CAP ? (
              <PressableScale soft testID={`wa-more-${p.id}`} accessibilityRole="button" accessibilityLabel={fill(W.morePhotos, { n: p.photos.length - THUMB_CAP })} onPress={() => onMore(p.id)} style={[styles.thumb, styles.moreChip, { borderColor: colors.border, backgroundColor: colors.card }]}>
                <Text weight="bold" style={{ color: colors.text }}>+{p.photos.length - THUMB_CAP}</Text>
              </PressableScale>
            ) : null}
          </ScrollView>
        </View>
      ) : null}
      {p.note ? <Text style={{ color: colors.danger }}>{p.state === 'needs_edit' ? `${W.stateNeedsEdit}: ` : ''}{p.note}</Text> : null}
      {p.state === 'failed' && !p.note ? <Text style={{ color: colors.danger }}>{W.stateFailed}</Text> : null}
      <Button testID={`wa-edit-${p.id}`} label={badge.kind === 'update' ? W.editUpdate : W.edit} disabled={locked || badge.kind === 'taken'} onPress={() => onEdit(p.id)} />
      <PressableScale soft testID={`wa-discard-${p.id}`} accessibilityRole="button" accessibilityLabel={fill(W.discardPost, { c: label })} accessibilityState={{ disabled: locked }} disabled={locked} onPress={() => onDiscard(p.id)} style={[styles.hit, styles.selfCenter]}>
        <Text style={[styles.underline, { color: colors.muted }]}>{W.discard}</Text>
      </PressableScale>
    </Card>
  );
}, (a, b) => {
  if (a.p !== b.p || a.open !== b.open || a.moreOpen !== b.moreOpen || a.locked !== b.locked) return false;
  if (a.onPick !== b.onPick || a.onToggleText !== b.onToggleText || a.onTogglePhoto !== b.onTogglePhoto || a.onMore !== b.onMore || a.onEdit !== b.onEdit || a.onDiscard !== b.onDiscard) return false;
  return a.badge === b.badge || JSON.stringify(a.badge) === JSON.stringify(b.badge);
});

function BadgeLine({ W, badge, colors, willChange }: { W: ReturnType<typeof wi>; badge: CodeBadge; colors: { muted: string; accent: string; danger: string; text: string }; willChange: boolean }) {
  if (badge.kind === 'none') return null;
  // The code check only says the unit exists; the refresh icon shows only when the server's plan says the post really changes it.
  const [text, color, icon]: [string, string, IconName?] =
    badge.kind === 'update' ? [`${fill(W.badgeUpdate, { c: badge.code })}${badge.photos ? ` · ${fill(W.badgeHas, { n: badge.photos })}` : ''}`, willChange ? colors.accent : colors.muted, willChange ? 'refresh' : 'check']
    : badge.kind === 'new' ? [fill(W.badgeNew, { c: badge.code }), colors.text, 'plus']
    : badge.kind === 'taken' ? [W.badgeTaken, colors.danger, 'ban']
    : badge.kind === 'dup' ? [fill(W.badgeDup, { n: badge.of }), colors.danger, 'alert']
    : badge.kind === 'checking' ? [W.badgeChecking, colors.muted]
    : [W.badgeFailed, colors.muted];
  const line = <Text testID={`wa-badge-${badge.kind}`} weight="bold" style={[styles.shrink, { color }]}>{text}</Text>;
  return icon ? <Marked icon={icon} color={color} iconID={`wa-badge-icon-${badge.kind}`}>{line}</Marked> : line;
}

/** An icon before a status line. The icon is decoration: screen readers read only the text. */
function Marked({ icon, color, iconID, children }: { icon: IconName; color: string; iconID?: string; children: React.ReactNode }) {
  return (
    <View style={styles.iconRow}>
      <View testID={iconID} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><Icon name={icon} size={16} color={color} /></View>
      {children}
    </View>
  );
}
