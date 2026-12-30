import React from 'react';
import { PressableScale } from './PressableScale';
import { Linking, Pressable, Share, StyleSheet, View } from 'react-native';
import { AppText as Text } from './AppText';
import { formatEgp } from '@wehdathub/shared';
import type { AskOffer, Lang, ProjectCard } from '@wehdathub/shared';
import { deliveryOf, developerOf, factPills, pageWindow, placeOf, projectName, STATUS_TEXT } from '../projectRules';
import { t } from '../i18n';
import { fill, pt } from '../projectText';
import { radius, spacing, useTheme } from '../theme';
import { Icon } from './Icon';
import { Pill } from './Pill';
import { usePhotoGlide } from './SharedPhoto';
import { SmartImage } from './SmartImage';

// One list of project cards for the catalogue and for Ask's results (the website's catalogueList.js projectCard): cover, name, developer,
// place and governorate, fact pills, delivery, status, counts; and when the card comes from Ask, its offers or the notes that fit.

/** Opens WhatsApp with the text; the share sheet when WhatsApp cannot be opened. */
export async function sendOnWhatsApp(message: string): Promise<void> {
  try {
    await Linking.openURL(`https://wa.me/?text=${encodeURIComponent(message)}`);
  } catch {
    await Share.share({ message }).catch(() => undefined);
  }
}

export const offerLine = (o: AskOffer, lang: Lang): string => [
  o.type || null,
  o.area ? `${o.area} m²` : null,
  o.floor !== null && o.floor !== undefined && o.floor !== '' ? String(o.floor) : null,
  o.bedrooms ? `${o.bedrooms} ${t(lang, 'iA_plBed')}` : null,
  o.price ? `${formatEgp(o.price)} ${t(lang, 'iA_plEgp')}` : null,
  o.down ? `↓ ${formatEgp(o.down)}` : null,
  o.monthly ? `${formatEgp(o.monthly)}/${t(lang, 'iA_plMo')}` : null,
  o.years ? `${o.years} ${t(lang, 'iA_plYrs')}` : null,
  o.discount_pct ? `-${o.discount_pct}%` : null,
].filter(Boolean).join(' · ');

export function ProjectCardView({ p, lang, onOpen, onSend }: { p: ProjectCard; lang: Lang; onOpen?: () => void; onSend?: () => void }) {
  const sending = React.useRef(false);
  const { colors, elev } = useTheme();
  const glide = usePhotoGlide(`project:${p.id}`, p.cover_url);
  const T = pt(lang);
  const pills = factPills(p, lang);
  const dev = developerOf(p, lang);
  const place = placeOf(p);
  const delivery = deliveryOf(p);
  const status = p.status ? STATUS_TEXT[p.status]?.[lang] ?? p.status : null;
  const offers = p.offers ?? [];
  const more = (p.offers_total ?? offers.length) - offers.length;
  return (
    <View testID="project-card" style={[styles.card, elev('md'), { backgroundColor: colors.card, borderColor: colors.border }]}>
      <PressableScale soft accessibilityRole="button" accessibilityLabel={projectName(p, lang)} onPress={onOpen ? () => { glide.remember(); onOpen(); } : undefined} disabled={!onOpen} style={styles.top} testID={p.id ? `project-${p.id}` : undefined}>
        <View style={[styles.cover, { backgroundColor: p.cover_url ? colors.border : colors.primarySoft }]}>
          {p.cover_url ? (
            <SmartImage uri={p.cover_url} style={styles.coverImg} sharedTag={glide.tag} />
          ) : (
            <View style={styles.coverPlaceholder}>
              <Icon name="building" color={colors.primaryInk} size={36} />
            </View>
          )}
          {status ? <View style={styles.badge}><Pill solid tone="primary" label={status} /></View> : null}
        </View>
        <View style={styles.body}>
          <Text variant="heading" style={{ color: colors.text }}>{projectName(p, lang)}</Text>
          <Text style={{ color: colors.muted }}>{[dev, place].filter(Boolean).join(' · ') || '—'}</Text>
          {pills.length ? (
            <View style={styles.pills}>{pills.map((f) => <Pill key={f} label={f} />)}</View>
          ) : null}
          {p.matched?.length ? <Text testID="project-matched" variant="bodySm" style={{ color: colors.primaryInk }}>{T.matches}: {p.matched.map((k) => (T as Record<string, string>)[`m_${k}`] ?? k).join(t(lang, 'iA_plSep'))}</Text> : null}
          {delivery ? <Text variant="bodySm" style={{ color: colors.muted }}>{T.delivery}: {delivery}</Text> : null}
          {p.units !== undefined || p.plans !== undefined || p.offers_count !== undefined ? (
            <Text variant="bodySm" style={{ color: colors.muted }}>
              {[
                p.offers_count !== undefined ? (p.offers_count > 0 ? `${p.offers_count} ${T.offersCount}` : T.noOffers) : null,
                p.units !== undefined ? `${p.units} ${T.units}` : null,
                p.plans !== undefined ? `${p.plans} ${T.plans}` : null,
              ].filter(Boolean).join(' · ')}
            </Text>
          ) : null}
        </View>
      </PressableScale>
      {offers.length ? (
        <View style={styles.offers} testID="project-offers">
          {offers.map((o, i) => <Text key={i} style={{ color: colors.text }}>{offerLine(o, lang)}</Text>)}
          {more > 0 ? <Text style={{ color: colors.muted }}>{fill(T.moreOffers, { n: String(more) })}</Text> : null}
        </View>
      ) : p.free_text ? (
        <View style={styles.offers} testID="project-free-text">
          <Text variant="caption" weight="bold" style={{ color: colors.muted }}>{T.freeText}</Text>
          <Text style={{ color: colors.text }}>{p.free_text}</Text>
        </View>
      ) : null}
      {p.client_text ? (
        <Pressable testID="project-whatsapp" accessibilityRole="button" onPress={() => { if (sending.current) return; sending.current = true; onSend?.(); sendOnWhatsApp(p.client_text as string).finally(() => { sending.current = false; }); }} style={({ pressed }) => [styles.send, { borderColor: pressed ? colors.whatsappPressed : colors.whatsapp, backgroundColor: pressed ? colors.whatsappPressed : colors.whatsapp }]}>
          <Text weight="bold" style={{ color: colors.onWhatsapp }}>{T.whatsapp}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** "N projects · M options" (options only when there are any). */
export function Count({ projects, options, lang }: { projects: number; options?: number; lang: Lang }) {
  const { colors } = useTheme();
  const T = pt(lang);
  return <Text testID="project-count" variant="body" weight="bold" style={{ color: colors.text }}>{projects} {T.projectsCount}{options ? ` · ${options} ${T.optionsCount}` : ''}</Text>;
}

/** Previous, the first, the last and the current page ±2, next. */
export function Pager({ page, pages, onPage, lang }: { page: number; pages: number; onPage: (n: number) => void; lang: Lang }) {
  const { colors } = useTheme();
  const T = pt(lang);
  if (pages <= 1) return null;
  const btn = (key: string, label: string, to: number, on = false, disabled = false) => (
    <PressableScale soft key={key} testID={`page-${key}`} accessibilityRole="button" accessibilityState={{ selected: on, disabled }} disabled={disabled || on} onPress={() => onPage(to)} style={[styles.pageBtn, { borderColor: on ? colors.primary : colors.border, backgroundColor: on ? colors.primary : colors.card, opacity: disabled ? 0.4 : 1 }]}>
      <Text style={{ color: on ? colors.onPrimary : colors.text, fontWeight: '700' }}>{label}</Text>
    </PressableScale>
  );
  return (
    <View testID="pager" style={styles.pager}>
      {btn('prev', T.prev, page - 1, false, page <= 1)}
      {pageWindow(page, pages).map((n, i) => (n === null ? <Text key={`gap${i}`} style={{ color: colors.muted }}>…</Text> : btn(String(n), String(n), n, n === page)))}
      {btn('next', T.next, page + 1, false, page >= pages)}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.card, overflow: 'hidden' },
  top: { gap: 0 },
  cover: { height: 150, justifyContent: 'flex-start', alignItems: 'flex-start' },
  coverImg: { ...StyleSheet.absoluteFill },
  coverPlaceholder: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  badge: { margin: spacing.sm },
  body: { padding: spacing.md, gap: spacing.xs },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  offers: { paddingHorizontal: spacing.md, paddingBottom: spacing.md, gap: spacing.xs },
  send: { margin: spacing.md, marginTop: 0, minHeight: 44, borderWidth: 1, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  pager: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, alignItems: 'center', justifyContent: 'center' },
  pageBtn: { minHeight: 44, minWidth: 44, paddingHorizontal: spacing.md, borderWidth: 1, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
});
