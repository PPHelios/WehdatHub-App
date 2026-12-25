import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { api } from '../api';
import { currentLang } from '../auth';
import type { RootStackParams } from '../navigation';
import { pf } from '../paymentText';
import { useRights } from '../rights';
import { Button } from './Button';

/** Shown to a manager on the approvals page while payment offers wait for a decision. */
export function PaymentWaitingLink() {
  const rights = useRights();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const manager = rights.manager || rights.agencyOwner;
  const q = useQuery({ queryKey: ['paymentOffers', { status: 'needs_approval' }], queryFn: ({ signal }) => api.paymentOffers({ status: 'needs_approval' }, signal), enabled: manager });
  if (!manager || !q.data?.waiting) return null;
  return <Button testID="payment-waiting" variant="warn" label={pf(currentLang(), 'waitingCount', { n: q.data.waiting })} onPress={() => nav.navigate('PaymentOffers', { status: 'needs_approval' })} />;
}
