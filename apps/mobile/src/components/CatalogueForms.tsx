import React, { useState } from 'react';
import { AppText as Text } from './AppText';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '../api';
import { currentLang } from '../auth';
import { errorText } from '../errors';
import { t } from '../i18n';
import { useTheme } from '../theme';
import { Button } from './Button';
import { Field } from './Field';
import { PhoneField } from './PhoneField';
import { Section } from './Section';
import { toastError } from './Toast';

/** Managers add a developer here. Projects have their own form (ProjectFormScreen); files and price sheets stay on the website. */
export function CatalogueForms() {
  const { colors } = useTheme();
  const lang = currentLang();
  const qc = useQueryClient();
  const [dev, setDev] = useState({ name: '', contact_name: '', contact_phone: '' });
  const [msg, setMsg] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const run = async (fn: () => Promise<unknown>) => {
    setMsg(null);
    setFailed(false);
    try {
      await fn();
      setMsg(t(lang, 'savedOk'));
      await qc.invalidateQueries({ queryKey: ['catalogue'] });
    } catch (e) {
      setMsg(toastError(errorText(e, lang)));
      setFailed(true);
    }
  };
  return (
    <>
      <Section testID="sec-add-developer" title={t(lang, 'addDeveloper')}>
        <Field label={t(lang, 'catName')} value={dev.name} onChangeText={(v) => setDev({ ...dev, name: v })} />
        <Field label={t(lang, 'catContact')} value={dev.contact_name} onChangeText={(v) => setDev({ ...dev, contact_name: v })} />
        <PhoneField lang={lang} label={t(lang, 'catPhone')} value={dev.contact_phone} onChangeText={(v) => setDev({ ...dev, contact_phone: v })} />
        <Button testID="developer-save" label={t(lang, 'save')} onPress={() => run(() => api.saveDeveloper(dev))} disabled={!dev.name.trim()} />
      </Section>
      {msg ? <Text accessibilityRole={failed ? 'alert' : undefined} style={{ color: failed ? colors.danger : colors.accentText }}>{msg}</Text> : null}
    </>
  );
}
