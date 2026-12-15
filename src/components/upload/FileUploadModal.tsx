"use client";

// ==========================================
// Shared File Upload Modal
// Single Responsibility: 3-step upload wizard (Upload → Preview → Result)
// Open/Closed: Entity-specific behavior via UploadEntityConfig
// Dependency Inversion: Depends on UploadEntityConfig abstraction
// ==========================================

import React, { useRef, useState, useCallback, useMemo } from 'react';
import { Upload, FileSpreadsheet, LoaderCircle, CheckCircle2, Download, Trash2, KeyRound } from 'lucide-react';
import { Button, IconButton } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Feedback';
import { Select } from '@/components/ui/Form';
import { Modal } from '@/components/ui/Modal';
import { cn } from '@/lib/cn';
import type { UploadEntityConfig, ParsedRecord, BulkImportResult } from './types';
import { parseCSV } from './csvParser';

// ── Props ──────────────────────────────────────────────

interface FileUploadModalProps {
  show: boolean;
  onClose: () => void;
  onImportComplete: (items?: Record<string, unknown>[]) => void;
  config: UploadEntityConfig;
  /** Extra fields to merge into the POST body alongside items */
  extraBody?: Record<string, unknown>;
}

// ── Steps ──────────────────────────────────────────────

type Step = 'upload' | 'preview' | 'result';

// ── Styles ─────────────────────────────────────────────

const timetableKey = (record: ParsedRecord) => `${record.term || ''}|${record.session || ''}|${record.section || ''}`;

// ── Component ──────────────────────────────────────────

export default function FileUploadModal({
  show,
  onClose,
  onImportComplete,
  extraBody,
  config,
}: FileUploadModalProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<Step>('upload');
  const [parsedRecords, setParsedRecords] = useState<ParsedRecord[]>([]);
  const [parseErrors, setParseErrors] = useState<string[]>([]);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<BulkImportResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [isDocumentImport, setIsDocumentImport] = useState(false);
  const [selectedTimetable, setSelectedTimetable] = useState('');

  const timetableGroups = useMemo(() => {
    if (!isDocumentImport) return [];
    const counts = new Map<string, number>();
    for (const record of parsedRecords) {
      const key = timetableKey(record);
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    return [...counts].sort(([left], [right]) => left.localeCompare(right));
  }, [isDocumentImport, parsedRecords]);
  const previewRows = useMemo(() => parsedRecords.map((record, index) => ({ record, index }))
    .filter(({ record }) => !isDocumentImport || selectedTimetable === 'all' ||
      (!!selectedTimetable && timetableKey(record) === selectedTimetable)),
  [isDocumentImport, parsedRecords, selectedTimetable]);

  const reset = useCallback(() => {
    setStep('upload');
    setParsedRecords([]);
    setParseErrors([]);
    setImportResult(null);
    setIsDocumentImport(false);
    setSelectedTimetable('');
    if (fileRef.current) fileRef.current.value = '';
  }, []);

  const handleClose = () => { reset(); onClose(); };

  // ── File Handling ──────────────────────────────────

  const handleFile = async (file: File) => {
    setLoading(true);
    setParseErrors([]);

    const fileName = file.name.toLowerCase();

    try {
      if (fileName.endsWith('.csv')) {
        setIsDocumentImport(false);
        setSelectedTimetable('');
        // Client-side CSV parsing
        const text = await file.text();
        const { records, errors } = parseCSV(text, config.columns);
        setParsedRecords(records);
        setParseErrors(errors);
        setStep(records.length > 0 ? 'preview' : 'upload');
      } else if (
        (fileName.endsWith('.docx') || fileName.endsWith('.pdf')) &&
        config.parseEndpoint
      ) {
        // Server-side parsing for timetable documents.
        const formData = new FormData();
        formData.append('file', file);
        // Append context fields if available
        config.contextFields?.forEach((cf) => {
          formData.append(cf.label.toLowerCase().replace(/\s+/g, '_'), cf.value);
        });

        const res = await fetch(config.parseEndpoint, { method: 'POST', body: formData });
        const data = await res.json().catch(() => null);
        if (!res.ok) throw new Error(data?.error || `Server parsing failed (${res.status})`);

        // Server returns { slots/records/items, errors } — normalize to records
        const items: ParsedRecord[] = data.slots || data.records || data.items || [];
        const current = Object.fromEntries((config.contextFields || []).map(field => [field.label.toLowerCase(), field.value]));
        const preferred = `${current.term || ''}|${current.session || ''}|${current.section || ''}`;
        setIsDocumentImport(config.entityName === 'Routine Slot');
        setSelectedTimetable(items.some(item => timetableKey(item) === preferred) ? preferred : '');
        setParsedRecords(items);
        setParseErrors(data.errors || []);
        setStep(items.length > 0 ? 'preview' : 'upload');
      } else if (
        (fileName.endsWith('.docx') || fileName.endsWith('.doc')) &&
        !config.parseEndpoint
      ) {
        // Entity has no server-side parser — use shared one
        const formData = new FormData();
        formData.append('file', file);
        formData.append('entity', config.entityName.toLowerCase());
        formData.append('columns', JSON.stringify(config.columns.map(c => ({
          key: c.key,
          label: c.label,
          aliases: c.aliases,
        }))));

        const res = await fetch('/api/upload/parse', { method: 'POST', body: formData });
        const data = await res.json().catch(() => null);
        if (!res.ok) throw new Error(data?.error || `Failed to parse file (${res.status})`);

        const items: ParsedRecord[] = data.records || [];
        setParsedRecords(items);
        setParseErrors(data.errors || []);
        setStep(items.length > 0 ? 'preview' : 'upload');
      } else {
        setParseErrors(['Unsupported format. Use CSV, DOCX, or PDF.']);
      }
    } catch (err: unknown) {
      setParseErrors([err instanceof Error ? err.message : 'Failed to parse file']);
    } finally {
      setLoading(false);
    }
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleFile(file);
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  };

  // ── Import ─────────────────────────────────────────

  const handleImport = async () => {
    setImporting(true);
    setParseErrors([]);

    try {
      // Transform records via entity config
      if (isDocumentImport && !selectedTimetable) {
        setParseErrors(['Choose a timetable from the document before importing.']);
        return;
      }
      const { items, errors: transformErrors } = config.transformForApi(previewRows.map(row => row.record));

      if (transformErrors.length > 0) {
        setParseErrors(transformErrors);
      }

      if (items.length === 0) {
        setParseErrors((prev) => [...prev, 'No valid records to import.']);
        setImporting(false);
        return;
      }

      const res = await fetch(config.bulkEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items, ...extraBody }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => null);
        throw new Error(err?.error || `Import failed (${res.status})`);
      }

      const result: BulkImportResult = await res.json();
      setImportResult(result);
      setStep('result');
      onImportComplete(items);
    } catch (err: unknown) {
      setParseErrors([err instanceof Error ? err.message : 'Import failed']);
    } finally {
      setImporting(false);
    }
  };

  // ── Remove row ─────────────────────────────────────

  const removeRecord = (idx: number) => {
    setParsedRecords((prev) => prev.filter((_, i) => i !== idx));
  };

  // ── Template Download ──────────────────────────────

  const downloadTemplate = () => {
    const blob = new Blob(['\uFEFF', config.generateTemplate()], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${config.entityName.toLowerCase()}_template.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // ── Visible columns (for preview table) ────────────

  const visibleCols = config.columns.filter((c) => !c.key.startsWith('_'));

  const title =
    step === 'upload' ? `Upload ${config.entityNamePlural}` : step === 'preview' ? `Review ${config.entityNamePlural}` : 'Import results';

  const footer =
    step === 'preview' ? (
      <>
        <Button variant="secondary" icon={Upload} onClick={reset} disabled={importing}>Choose another file</Button>
        <Button icon={FileSpreadsheet} onClick={handleImport} loading={importing} disabled={previewRows.length === 0}>
          Import {previewRows.length} {config.entityNamePlural.toLowerCase()}
        </Button>
      </>
    ) : step === 'result' ? (
      <Button onClick={handleClose}>Done</Button>
    ) : (
      <Button variant="secondary" icon={Download} onClick={downloadTemplate}>Download CSV template</Button>
    );

  return (
    <Modal
      open={show}
      onClose={handleClose}
      dismissible={!importing}
      icon={FileSpreadsheet}
      size="xl"
      title={title}
      description={
        config.contextFields && config.contextFields.length > 0 && !isDocumentImport
          ? config.contextFields.map((cf) => `${cf.label}: ${cf.value}`).join(', ')
          : undefined
      }
      footer={footer}
    >
      {step === 'upload' && (
        <div className="space-y-4">
          <div
            role="button"
            tabIndex={0}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileRef.current?.click(); } }}
            onDragOver={(e) => e.preventDefault()}
            onDrop={handleDrop}
            onClick={() => fileRef.current?.click()}
            className="cursor-pointer rounded-xl border-2 border-dashed border-line-strong bg-surface-muted px-6 py-10 text-center transition-colors duration-quick hover:border-brand hover:bg-brand-soft/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/50"
          >
            {loading ? (
              <div className="flex flex-col items-center gap-3" role="status">
                <LoaderCircle className="h-9 w-9 animate-spin text-brand" aria-hidden />
                <p className="text-sm text-ink-muted">Reading file…</p>
              </div>
            ) : (
              <>
                <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-brand-soft text-brand-strong">
                  <Upload className="h-6 w-6" aria-hidden />
                </span>
                <p className="font-medium text-ink">Drop a file here or click to browse</p>
                <p className="mt-1 text-sm text-ink-muted">
                  {config.parseEndpoint ? 'CSV, DOCX or PDF' : 'CSV or DOCX'}. Start from the template for the right columns.
                </p>
              </>
            )}
          </div>
          <input
            ref={fileRef}
            type="file"
            accept={config.parseEndpoint ? '.csv,.docx,.pdf' : '.csv,.docx,.doc'}
            className="hidden"
            onChange={handleFileInput}
          />
          {parseErrors.length > 0 && (
            <Alert tone="danger" title="The file could not be used">
              <ul className="list-disc space-y-0.5 pl-4">{parseErrors.map((err, i) => <li key={i}>{err}</li>)}</ul>
            </Alert>
          )}
        </div>
      )}

      {step === 'preview' && (
        <div className="space-y-4">
          <p className="text-sm text-ink-muted">
            Found <span className="font-semibold text-ink">{parsedRecords.length}</span> {config.entityNamePlural.toLowerCase()}.
            {isDocumentImport ? ' Choose a timetable, then review its entries.' : ' Remove any wrong rows before importing.'}
          </p>

          {isDocumentImport && (
            <Select label="Timetable in file" value={selectedTimetable} onChange={(event) => setSelectedTimetable(event.target.value)}>
              <option value="">Choose a term, session and section</option>
              {timetableGroups.map(([key, count]) => {
                const [term, session, section] = key.split('|');
                return <option key={key} value={key}>Term {term}, session {session}, section {section} ({count} slots)</option>;
              })}
              <option value="all">All timetables ({parsedRecords.length} slots)</option>
            </Select>
          )}

          {parseErrors.length > 0 && (
            <Alert tone="warning" title="Some rows were skipped">
              <ul className="list-disc space-y-0.5 pl-4">{parseErrors.map((e, i) => <li key={i}>{e}</li>)}</ul>
            </Alert>
          )}

          <div className="max-h-[45vh] overflow-auto rounded-lg border border-line">
            <table className="ui-table text-[13px]">
              <thead>
                <tr>
                  {visibleCols.map((col) => <th key={col.key}>{col.label}</th>)}
                  <th className="w-10"><span className="sr-only">Remove</span></th>
                </tr>
              </thead>
              <tbody>
                {previewRows.map(({ record: rec, index: i }) => (
                  <tr key={i}>
                    {visibleCols.map((col) => (
                      <td key={col.key} className="!py-2">
                        {config.entityName === 'Routine Slot' ? (
                          <input
                            aria-label={`${col.label} row ${i + 1}`}
                            value={rec[col.key] ?? ''}
                            onChange={(event) => setParsedRecords((previous) => previous.map((item, index) =>
                              index === i ? { ...item, [col.key]: event.target.value } : item))}
                            className="w-full min-w-24 rounded-md border border-line-strong bg-surface px-2 py-1 text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/25"
                          />
                        ) : (rec[col.key] || <span className="text-ink-subtle">—</span>)}
                      </td>
                    ))}
                    <td className="!py-1">
                      <IconButton label={`Remove row ${i + 1}`} icon={Trash2} variant="danger-ghost" onClick={() => removeRecord(i)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {step === 'result' && importResult && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-lg border border-success/25 bg-success-soft p-4 text-center">
              <CheckCircle2 className="mx-auto mb-1 h-6 w-6 text-success" aria-hidden />
              <p className="text-2xl font-semibold tabular-nums text-ink">{importResult.inserted}</p>
              <p className="text-xs text-ink-muted">Imported</p>
              {!!importResult.updated && <p className="text-xs text-ink-muted">{importResult.updated} existing records updated</p>}
            </div>
            <div className="rounded-lg border border-line bg-surface-muted p-4 text-center">
              <FileSpreadsheet className="mx-auto mb-1 h-6 w-6 text-ink-subtle" aria-hidden />
              <p className="text-2xl font-semibold tabular-nums text-ink">{importResult.skipped}</p>
              <p className="text-xs text-ink-muted">Skipped (already present or invalid)</p>
            </div>
          </div>

          {importResult.created && Object.entries(importResult.created).map(([key, values]) =>
            key !== 'passwords' && values.length > 0 ? (
              <div key={key} className={cn('rounded-lg border p-4', key === 'passwords' ? 'border-warning/30 bg-warning-soft' : 'border-info/25 bg-info-soft')}>
                <p className="flex items-center gap-2 text-sm font-semibold text-ink">
                  {key === 'passwords' && <KeyRound className="h-4 w-4 text-warning" aria-hidden />}
                  {key === 'passwords' ? 'Sign-in passwords (shown only now; copy them before closing)' : `Created ${key}`}
                </p>
                <ul className="mt-2 max-h-48 select-all space-y-0.5 overflow-y-auto font-mono text-xs text-ink">
                  {values.map((v) => <li key={v}>{v}</li>)}
                </ul>
              </div>
            ) : null,
          )}

          {importResult.errors.length > 0 && (
            <Alert tone="danger" title={`${importResult.errors.length} problem${importResult.errors.length > 1 ? 's' : ''}`}>
              <ul className="max-h-40 list-disc space-y-0.5 overflow-y-auto pl-4">{importResult.errors.map((e, i) => <li key={i}>{e}</li>)}</ul>
            </Alert>
          )}
        </div>
      )}
    </Modal>
  );
}
