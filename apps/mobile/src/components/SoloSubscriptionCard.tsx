// Solo Monthly auto-renewable IAP card (Apple 3.1.2 / Google Play compliant).
// Mounted inside UsageScreen, which automatically powers PlanScreen and PlanBlockedGate.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import type { PurchasesPackage } from 'react-native-purchases';
import { useQueryClient } from '@tanstack/react-query';
import type { PlanAllowance } from '@wehdathub/shared';
import { AppText as Text } from './AppText';
import { Button } from './Button';
import { Card } from './Card';
import { toast } from './Toast';
import { currentLang, useAuth } from '../auth';
import { API_BASE_URL } from '../config';
import { dayText } from '../dates';
import {
  getSoloMonthlyPackage,
  isIapConfigured,
  isSyncPending,
  openStoreSubscriptionManagement,
  purchaseSoloMonthly,
  restoreSoloPurchases,
  retryPendingIapSync,
} from '../iap';
import { usePlanLock } from '../planLock';
import { planT } from '../planText';
import { radius, spacing, useTheme } from '../theme';

type PendingAction = 'subscribe' | 'restore' | 'retry' | null;

export function SoloSubscriptionCard({ allowance, agencyId }: { allowance: PlanAllowance; agencyId: string }) {
  const { colors } = useTheme();
  const lang = currentLang();
  const qc = useQueryClient();
  const own = useAuth((s) => s.own);
  const store = allowance.store;

  const [pkg, setPkg] = useState<PurchasesPackage | null>(null);
  const [loadingPkg, setLoadingPkg] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [syncPending, setSyncPendingState] = useState(() => isSyncPending());
  const [pendingStoreApproval, setPendingStoreApproval] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const busyRef = useRef(false);

  const visible = Boolean(
    !own &&
    (store ? store.eligible || store.webPaidActive || store.provider !== null : true),
  );

  const loadOffer = useCallback(async () => {
    if (!isIapConfigured()) return;
    setLoadingPkg(true);
    setLoadFailed(false);
    try {
      const next = await getSoloMonthlyPackage();
      setPkg(next);
      if (!next) setLoadFailed(true);
    } catch {
      setLoadFailed(true);
    } finally {
      setLoadingPkg(false);
    }
  }, []);

  const canBuy = Boolean(
    !store?.webPaidActive &&
    store?.status !== 'paused' &&
    !(store?.status === 'active' && store?.autoRenew) &&
    (store ? store.eligible : true),
  );

  useEffect(() => {
    if (visible && canBuy && isIapConfigured()) {
      void loadOffer();
    }
  }, [visible, canBuy, loadOffer]);

  if (!visible) return null;

  const invalidateAll = async () => {
    usePlanLock.getState().clear();
    await Promise.all([
      qc.invalidateQueries({ queryKey: ['usage'] }),
      qc.invalidateQueries({ queryKey: ['plan'] }),
      qc.invalidateQueries({ queryKey: ['me'] }),
    ]);
  };

  const handleResult = async (res: Awaited<ReturnType<typeof purchaseSoloMonthly>>) => {
    setNotice(null);
    if (res.status === 'activated' || res.status === 'restored') {
      setSyncPendingState(false);
      setPendingStoreApproval(false);
      toast(planT(lang, 'soloSubActivated'));
      await invalidateAll();
      return;
    }
    if (res.status === 'cancelled') return;
    if (res.status === 'pending') {
      setPendingStoreApproval(true);
      setNotice(planT(lang, 'soloSubPendingApproval'));
      return;
    }
    if (res.status === 'purchased_sync_pending') {
      setSyncPendingState(true);
      setNotice(planT(lang, 'soloSubSyncPending'));
      return;
    }
    if (res.status === 'nothing_to_restore') {
      setNotice(planT(lang, 'soloSubNothingRestore'));
      return;
    }
    if (res.status === 'already_owned') {
      const restored = await restoreSoloPurchases(agencyId, lang);
      await handleResult(restored);
      return;
    }
    if (res.status === 'identity_mismatch') {
      setNotice(planT(lang, 'soloSubIdentityErr'));
      return;
    }
    if (res.status === 'error') {
      setNotice(res.message);
    }
  };

  const onSubscribe = async () => {
    if (busyRef.current || !pkg) return;
    busyRef.current = true;
    setPendingAction('subscribe');
    try {
      const res = await purchaseSoloMonthly(pkg, agencyId, lang);
      await handleResult(res);
    } finally {
      busyRef.current = false;
      setPendingAction(null);
    }
  };

  const onRestore = async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setPendingAction('restore');
    try {
      const res = await restoreSoloPurchases(agencyId, lang);
      await handleResult(res);
    } finally {
      busyRef.current = false;
      setPendingAction(null);
    }
  };

  const onRetrySync = async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setPendingAction('retry');
    try {
      const res = await retryPendingIapSync(lang);
      if (res) await handleResult(res);
    } finally {
      busyRef.current = false;
      setPendingAction(null);
    }
  };

  const hasActiveStore = Boolean(store?.provider && store.status === 'active' && store.autoRenew);
  const isBillingIssue = Boolean(store?.billingIssue || store?.status === 'grace');
  const isCancelledActive = Boolean(store?.provider && store.status === 'cancelled' && store.expiresAt);
  const isPaused = Boolean(store?.provider && store.status === 'paused');
  const storeName = store?.provider === 'play_store' ? 'Google Play' : 'App Store';
  const priceString = pkg?.product?.priceString ?? null;
  const openLegal = (path: '/terms' | '/privacy') => {
    void Linking.openURL(`${API_BASE_URL}${path}?lang=${lang}&app=1`).catch(() => undefined);
  };

  return (
    <Card testID="solo-subscription-card" style={styles.card}>
      <Text variant="body" weight="bold" style={{ color: colors.text }}>
        {planT(lang, 'soloSubTitle')}
      </Text>

      {isBillingIssue ? (
        <View testID="solo-billing-issue" style={[styles.banner, { borderColor: colors.warn }]}>
          <Text style={{ color: colors.text }}>{planT(lang, 'soloSubBillingIssue', storeName)}</Text>
        </View>
      ) : null}

      {hasActiveStore ? (
        <View testID="solo-store-active" style={styles.block}>
          <Text style={{ color: colors.muted }}>
            {`${planT(lang, 'soloSubActiveLine', storeName)}${store?.expiresAt ? ` · ${planT(lang, 'soloSubRenewsOn', dayText(lang, store.expiresAt))}` : ''}`}
          </Text>
          <Button
            testID="solo-manage-btn"
            variant="secondary"
            label={planT(lang, 'soloSubManage')}
            disabled={Boolean(pendingAction)}
            onPress={() => openStoreSubscriptionManagement(store?.provider, store?.managementUrl)}
          />
        </View>
      ) : store?.webPaidActive ? (
        <View testID="solo-web-active" style={styles.block}>
          <Text style={{ color: colors.muted }}>
            {`${planT(lang, 'soloSubWebActive')}${allowance.until ? ` ${planT(lang, 'soloSubUntil', dayText(lang, allowance.until))}` : ''}.`}
          </Text>
        </View>
      ) : isPaused ? (
        <View testID="solo-paused" style={styles.block}>
          <Text style={{ color: colors.muted }}>
            {`${planT(lang, 'soloSubPaused', storeName)}${store?.expiresAt ? ` · ${planT(lang, 'soloSubAccessUntil', dayText(lang, store.expiresAt))}` : ''}.`}
          </Text>
          <Button
            testID="solo-manage-btn"
            variant="secondary"
            label={planT(lang, 'soloSubManage')}
            disabled={Boolean(pendingAction)}
            onPress={() => openStoreSubscriptionManagement(store?.provider, store?.managementUrl)}
          />
        </View>
      ) : null}

      {isCancelledActive ? (
        <View testID="solo-cancelled-active" style={styles.block}>
          <Text style={{ color: colors.muted }}>
            {planT(lang, 'soloSubCancelled', dayText(lang, store!.expiresAt!))}
          </Text>
          <Button
            testID="solo-manage-btn"
            variant="secondary"
            label={planT(lang, 'soloSubManage')}
            disabled={Boolean(pendingAction)}
            onPress={() => openStoreSubscriptionManagement(store?.provider, store?.managementUrl)}
          />
        </View>
      ) : null}

      {isBillingIssue && !hasActiveStore && !isCancelledActive && !isPaused ? (
        <Button
          testID="solo-manage-btn"
          variant="secondary"
          label={planT(lang, 'soloSubManage')}
          disabled={Boolean(pendingAction)}
          onPress={() => openStoreSubscriptionManagement(store?.provider, store?.managementUrl)}
        />
      ) : null}

      {syncPending ? (
        <View testID="solo-sync-pending" style={[styles.banner, { borderColor: colors.warn }]}>
          <Text style={{ color: colors.text }}>{planT(lang, 'soloSubSyncPendingCard')}</Text>
          <Button
            testID="solo-retry-sync-btn"
            label={planT(lang, 'soloSubRetryActivation')}
            loading={pendingAction === 'retry'}
            disabled={Boolean(pendingAction) && pendingAction !== 'retry'}
            onPress={onRetrySync}
          />
        </View>
      ) : null}

      {canBuy ? (
        <View testID="solo-purchase-block" style={styles.block}>
          <Text style={{ color: colors.muted }}>{planT(lang, 'soloSubSpecs')}</Text>
          {priceString ? (
            <Text testID="solo-price" variant="body" weight="bold" style={{ color: colors.text }}>
              {planT(lang, 'soloSubPerMonth', priceString)}
            </Text>
          ) : loadingPkg ? (
            <Text style={{ color: colors.muted }}>{planT(lang, 'soloSubPriceLoading')}</Text>
          ) : !isIapConfigured() ? (
            <Text testID="solo-unavailable" style={{ color: colors.muted }}>
              {planT(lang, 'soloSubUnavailable')}
            </Text>
          ) : loadFailed ? (
            <Button
              testID="solo-reload-offer-btn"
              variant="secondary"
              label={planT(lang, 'soloSubReload')}
              disabled={Boolean(pendingAction)}
              onPress={loadOffer}
            />
          ) : null}

          {priceString && !syncPending && !pendingStoreApproval ? (
            <Button
              testID="solo-subscribe-btn"
              label={planT(lang, 'soloSubSubscribe')}
              loading={pendingAction === 'subscribe'}
              disabled={Boolean(pendingAction) && pendingAction !== 'subscribe'}
              onPress={onSubscribe}
            />
          ) : null}

          {priceString ? (
            <Text testID="solo-auto-renew-disclosure" variant="caption" style={{ color: colors.muted }}>
              {planT(lang, 'soloSubDisclosure', priceString)}
            </Text>
          ) : null}
        </View>
      ) : null}

      {notice ? (
        <Text testID="solo-notice" style={{ color: colors.muted }}>{notice}</Text>
      ) : null}

      <Button
        testID="solo-restore-btn"
        variant="quiet"
        label={planT(lang, 'soloSubRestore')}
        loading={pendingAction === 'restore'}
        disabled={Boolean(pendingAction) && pendingAction !== 'restore'}
        onPress={onRestore}
      />

      <View style={styles.legalRow}>
        <Text
          testID="solo-terms-link"
          variant="caption"
          style={{ color: colors.primaryText }}
          onPress={() => openLegal('/terms')}
        >
          {planT(lang, 'soloSubTerms')}
        </Text>
        <Text variant="caption" style={{ color: colors.muted }}> · </Text>
        <Text
          testID="solo-privacy-link"
          variant="caption"
          style={{ color: colors.primaryText }}
          onPress={() => openLegal('/privacy')}
        >
          {planT(lang, 'soloSubPrivacy')}
        </Text>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.sm },
  block: { gap: spacing.sm },
  banner: {
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.sm,
    gap: spacing.xs,
  },
  legalRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    flexWrap: 'wrap',
  },
});
