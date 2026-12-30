import React, { useState } from 'react';
import { Linking, Platform, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { launchImageLibrary } from 'react-native-image-picker';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { SUPPORT_CATEGORIES, type Lang, type SupportCategory, type SupportStatus, type SupportTicket } from '@wehdathub/shared';
import { api } from '../api';
import { currentLang } from '../auth';
import { API_BASE_URL, APP_VERSION } from '../config';
import { AppText as Text, AppTextInput as TextInput } from '../components/AppText';
import { Button } from '../components/Button';
import { Chips } from '../components/Chips';
import { PressableScale } from '../components/PressableScale';
import { SectionCard } from '../components/SectionCard';
import { ErrorView, Loading } from '../components/StateViews';
import { Tag } from '../components/Tag';
import { toast } from '../components/Toast';
import { rowDate } from '../dates';
import { errorText } from '../errors';
import { radius, spacing, typeScale, useTheme } from '../theme';
import type { RootStackParams } from '../navigation';

const L = (lang: Lang, ar: string, en: string) => (lang === 'en' ? en : ar);

export const categoryLabel = (lang: Lang, c: SupportCategory): string => {
  switch (c) {
    case 'bug': return L(lang, 'مشكلة تقنية', 'Bug');
    case 'suggestion': return L(lang, 'اقتراح', 'Suggestion');
    case 'billing': return L(lang, 'الحساب والاشتراك', 'Billing');
    case 'login': return L(lang, 'مشكلة دخول', 'Sign-in');
    default: return L(lang, 'أخرى', 'Other');
  }
};

export const brokerStatusMeta = (lang: Lang, s: SupportStatus): { label: string; tone: 'neutral' | 'brand' | 'warn' } => {
  switch (s) {
    case 'open': return { label: L(lang, 'بانتظار الرد', 'Waiting for reply'), tone: 'warn' };
    case 'waiting_user': return { label: L(lang, 'تم الرد', 'Replied'), tone: 'brand' };
    case 'snoozed': return { label: L(lang, 'قيد المتابعة', 'In progress'), tone: 'neutral' };
    case 'resolved': return { label: L(lang, 'محلولة', 'Resolved'), tone: 'brand' };
  }
};

export function SupportScreen() {
  const lang = currentLang();
  const { colors } = useTheme();
  const nav = useNavigation<{ navigate: (name: keyof RootStackParams, params?: unknown) => void }>();
  const qc = useQueryClient();

  const [category, setCategory] = useState<SupportCategory>('bug');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [attachment, setAttachment] = useState<{ base64: string; mime: string; name: string } | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const pickImage = async () => {
    const res = await launchImageLibrary({ mediaType: 'photo', includeBase64: true, maxWidth: 1600, maxHeight: 1600, quality: 0.8 });
    const asset = res.assets?.[0];
    if (asset?.base64) {
      setAttachment({ base64: asset.base64, mime: asset.type || 'image/jpeg', name: asset.fileName || 'screenshot.jpg' });
    }
  };

  const listQ = useQuery({
    queryKey: ['support', 'list'],
    queryFn: ({ signal }) => api.supportList({}, signal),
  });

  const createM = useMutation({
    mutationFn: () => api.supportCreate({
      category,
      subject: subject.trim() || undefined,
      body: body.trim(),
      platform: Platform.OS === 'ios' ? 'ios' : 'android',
      appVersion: APP_VERSION,
      ...(attachment ? { attachmentBase64: attachment.base64, attachmentMime: attachment.mime } : {}),
    }),
    onSuccess: (res) => {
      setSubject('');
      setBody('');
      setAttachment(null);
      qc.invalidateQueries({ queryKey: ['support', 'list'] });
      toast(L(lang, 'طلبك وصلنا وهنرد عليك هنا ويوصلك إشعار.', 'We received your request. We will reply here and notify you.'));
      nav.navigate('SupportTicket', { id: res.ticket.id });
    },
    onError: (e) => {
      toast(errorText(e, lang), true);
    },
  });

  const onRefresh = async () => {
    setRefreshing(true);
    try { await listQ.refetch(); } finally { setRefreshing(false); }
  };

  const bodyRef = React.useRef<React.ComponentRef<typeof TextInput>>(null);
  const canSend = body.trim().length > 0 && !createM.isPending;

  return (
    <ScrollView
      testID="support-screen"
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={styles.page}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      automaticallyAdjustKeyboardInsets
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      <SectionCard
        title={L(lang, 'الدعم والاقتراحات', 'Support & Suggestions')}
      >
        <Text variant="bodySm" style={{ color: colors.muted }}>
          {L(lang, 'بنرد عليك هنا وهيجيلك إشعار أول ما نرد.', 'We reply right here and send you a notification as soon as we answer.')}
        </Text>
        <Button
          testID="support-open-guide"
          variant="secondary"
          size="sm"
          label={L(lang, 'افتح دليل الاستخدام', 'Open User Guide')}
          onPress={() => { Linking.openURL(`${API_BASE_URL}/app/guide?lang=${lang}&app=1`).catch(() => undefined); }}
        />
      </SectionCard>

      <SectionCard testID="support-new-card" title={L(lang, 'طلب جديد', 'New request')}>
        <Text variant="caption" style={{ color: colors.muted }}>{L(lang, 'الموضوع', 'Topic')}</Text>
        <Chips<SupportCategory>
          testID="support-category-chips"
          value={category}
          onChange={setCategory}
          options={SUPPORT_CATEGORIES.map((c) => ({ value: c, label: categoryLabel(lang, c) }))}
        />
        <Text variant="caption" style={{ color: colors.muted }}>{L(lang, 'عنوان مختصر (اختياري)', 'Short subject (optional)')}</Text>
        <TextInput
          testID="support-subject-input"
          value={subject}
          onChangeText={setSubject}
          maxLength={160}
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => bodyRef.current?.focus()}
          placeholder={L(lang, 'مثلاً: مشكلة في إضافة صورة وحدة', 'e.g. Trouble uploading unit photo')}
          placeholderTextColor={colors.muted}
          style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.card }]}
          editable={!createM.isPending}
        />
        <Text variant="caption" style={{ color: colors.muted }}>{L(lang, 'التفاصيل', 'Details')}</Text>
        <TextInput
          ref={bodyRef}
          testID="support-body-input"
          value={body}
          onChangeText={setBody}
          maxLength={4000}
          multiline
          numberOfLines={4}
          textAlignVertical="top"
          placeholder={L(lang, 'احكيلنا إيه اللي حصل أو اقتراحك...', 'Tell us what happened or share your suggestion...')}
          placeholderTextColor={colors.muted}
          style={[styles.textarea, { borderColor: colors.border, color: colors.text, backgroundColor: colors.card }]}
          editable={!createM.isPending}
        />
        <View style={styles.metaRow}>
          <Button
            testID="support-attach-btn"
            variant="secondary"
            size="sm"
            label={attachment ? L(lang, 'تغيير الصورة', 'Change screenshot') : L(lang, 'إرفاق سكرين شوت', 'Attach screenshot')}
            disabled={createM.isPending}
            onPress={pickImage}
          />
          {attachment ? (
            <Button
              testID="support-attach-clear"
              variant="secondary"
              size="sm"
              label={L(lang, 'إزالة', 'Remove')}
              disabled={createM.isPending}
              onPress={() => setAttachment(null)}
            />
          ) : null}
        </View>
        {attachment ? <Text variant="caption" style={{ color: colors.muted }}>{attachment.name}</Text> : null}
        <Button
          testID="support-submit"
          label={L(lang, 'ابعت الطلب', 'Send request')}
          loading={createM.isPending}
          disabled={createM.isPending}
          onPress={() => {
            if (!canSend) { toast(L(lang, 'اكتب التفاصيل الأول.', 'Enter the details first.'), true); return; }
            createM.mutate();
          }}
        />
      </SectionCard>

      <SectionCard testID="support-ticket-list" title={L(lang, 'طلباتك السابقة', 'Your tickets')}>
        {listQ.isPending ? (
          <Loading kind="rows" label={L(lang, 'جاري التحميل...', 'Loading...')} />
        ) : listQ.isError ? (
          <ErrorView message={errorText(listQ.error, lang)} retryLabel={L(lang, 'جرّب تاني', 'Retry')} onRetry={async () => { await listQ.refetch(); }} />
        ) : listQ.data.items.length === 0 ? (
          <Text variant="bodySm" style={{ color: colors.muted }}>
            {L(lang, 'مفيش طلبات دعم لسه. لو احتجت أي مساعدة ابعتلنا من فوق.', 'No support requests yet. Use the form above whenever you need help.')}
          </Text>
        ) : (
          <View style={styles.list}>
            {listQ.data.items.map((ticket: SupportTicket) => {
              const meta = brokerStatusMeta(lang, ticket.status);
              return (
                <PressableScale
                  key={ticket.id}
                  testID={`support-ticket-row-${ticket.id}`}
                  onPress={() => nav.navigate('SupportTicket', { id: ticket.id })}
                  style={[styles.row, { borderColor: colors.border, backgroundColor: colors.card }]}
                >
                  <View style={styles.rowTop}>
                    <Text variant="caption" style={{ color: colors.muted }}>#{ticket.id}</Text>
                    <Text variant="bodySm" weight="bold" style={[styles.flex, { color: colors.text }]} numberOfLines={1}>
                      {ticket.subject}
                    </Text>
                  </View>
                  {ticket.lastPreview ? (
                    <Text variant="caption" style={{ color: colors.muted }} numberOfLines={1}>
                      {ticket.lastPreview}
                    </Text>
                  ) : null}
                  <View style={styles.metaRow}>
                    <Tag tone={meta.tone} label={meta.label} />
                    <Tag tone="neutral" label={categoryLabel(lang, ticket.category)} />
                    <Text variant="caption" style={{ color: colors.muted }}>{rowDate(lang, ticket.lastMessageAt)}</Text>
                  </View>
                </PressableScale>
              );
            })}
          </View>
        )}
      </SectionCard>
    </ScrollView>
  );
}

export function SupportTicketScreen() {
  const lang = currentLang();
  const { colors } = useTheme();
  const route = useRoute<RouteProp<RootStackParams, 'SupportTicket'>>();
  const qc = useQueryClient();
  const ticketId = route.params.id;
  const [reply, setReply] = useState('');
  const [attachment, setAttachment] = useState<{ base64: string; mime: string; name: string } | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const pickImage = async () => {
    const res = await launchImageLibrary({ mediaType: 'photo', includeBase64: true, maxWidth: 1600, maxHeight: 1600, quality: 0.8 });
    const asset = res.assets?.[0];
    if (asset?.base64) {
      setAttachment({ base64: asset.base64, mime: asset.type || 'image/jpeg', name: asset.fileName || 'screenshot.jpg' });
    }
  };

  const q = useQuery({
    queryKey: ['support', 'ticket', ticketId],
    queryFn: ({ signal }) => api.supportGet(ticketId, signal),
  });

  const replyM = useMutation({
    mutationFn: () => api.supportReply(ticketId, {
      body: reply.trim(),
      ...(attachment ? { attachmentBase64: attachment.base64, attachmentMime: attachment.mime } : {}),
    }),
    onSuccess: () => {
      setReply('');
      setAttachment(null);
      qc.invalidateQueries({ queryKey: ['support', 'ticket', ticketId] });
      qc.invalidateQueries({ queryKey: ['support', 'list'] });
      toast(L(lang, 'تم إرسال رسالتك.', 'Your message was sent.'));
    },
    onError: (e) => {
      toast(errorText(e, lang), true);
    },
  });

  const onRefresh = async () => {
    setRefreshing(true);
    try { await q.refetch(); } finally { setRefreshing(false); }
  };

  if (q.isPending) return <Loading kind="cards" label={L(lang, 'جاري التحميل...', 'Loading...')} />;
  if (q.isError || !q.data) {
    return <ErrorView message={errorText(q.error, lang)} retryLabel={L(lang, 'جرّب تاني', 'Retry')} onRetry={async () => { await q.refetch(); }} />;
  }

  const { ticket, messages } = q.data;
  const meta = brokerStatusMeta(lang, ticket.status);

  return (
    <ScrollView
      testID="support-ticket-screen"
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={styles.page}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      automaticallyAdjustKeyboardInsets
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      <SectionCard title={`#${ticket.id} ${ticket.subject}`}>
        <View style={styles.metaRow}>
          <Tag tone={meta.tone} label={meta.label} />
          <Tag tone="neutral" label={categoryLabel(lang, ticket.category)} />
        </View>
      </SectionCard>

      <SectionCard title={L(lang, 'المحادثة', 'Conversation')}>
        <View style={styles.list}>
          {messages.map((m) => (
            <View
              key={m.id}
              style={[
                styles.msg,
                {
                  borderColor: m.senderRole === 'owner' ? colors.primary : colors.border,
                  backgroundColor: m.senderRole === 'owner' ? colors.cardSubtle : colors.card,
                },
              ]}
            >
              <View style={styles.msgHead}>
                <Text variant="caption" weight="bold" style={{ color: colors.text }}>
                  {m.senderRole === 'owner' ? L(lang, 'فريق الدعم', 'Support team') : L(lang, 'أنت', 'You')}
                </Text>
                <Text variant="caption" style={{ color: colors.muted }}>{rowDate(lang, m.createdAt)}</Text>
              </View>
              <Text variant="bodySm" style={{ color: colors.text }}>{m.body}</Text>
            </View>
          ))}
        </View>
      </SectionCard>

      <SectionCard title={L(lang, 'اكتب رد', 'Reply')}>
        <TextInput
          testID="support-reply-input"
          value={reply}
          onChangeText={setReply}
          maxLength={4000}
          multiline
          numberOfLines={3}
          textAlignVertical="top"
          placeholder={L(lang, 'اكتب رسالتك هنا...', 'Write your message here...')}
          placeholderTextColor={colors.muted}
          style={[styles.textarea, { borderColor: colors.border, color: colors.text, backgroundColor: colors.card }]}
          editable={!replyM.isPending}
        />
        <View style={styles.metaRow}>
          <Button
            testID="support-reply-attach"
            variant="secondary"
            size="sm"
            label={attachment ? L(lang, 'تغيير الصورة', 'Change screenshot') : L(lang, 'إرفاق سكرين شوت', 'Attach screenshot')}
            disabled={replyM.isPending}
            onPress={pickImage}
          />
          {attachment ? (
            <Button
              variant="secondary"
              size="sm"
              label={L(lang, 'إزالة', 'Remove')}
              disabled={replyM.isPending}
              onPress={() => setAttachment(null)}
            />
          ) : null}
        </View>
        {attachment ? <Text variant="caption" style={{ color: colors.muted }}>{attachment.name}</Text> : null}
        <Button
          testID="support-reply-submit"
          label={L(lang, 'ابعت الرد', 'Send reply')}
          loading={replyM.isPending}
          disabled={!reply.trim() || replyM.isPending}
          onPress={() => replyM.mutate()}
        />
      </SectionCard>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: spacing.md, gap: spacing.md },
  flex: { flex: 1 },
  input: { minHeight: 44, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: spacing.md, fontSize: typeScale.body.fontSize },
  textarea: { minHeight: 96, borderWidth: 1, borderRadius: radius.md, padding: spacing.md, fontSize: typeScale.body.fontSize },
  list: { gap: spacing.sm },
  row: { borderWidth: 1, borderRadius: radius.md, padding: spacing.sm, gap: 4 },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.xs },
  msg: { borderWidth: 1, borderRadius: radius.md, padding: spacing.sm, gap: 4 },
  msgHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
});
