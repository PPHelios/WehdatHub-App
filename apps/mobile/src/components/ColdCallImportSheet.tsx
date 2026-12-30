import React, { useState } from 'react';
import { ScrollView } from 'react-native';
import { useMutation } from '@tanstack/react-query';
import { errorCodes, isErrorWithCode, pick, types } from '@react-native-documents/picker';
import { ApiClientError, type ColdCallSheet, type Lang, type UploadFile } from '@wehdathub/shared';
import { api } from '../api';
import { errorText } from '../errors';
import { isSoloWorkspace, useRightsState } from '../rights';
import { spacing, useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { Button } from './Button';
import { Field } from './Field';
import { Sheet } from './Sheet';

// shortcut: copies the server limits (lib/sheets.js MAX_BYTES, MAX_ROWS); update both together.
const MAX_MB = 5;
const MAX_ROWS_LABEL = '5,000';

export function ColdCallImportSheet({ lang, onClose, onImported }: {
  lang: Lang;
  onClose: () => void;
  onImported: (sheet: ColdCallSheet) => void;
}) {
  const { colors } = useTheme();
  const solo = isSoloWorkspace(useRightsState().workspace);
  const label = (ar: string, en: string) => lang === 'ar' ? ar : en;
  const [title, setTitle] = useState('');
  const [source, setSource] = useState('');
  const [file, setFile] = useState<UploadFile | null>(null);
  const [pickError, setPickError] = useState<string | null>(null);
  const preview = useMutation({
    mutationFn: (selected: UploadFile) => api.previewColdCallImport(selected, title.trim(), source.trim()),
  });
  const apply = useMutation({
    mutationFn: ({ id, unassigned, acceptChanges = false }: { id: string; unassigned: boolean; acceptChanges?: boolean }) => api.applyColdCallImport(id, unassigned, acceptChanges),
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
      if (selected.size === 0) {
        setPickError(label('الملف فاضي ومفيهوش بيانات.', 'The file is empty and has no rows.'));
        return;
      }
      if ((selected.size ?? 0) > MAX_MB * 1024 * 1024) {
        setPickError(label(`الملف أكبر من ${MAX_MB} ميجا. قسّمه أو احذف الأعمدة الزيادة.`, `The file is larger than ${MAX_MB} MB. Split it or remove extra columns.`));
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
  // Numbers marked do-not-contact after the preview: the next press confirms the smaller import.
  const changed = apply.error instanceof ApiClientError && apply.error.code === 'cold_call_import_changed';
  return (
    <Sheet visible title={label('ضيف شيت', 'Add sheet')} onClose={busy ? () => {} : onClose}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: spacing.md }}>
        {step ? (
          <>
            {(() => {
              const row = (text: string, n: number) => (
                <Text key={text} weight={n > 0 ? 'bold' : undefined} style={{ color: n > 0 ? colors.text : colors.muted }}>
                  {text} · {n}
                </Text>
              );
              const ready = (counts?.ready ?? 0) + (counts?.existing_lead_flagged ?? 0);
              const existing = (counts?.existing_lead ?? 0) + (counts?.existing_lead_flagged ?? 0);
              return (
                <>
                  {row(label('أرقام جاهزة', 'Rows ready'), ready)}
                  {(counts?.repeated ?? 0) > 0 ? row(label('أرقام مكررة جوه نفس الملف', 'Duplicates in this file'), counts?.repeated ?? 0) : null}
                  {row(label('أرقام مكررة في شيتات تانية', 'Cross-sheet duplicates'), counts?.cross_sheet_dupes ?? 0)}
                  {row(label('ليدز موجودة بالفعل', 'Existing leads'), existing)}
                  {row(label('أرقام فيها أخطاء', 'Invalid rows'), counts?.invalid ?? 0)}
                  {counts?.do_not_contact ? row(label('ممنوع الاتصال (مستبعدة)', 'Do not contact (excluded)'), counts.do_not_contact) : null}
                  {counts?.with_unit_details ? row(label('فيها بيانات وحدة', 'With unit details'), counts.with_unit_details) : null}
                  {!solo ? row(label('صفوف متوزعة من الملف', 'Rows assigned by the file'), step.assigned) : null}
                </>
              );
            })()}
            <Button label={solo ? label('استورد الشيت', 'Import sheet') : label('استورد من غير توزيع', 'Import unassigned')} loading={apply.isPending && apply.variables?.unassigned} disabled={busy} onPress={() => apply.mutate({ id: step.id, unassigned: true, acceptChanges: changed })} />
            {!solo && step.assigned > 0 ? <Button label={label('استورد ووزّع', 'Import & assign')} loading={apply.isPending && !apply.variables?.unassigned} disabled={busy} onPress={() => apply.mutate({ id: step.id, unassigned: false, acceptChanges: changed })} /> : null}
            <Button label={label('ارجع للتعديل', 'Back to edit')} variant="secondary" disabled={busy} onPress={() => { preview.reset(); apply.reset(); }} />
          </>
        ) : (
          <>
            <Field label={label('اسم الشيت', 'Sheet name')} value={title} onChangeText={setTitle} maxLength={120} editable={!busy} required />
            <Field label={label('المصدر', 'Source')} value={source} onChangeText={setSource} maxLength={60} editable={!busy} />
            <Button label={file?.name ?? label('اختار ملف', 'Choose file')} variant="secondary" disabled={busy} onPress={chooseFile} />
            <Text variant="caption" testID="cc-import-limits" style={{ color: colors.muted }}>
              {label(`الحد: ${MAX_ROWS_LABEL} صف و ${MAX_MB} ميجا للملف. الملف الأكبر قسّمه لأكتر من شيت.`, `Limit: ${MAX_ROWS_LABEL} rows and ${MAX_MB} MB per file. Split a bigger file into several sheets.`)}
            </Text>
            <Button label={label('راجع الشيت', 'Preview sheet')} disabled={!file || !title.trim()} loading={preview.isPending} onPress={() => { if (file) preview.mutate(file); }} />
          </>
        )}
        {pickError || error ? <Text accessibilityRole="alert" style={{ color: colors.danger }}>{pickError || errorText(error, lang)}</Text> : null}
      </ScrollView>
    </Sheet>
  );
}
