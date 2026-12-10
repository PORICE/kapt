import React, { useMemo, useRef, useState } from 'react';
import type { Campaign, EventItem, Lead, ScoringRules } from '../types/expolead';
import {
  CSV_TARGET_FIELD_OPTIONS,
  autoDetectColumnMapping,
  buildImportedLeadsPreview,
  buildSampleImportCsv,
  parseCsvText,
  type CsvTargetField,
  type ParsedCsvData,
} from '../lib/csvImport';
import { Modal, Select } from './ui/Primitives';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Download,
  FileText,
  Upload,
} from './ui/icons';

interface ImportLeadsModalProps {
  open: boolean;
  onClose: () => void;
  workspaceId: string;
  events: EventItem[];
  activeEvent: EventItem | null;
  campaigns: Campaign[];
  existingLeads: Lead[];
  scoringRules?: ScoringRules;
  onImport: (payload: { leads: Lead[]; newEvents: EventItem[] }) => Promise<void>;
}

type ImportStep = 'upload' | 'map' | 'review';

export function ImportLeadsModal({
  open,
  onClose,
  workspaceId,
  events,
  activeEvent,
  campaigns,
  existingLeads,
  scoringRules,
  onImport,
}: ImportLeadsModalProps) {
  const [step, setStep] = useState<ImportStep>('upload');
  const [fileName, setFileName] = useState<string>('');
  const [parsedCsv, setParsedCsv] = useState<ParsedCsvData | null>(null);
  const [mapping, setMapping] = useState<Record<number, CsvTargetField>>({});
  const [fallbackEventId, setFallbackEventId] = useState<string>(
    activeEvent?.id || events[0]?.id || ''
  );
  const [createMissingEvents, setCreateMissingEvents] = useState<boolean>(true);
  const [skipDuplicates, setSkipDuplicates] = useState<boolean>(true);
  const [dragActive, setDragActive] = useState<boolean>(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [importing, setImporting] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const resetState = () => {
    setStep('upload');
    setFileName('');
    setParsedCsv(null);
    setMapping({});
    setFallbackEventId(activeEvent?.id || events[0]?.id || '');
    setCreateMissingEvents(true);
    setSkipDuplicates(true);
    setDragActive(false);
    setParseError(null);
    setImporting(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleClose = () => {
    if (importing) return;
    resetState();
    onClose();
  };

  const processCsvFile = async (file: File) => {
    setParseError(null);
    if (file.size > 5 * 1024 * 1024) {
      setParseError('File is larger than 5 MB. Split it into smaller batches before uploading.');
      return;
    }

    try {
      const text = await file.text();
      const parsed = parseCsvText(text);
      if (parsed.headers.length === 0 || parsed.rows.length === 0) {
        setParseError('No data rows were found in this CSV file. Check that it includes a header row and at least one lead.');
        return;
      }

      setFileName(file.name);
      setParsedCsv(parsed);
      setMapping(autoDetectColumnMapping(parsed.headers));
      setFallbackEventId((prev) => prev || activeEvent?.id || events[0]?.id || '');
      setStep('map');
    } catch {
      setParseError('Unable to read this file. Save it as UTF-8 CSV and try again.');
    }
  };

  const handleDownloadSample = () => {
    const csv = buildSampleImportCsv();
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'kapt-leads-import-sample.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const mappedTargets = useMemo(() => new Set(Object.values(mapping)), [mapping]);
  const hasNameMapping =
    mappedTargets.has('fullName') ||
    mappedTargets.has('firstName') ||
    mappedTargets.has('lastName');
  const hasContactMapping = mappedTargets.has('email') || mappedTargets.has('phone');
  const hasExhibitionMapping = mappedTargets.has('exhibitionName');

  const handleChangeColumnTarget = (colIndex: number, nextTarget: CsvTargetField) => {
    setMapping((prev) => {
      const updated = { ...prev };
      // Keep single-value fields uniquely assigned so columns do not overwrite one another unintentionally
      if (nextTarget !== 'ignore' && nextTarget !== 'notes' && nextTarget !== 'interests' && nextTarget !== 'tags') {
        Object.keys(updated).forEach((key) => {
          const idx = Number(key);
          if (idx !== colIndex && updated[idx] === nextTarget) {
            updated[idx] = 'ignore';
          }
        });
      }
      updated[colIndex] = nextTarget;
      return updated;
    });
  };

  const preview = useMemo(() => {
    if (!parsedCsv) return null;
    return buildImportedLeadsPreview({
      rows: parsedCsv.rows,
      mapping,
      workspaceId,
      events,
      campaigns,
      existingLeads,
      scoringRules,
      fallbackEventId,
      createMissingEvents,
      skipDuplicates,
    });
  }, [
    parsedCsv,
    mapping,
    workspaceId,
    events,
    campaigns,
    existingLeads,
    scoringRules,
    fallbackEventId,
    createMissingEvents,
    skipDuplicates,
  ]);

  const handleConfirmImport = async () => {
    if (!preview || preview.leadsToImport.length === 0 || importing) return;
    setImporting(true);
    setParseError(null);
    try {
      await onImport({
        leads: preview.leadsToImport,
        newEvents: preview.newEventsToCreate,
      });
      resetState();
      onClose();
    } catch (err) {
      setParseError(
        err instanceof Error ? err.message : 'Unable to import leads. Please try again.'
      );
      setImporting(false);
    }
  };

  const fieldSelectOptions = useMemo(
    () => CSV_TARGET_FIELD_OPTIONS.map((opt) => ({ value: opt.value, label: opt.label })),
    []
  );

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Import leads from CSV"
      subtitle="Upload pre-existing exhibition contacts and map columns to Kapt fields."
      maxWidth="max-w-3xl"
    >
      <div className="space-y-5">
        {/* Step Indicator */}
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800 text-xs">
          {[
            { id: 'upload', index: '01', label: 'Upload CSV' },
            { id: 'map', index: '02', label: 'Map fields' },
            { id: 'review', index: '03', label: 'Review & import' },
          ].map((item, idx) => {
            const active = step === item.id;
            const completed =
              (item.id === 'upload' && step !== 'upload') ||
              (item.id === 'map' && step === 'review');
            return (
              <React.Fragment key={item.id}>
                <div
                  className={`inline-flex items-center gap-2 font-medium whitespace-nowrap ${
                    active
                      ? 'text-[var(--brand)]'
                      : completed
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-full inline-flex items-center justify-center text-[10px] font-mono-tabular border ${
                      active
                        ? 'border-[var(--brand)] bg-[var(--brand)] text-[var(--brand-foreground)]'
                        : completed
                        ? 'border-emerald-500 bg-emerald-500 text-white'
                        : 'border-slate-300 dark:border-slate-700'
                    }`}
                  >
                    {completed ? <Check className="w-3 h-3" /> : item.index}
                  </span>
                  <span>{item.label}</span>
                </div>
                {idx < 2 && (
                  <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" aria-hidden="true" />
                )}
              </React.Fragment>
            );
          })}
        </div>

        {parseError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-lg border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/30 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{parseError}</span>
          </div>
        )}

        {/* Step 1: Upload CSV */}
        {step === 'upload' && (
          <div className="space-y-4">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                const dropped = e.dataTransfer.files?.[0];
                if (dropped) void processCsvFile(dropped);
              }}
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              className={`rounded-xl border-2 border-dashed p-8 text-center cursor-pointer transition-colors ${
                dragActive
                  ? 'border-[var(--brand)] bg-[var(--brand-soft)]/50'
                  : 'border-slate-300 dark:border-slate-700 hover:border-[var(--brand)] bg-slate-50/70 dark:bg-[var(--dark-page)]'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,text/csv"
                className="sr-only"
                onChange={(e) => {
                  const chosen = e.target.files?.[0];
                  if (chosen) void processCsvFile(chosen);
                }}
              />
              <div className="mx-auto w-11 h-11 rounded-xl bg-white dark:bg-[var(--dark-surface)] border border-slate-200 dark:border-slate-700 inline-flex items-center justify-center text-[var(--brand)] mb-3">
                <Upload className="w-5 h-5" />
              </div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                Drop your CSV file here, or click to browse
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Supports comma, semicolon, or tab-separated UTF-8 files up to 5 MB
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[var(--dark-page)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-slate-900 dark:text-white">
                  Recommended columns
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Exhibition Name · Full Name (or First & Last Name) · Email · Phone · Company · Job Title · Interests · Tags · Stage
                </p>
              </div>
              <button
                type="button"
                onClick={handleDownloadSample}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Sample CSV
              </button>
            </div>
          </div>
        )}

        {/* Step 2: Field Mapping */}
        {step === 'map' && parsedCsv && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[var(--dark-page)] px-3.5 py-2.5 text-xs">
              <div className="inline-flex items-center gap-2 min-w-0">
                <FileText className="w-4 h-4 text-[var(--brand)] shrink-0" />
                <span className="font-medium text-slate-900 dark:text-white truncate">{fileName}</span>
                <span className="text-slate-400">·</span>
                <span className="font-mono-tabular text-slate-600 dark:text-slate-300 whitespace-nowrap">
                  {parsedCsv.rows.length} rows · {parsedCsv.headers.length} columns
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setStep('upload');
                  if (fileInputRef.current) fileInputRef.current.value = '';
                }}
                className="text-xs font-medium text-[var(--brand)] hover:underline whitespace-nowrap"
              >
                Choose different file
              </button>
            </div>

            {(!hasNameMapping || !hasContactMapping) && (
              <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-300">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  {!hasNameMapping
                    ? 'Map either Full Name or First/Last Name so contacts can be identified.'
                    : 'Map at least Email Address or Phone / WhatsApp so your team can follow up.'}
                </span>
              </div>
            )}

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-[var(--dark-page)] border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-3 font-medium">CSV Column</th>
                    <th className="py-2.5 px-3 font-medium hidden sm:table-cell">First Row Sample</th>
                    <th className="py-2.5 px-3 font-medium w-[230px]">Kapt Field</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {parsedCsv.headers.map((header, idx) => {
                    const sampleVal = parsedCsv.rows[0]?.[idx] || '';
                    const selectedTarget = mapping[idx] || 'ignore';
                    return (
                      <tr key={`${header}-${idx}`}>
                        <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-white">
                          {header}
                        </td>
                        <td className="py-2.5 px-3 text-slate-500 dark:text-slate-400 max-w-[200px] truncate hidden sm:table-cell">
                          {sampleVal || '—'}
                        </td>
                        <td className="py-2 px-3">
                          <Select
                            ariaLabel={`Map CSV column ${header}`}
                            value={selectedTarget}
                            onChange={(val) =>
                              handleChangeColumnTarget(idx, val as CsvTargetField)
                            }
                            size="xs"
                            options={fieldSelectOptions}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  {hasExhibitionMapping
                    ? 'Fallback exhibition (for blank rows)'
                    : 'Assign leads to exhibition'}
                </label>
                <Select
                  ariaLabel="Fallback exhibition"
                  value={fallbackEventId}
                  onChange={setFallbackEventId}
                  size="sm"
                  options={
                    events.length > 0
                      ? events.map((evt) => ({ value: evt.id, label: evt.name }))
                      : [{ value: '', label: 'Create from CSV exhibition column' }]
                  }
                />
              </div>

              <div className="flex flex-col justify-end gap-2 text-xs text-slate-700 dark:text-slate-300">
                <label className="inline-flex items-start gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={createMissingEvents}
                    onChange={(e) => setCreateMissingEvents(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>Create new exhibitions automatically for unmatched names</span>
                </label>
                <label className="inline-flex items-start gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={skipDuplicates}
                    onChange={(e) => setSkipDuplicates(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>Skip rows matching an existing email or phone number</span>
                </label>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setStep('upload')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back
              </button>
              <button
                type="button"
                disabled={!hasNameMapping || !hasContactMapping}
                onClick={() => setStep('review')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--brand)] text-[var(--brand-foreground)] text-xs font-semibold hover:bg-[var(--brand-hover)] disabled:opacity-50"
              >
                Review import
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Step 3: Review & Import */}
        {step === 'review' && preview && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2.5">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Leads to import</p>
                <p className="text-lg font-semibold font-mono-tabular text-slate-900 dark:text-white mt-0.5">
                  {preview.leadsToImport.length}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2.5">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">New exhibitions</p>
                <p className="text-lg font-semibold font-mono-tabular text-slate-900 dark:text-white mt-0.5">
                  {preview.newEventsToCreate.length}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2.5">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {skipDuplicates ? 'Duplicates skipped' : 'Duplicates flagged'}
                </p>
                <p className="text-lg font-semibold font-mono-tabular text-amber-600 dark:text-amber-400 mt-0.5">
                  {preview.duplicateCount}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2.5">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Invalid rows</p>
                <p className="text-lg font-semibold font-mono-tabular text-rose-600 dark:text-rose-400 mt-0.5">
                  {preview.errorCount}
                </p>
              </div>
            </div>

            {preview.newEventsToCreate.length > 0 && (
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[var(--dark-page)] px-3.5 py-2.5 text-xs text-slate-700 dark:text-slate-300">
                <span className="font-semibold text-slate-900 dark:text-white">
                  New exhibitions to be created:{' '}
                </span>
                {preview.newEventsToCreate.map((evt) => evt.name).join(' · ')}
              </div>
            )}

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-[var(--dark-page)] border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2 px-3 font-medium">Row</th>
                    <th className="py-2 px-3 font-medium">Visitor</th>
                    <th className="py-2 px-3 font-medium">Exhibition</th>
                    <th className="py-2 px-3 font-medium">Contact</th>
                    <th className="py-2 px-3 font-medium text-right">Score</th>
                    <th className="py-2 px-3 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {preview.rows.slice(0, 12).map((row) => (
                    <tr key={row.rowIndex}>
                      <td className="py-2 px-3 font-mono-tabular text-slate-500">{row.rowIndex}</td>
                      <td className="py-2 px-3">
                        <p className="font-medium text-slate-900 dark:text-white">
                          {row.lead?.fullName || '—'}
                        </p>
                        {row.lead?.company && (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {row.lead.company}
                          </p>
                        )}
                      </td>
                      <td className="py-2 px-3 text-slate-700 dark:text-slate-300">
                        {row.exhibitionName}
                        {row.willCreateExhibition ? ' (New)' : ''}
                      </td>
                      <td className="py-2 px-3 text-slate-600 dark:text-slate-400">
                        {row.lead?.email ||
                          `${row.lead?.countryCode || ''} ${row.lead?.phone || ''}`.trim() ||
                          '—'}
                      </td>
                      <td className="py-2 px-3 text-right font-mono-tabular font-semibold text-slate-900 dark:text-white">
                        {row.lead ? row.lead.score : '—'}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap">
                        {row.status === 'ready' && (
                          <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Ready
                          </span>
                        )}
                        {row.status === 'duplicate' && (
                          <span
                            className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 font-medium"
                            title={row.duplicateReason}
                          >
                            <AlertTriangle className="w-3.5 h-3.5" />
                            {skipDuplicates ? 'Skipped (duplicate)' : 'Flagged duplicate'}
                          </span>
                        )}
                        {row.status === 'error' && (
                          <span
                            className="inline-flex items-center gap-1 text-rose-700 dark:text-rose-400 font-medium"
                            title={row.errorReason}
                          >
                            <AlertCircle className="w-3.5 h-3.5" />
                            {row.errorReason}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {preview.rows.length > 12 && (
                <p className="px-3 py-2 text-[11px] text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800">
                  Showing first 12 of {preview.rows.length} rows
                </p>
              )}
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                disabled={importing}
                onClick={() => setStep('map')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium disabled:opacity-50"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to mapping
              </button>
              <button
                type="button"
                disabled={preview.leadsToImport.length === 0 || importing}
                onClick={handleConfirmImport}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[var(--brand)] text-[var(--brand-foreground)] text-xs font-semibold hover:bg-[var(--brand-hover)] disabled:opacity-50"
              >
                <Upload className="w-3.5 h-3.5" />
                {importing
                  ? 'Importing...'
                  : `Import ${preview.leadsToImport.length} lead${
                      preview.leadsToImport.length === 1 ? '' : 's'
                    }`}
              </button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
