import React, { useId } from 'react';
import type { FormField } from '../types/expolead';
import { getContrastInkColor } from '../lib/templates';

export const CONTACT_FIELDS = { fld_name: 'fullName', fld_phone: 'phone', fld_email: 'email', fld_company: 'company', fld_title: 'position' } as const;
type ContactValues = Record<typeof CONTACT_FIELDS[keyof typeof CONTACT_FIELDS], string>;
export type VisitorFieldError = { fieldId: string; message: string };

interface Props {
  fields: FormField[];
  contact: ContactValues;
  onContact: (key: keyof ContactValues, value: string) => void;
  countryCode: string;
  onCountryCode: (value: string) => void;
  countries: { code: string; label: string }[];
  answers: Record<string, string>;
  onAnswer: (id: string, value: string) => void;
  interestFieldId?: string;
  interests: string[];
  onInterests: (values: string[]) => void;
  interestOptions: string[];
  accentColor: string;
  contactHint?: string;
  fieldError?: VisitorFieldError | null;
}

const contactAutocomplete = {
  fullName: 'name', phone: 'tel-national', email: 'email', company: 'organization', position: 'organization-title',
};

export function missingRequiredField(fields: FormField[], contact: ContactValues, answers: Record<string, string>, interestFieldId: string | undefined, interests: string[]) {
  return fields.find((field) => {
    if (!field.required || field.type === 'consent' || field.type === 'hidden_campaign') return false;
    const key = CONTACT_FIELDS[field.id as keyof typeof CONTACT_FIELDS];
    const value = key ? contact[key] : field.id === interestFieldId ? interests.join(', ') : answers[field.id];
    return !value?.trim();
  });
}

/** Public pages and designer previews preserve the configured field order. */
export function VisitorFormFields({
  fields, contact, onContact, countryCode, onCountryCode, countries, answers, onAnswer,
  interestFieldId, interests, onInterests, interestOptions, accentColor, contactHint, fieldError,
}: Props) {
  const prefix = useId();
  const core: FormField[] = [];
  if (!fields.some((field) => field.id === 'fld_name')) core.push({ id: 'fld_name', label: 'Full name', type: 'short_text', required: true });
  if (!fields.some((field) => field.id === 'fld_phone')) core.push({ id: 'fld_phone', label: 'WhatsApp number', type: 'phone', required: false });

  const updatePhone = (value: string) => {
    const international = value.trimStart();
    const country = countries.find(({ code }) => international.startsWith(code));
    if (country) {
      onCountryCode(country.code);
      onContact('phone', international.slice(country.code.length).trimStart());
    } else {
      onContact('phone', value);
    }
  };

  return <>{[...core, ...fields].filter((field) => !['consent', 'hidden_campaign'].includes(field.type)).map((field) => {
    const id = `${prefix}-${field.id}`;
    const contactKey = CONTACT_FIELDS[field.id as keyof typeof CONTACT_FIELDS];
    const isInterest = field.id === interestFieldId;
    const isPhone = contactKey === 'phone';
    const isEmail = contactKey === 'email' || field.type === 'email';
    const value = contactKey ? contact[contactKey] : isInterest ? interests[0] || '' : answers[field.id] || '';
    const update = (next: string) => contactKey ? onContact(contactKey, next) : isInterest ? onInterests(next ? [next] : []) : onAnswer(field.id, next);
    const options = (isInterest ? field.options || interestOptions : field.options || []).filter(Boolean);
    const choices = field.type === 'yes_no' ? ['Yes', 'No'] : options;
    const multiple = field.type === 'checkboxes';
    const selected = isInterest ? interests : multiple ? value.split('\n').filter(Boolean) : value ? [value] : [];
    const error = fieldError?.fieldId === field.id ? fieldError.message : undefined;
    const hint = isPhone && contactHint ? contactHint : field.description;
    const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined;
    const label = <>{field.label}{!field.required && <> <span className="visitor-field-marker">Optional</span></>}</>;
    const help = <>
      {hint && <p id={`${id}-hint`} className="visitor-field-hint">{hint}</p>}
      {error && <p id={`${id}-error`} className="visitor-field-error">{error}</p>}
    </>;
    const controlProps = {
      id,
      'aria-invalid': error ? true : undefined,
      'aria-describedby': describedBy,
      required: field.required,
    };

    if (!isPhone && ['multiple_choice', 'checkboxes', 'yes_no'].includes(field.type)) {
      return (
        <fieldset key={field.id} data-field-id={field.id} className="visitor-field" tabIndex={error ? -1 : undefined}
          aria-describedby={describedBy} aria-invalid={error ? true : undefined}>
          <legend>{label}{field.required && <> <span className="visitor-field-marker">Required</span></>}</legend>
          {help}
          <div className="visitor-choices">
            {choices.map((option) => (
              <button type="button" key={option} aria-pressed={selected.includes(option)}
                aria-describedby={describedBy}
                onClick={() => {
                  const next = multiple
                    ? selected.includes(option) ? selected.filter((item) => item !== option) : [...selected, option]
                    : selected.includes(option) ? [] : [option];
                  if (isInterest) onInterests(next);
                  else onAnswer(field.id, next.join('\n'));
                }}
                style={selected.includes(option) ? {
                  backgroundColor: accentColor, borderColor: accentColor, color: getContrastInkColor(accentColor),
                } : undefined}>
                {option}
              </button>
            ))}
          </div>
        </fieldset>
      );
    }

    return (
      <div key={field.id} data-field-id={field.id} className="visitor-field">
        <label htmlFor={id}>{label}</label>
        {isPhone ? (
          <div className="visitor-phone-row">
            <select aria-label="Country calling code" autoComplete="tel-country-code" value={countryCode}
              onChange={(event) => onCountryCode(event.target.value)}>
              {countries.map(({ code, label }) => <option key={code} value={code}>{label}</option>)}
            </select>
            <input {...controlProps} type="tel" inputMode="tel" autoComplete="tel-national" value={value}
              onChange={(event) => updatePhone(event.target.value)} placeholder={field.placeholder || '712 345 678'} />
          </div>
        ) : field.type === 'long_text' ? (
          <textarea {...controlProps} rows={3} value={value} onChange={(event) => update(event.target.value)} placeholder={field.placeholder} />
        ) : field.type === 'dropdown' ? (
          <select {...controlProps} value={value} onChange={(event) => update(event.target.value)}>
            <option value="">{field.placeholder || 'Choose an answer'}</option>
            {choices.map((option) => <option key={option} value={option}>{option}</option>)}
          </select>
        ) : (
          <input {...controlProps} type={isEmail ? 'email' : field.type === 'phone' ? 'tel' : field.type === 'number' ? 'number' : field.type === 'date' ? 'date' : 'text'}
            autoComplete={contactKey ? contactAutocomplete[contactKey] : field.type === 'country' ? 'country-name' : undefined}
            autoCapitalize={isEmail ? 'none' : contactKey === 'fullName' ? 'words' : undefined} spellCheck={isEmail ? false : undefined}
            value={value} onChange={(event) => update(event.target.value)} placeholder={field.placeholder} />
        )}
        {help}
      </div>
    );
  })}</>;
}
