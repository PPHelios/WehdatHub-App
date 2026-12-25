import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { Lang } from '@wehdathub/shared';
import { api } from '../api';
import type { RootStackParams } from '../navigation';
import { py } from '../paymentText';
import { useRights } from '../rights';
import { Button } from './Button';
import { PaymentOfferRow } from './PaymentOfferRow';
import { SectionCard } from './SectionCard';

/** A lead's latest payment offers, and the search for units that fit their budget. */
export function LeadPaymentCard({ leadRef, canWork, lang }: { leadRef: string; canWork: boolean; lang: Lang }) {
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const rights = useRights();
  const s = py(lang);
  const q = useQuery({ queryKey: ['paymentOffers', { lead: leadRef }], queryFn: ({ signal }) => api.paymentOffers({ lead: leadRef }, signal) });
  const items = q.data?.items ?? [];
  if (rights.dataEntry || (!canWork && !items.length)) return null;
  return (
    <SectionCard testID="lead-payment" title={s.offers}>
      {items.slice(0, 3).map((o) => <PaymentOfferRow key={o.id} offer={o} lang={lang} onPress={() => nav.navigate('PaymentOffer', { id: o.id })} />)}
      {items.length > 3 ? <Button size="sm" variant="quiet" testID="lead-payment-all" label={s.allOffers} onPress={() => nav.navigate('PaymentOffers', { lead: leadRef })} /> : null}
      {canWork ? <Button testID="lead-budget-fit" variant="secondary" icon="search" label={s.budgetFit} onPress={() => nav.navigate('BudgetFit', { lead: leadRef })} /> : null}
    </SectionCard>
  );
}
