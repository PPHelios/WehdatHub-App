import React, { useState } from 'react';
import { ScrollView } from 'react-native';
import { useMutation } from '@tanstack/react-query';
import { errorCodes, isErrorWithCode, pick, types } from '@react-native-documents/picker';
import type { ColdCallSheet, Lang, UploadFile } from '@wehdathub/shared';
import { api } from '../api';
import { errorText } from '../errors';
import { spacing, useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { Button } from './Button';
import { Field } from './Field';
import { Sheet } from './Sheet';

export function ColdCallImportSheet({ lang, onClose, onImported }: {
  lang: Lang;
  onClose: () => void;
  onImported: (sheet: ColdCallSheet) => void;
}) {
  const { colors } = useTheme();
  const label = (ar: string, en: string) => lang === 'ar' ? ar : en;
  const [title, setTitle] = useState('');
  const [source, setSource] = useState('');
  const [file, setFile] = useState<UploadFile | null>(null);
  const [pickError, setPickError] = useState<string | null>(null);
  const preview = useMutation({
    mutationFn: (selected: UploadFile) => api.previewColdCallImport(selected, title.trim(), source.trim()),
  });
  const apply = useMutation({
    mutationFn: ({ id, unassigned }: { id: string; unassigned: boolean }) => api.applyColdCallImport(id, unassigned),
    onSuccess: ({ sheet }) => onImported(sheet),
  });
  const busy = preview.isPending || apply.isPending;
  const chooseFile = async () => {
    try {
      const [selected] = await pick({ type: [types.allFiles] });
      if (!selected) return;
      const name = selected.name ?? '';
      const type = /\.csv$/i.test(name) ? 'text/csv'
        : /\.xlsx$/i.test(name) ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : null;
      if (!type) {
        setPickError(label('اختار ملف Excel أو CSV.', 'Choose an Excel or CSV file.'));
        return;
      }
      preview.reset();
      apply.reset();
      setFile({ uri: selected.uri, name, type });
      setPickError(null);
    } catch (error) {
      if (!isErrorWithCode(error) || error.code !== errorCodes.OPERATION_CANCELED) setPickError(errorText(error, lang));
    }
  };
  const step = preview.data;
  const counts = step?.counts;
  const error = apply.error ?? preview.error;
  return (
    <Sheet visible title={label('أضف شيت', 'Add sheet')} onClose={busy ? () => {} : onClose}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: spacing.md }}>
        {step ? (
          <>
            <Text>{label('صفوف جاهزة', 'Rows ready')} · {(counts?.ready ?? 0) + (counts?.existing_lead_flagged ?? 0)}</Text>
            <Text>{label('أرقام مكررة في شيتات تانية', 'Cross-sheet duplicates')} · {counts?.cross_sheet_dupes ?? 0}</Text>
            <Text>{label('ليدز موجودة بالفعل', 'Existing leads')} · {(counts?.existing_lead ?? 0) + (counts?.existing_lead_flagged ?? 0)}</Text>
            <Text>{label('صفوف غير صالحة', 'Invalid rows')} · {counts?.invalid ?? 0}</Text>
            <Text>{label('صفوف متوزعة من الملف', 'Rows assigned by the file')} · {step.assigned}</Text>
            <Button label={label('استورد من غير توزيع', 'Import unassigned')} loading={apply.isPending && apply.variables?.unassigned} disabled={busy} onPress={() => apply.mutate({ id: step.id, unassigned: true })} />
            {step.assigned > 0 ? <Button label={label('استورد ووزّع', 'Import & assign')} loading={apply.isPending && !apply.variables?.unassigned} disabled={busy} onPress={() => apply.mutate({ id: step.id, unassigned: false })} /> : null}
            <Button label={label('ارجع للتعديل', 'Back to edit')} variant="secondary" disabled={busy} onPress={() => { preview.reset(); apply.reset(); }} />
          </>
        ) : (
          <>
            <Field label={label('اسم الشيت', 'Sheet name')} value={title} onChangeText={setTitle} maxLength={120} editable={!busy} required />
            <Field label={label('المصدر', 'Source')} value={source} onChangeText={setSource} maxLength={60} editable={!busy} />
            <Button label={file?.name ?? label('اختار ملف', 'Choose file')} variant="secondary" disabled={busy} onPress={chooseFile} />
            <Button label={label('راجع الشيت', 'Preview sheet')} disabled={!file || !title.trim()} loading={preview.isPending} onPress={() => { if (file) preview.mutate(file); }} />
          </>
        )}
        {pickError || error ? <Text accessibilityRole="alert" style={{ color: colors.danger }}>{pickError || errorText(error, lang)}</Text> : null}
      </ScrollView>
    </Sheet>
  );
}
