import { useId } from 'react';
import type { FormField } from '../types/expolead';
import { Select } from './ui/Primitives';

export const CONTACT_FIELDS = { fld_name:'fullName', fld_phone:'phone', fld_email:'email', fld_company:'company', fld_title:'position' } as const;
type ContactValues = Record<typeof CONTACT_FIELDS[keyof typeof CONTACT_FIELDS], string>;
interface Props {
  fields:FormField[]; contact:ContactValues; onContact:(key:keyof ContactValues,value:string)=>void;
  countryCode:string; onCountryCode:(value:string)=>void; countries:{code:string;label:string}[];
  answers:Record<string,string>; onAnswer:(id:string,value:string)=>void;
  interestFieldId?:string; interests:string[]; onInterests:(values:string[])=>void; interestOptions:string[]; accentColor:string;
}
const inputClass = 'w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 text-slate-900 bg-white text-base';

export function missingRequiredField(fields:FormField[], contact:ContactValues, answers:Record<string,string>, interestFieldId:string|undefined, interests:string[]) {
  return fields.find(field => {
    if (!field.required || field.type === 'consent' || field.type === 'hidden_campaign') return false;
    const key = CONTACT_FIELDS[field.id as keyof typeof CONTACT_FIELDS];
    const value = key ? contact[key] : field.id === interestFieldId ? interests.join(', ') : answers[field.id];
    return !value?.trim();
  });
}

/** The public page and designer render the same ordered field configuration. */
export function VisitorFormFields({fields,contact,onContact,countryCode,onCountryCode,countries,answers,onAnswer,interestFieldId,interests,onInterests,interestOptions,accentColor}:Props) {
  const prefix = useId();
  const core:FormField[] = [];
  if (!fields.some(field=>field.id === 'fld_name')) core.push({id:'fld_name',label:'Full name',type:'short_text',required:true});
  if (!fields.some(field=>field.id === 'fld_phone')) core.push({id:'fld_phone',label:'WhatsApp number',type:'phone',required:false});
  return <>{[...core,...fields].filter(field=>!['consent','hidden_campaign'].includes(field.type)).map(field=>{
    const id = `${prefix}-${field.id}`;
    const contactKey = CONTACT_FIELDS[field.id as keyof typeof CONTACT_FIELDS];
    const isInterest = field.id === interestFieldId;
    const value = contactKey ? contact[contactKey] : isInterest ? interests[0] || '' : answers[field.id] || '';
    const update = (next:string) => contactKey ? onContact(contactKey,next) : isInterest ? onInterests(next ? [next] : []) : onAnswer(field.id,next);
    const options = (isInterest ? field.options || interestOptions : field.options || []).filter(Boolean);
    const choices = field.type === 'yes_no' ? ['Yes','No'] : options;
    const multiple = field.type === 'checkboxes';
    const selected = isInterest ? interests : multiple ? value.split('\n').filter(Boolean) : value ? [value] : [];
    return <div key={field.id} data-field-id={field.id}>
      <label htmlFor={id} className="block text-xs font-medium mb-1">{field.label}{field.required ? ' *' : ''}</label>
      {field.description && <p className="text-xs opacity-70 mb-2">{field.description}</p>}
      {field.id === 'fld_phone' ? <div className="flex gap-2"><Select ariaLabel="Country code" value={countryCode} onChange={onCountryCode} variant="light" size="md" className="w-[114px] shrink-0" options={countries.map(country=>({value:country.code,label:country.label}))} /><input id={id} type="tel" required={field.required} value={value} onChange={event=>update(event.target.value)} placeholder={field.placeholder || '712 345 678'} className={`${inputClass} flex-1 min-w-0`} /></div>
      : field.type === 'long_text' ? <textarea id={id} required={field.required} rows={3} value={value} onChange={event=>update(event.target.value)} placeholder={field.placeholder} className={inputClass} />
      : field.type === 'dropdown' ? <Select ariaLabel={field.label} value={value} variant="light" onChange={update} options={[{value:'',label:field.placeholder || 'Choose an answer'},...choices.map(option=>({value:option,label:option}))]} />
      : ['multiple_choice','checkboxes','yes_no'].includes(field.type) ? <div role="group" aria-label={field.label} className="flex flex-wrap gap-2">{choices.map(option=><button type="button" key={option} aria-pressed={selected.includes(option)} onClick={()=>{
        const next = multiple ? selected.includes(option) ? selected.filter(item=>item !== option) : [...selected,option] : selected.includes(option) ? [] : [option];
        if (isInterest) onInterests(next); else onAnswer(field.id,next.join('\n'));
      }} className="min-h-[40px] px-3 py-1.5 rounded-lg border text-xs font-medium" style={selected.includes(option) ? {backgroundColor:accentColor,borderColor:accentColor,color:'#FFFFFF'} : {borderColor:'rgba(148,163,184,.45)'}}>{option}</button>)}</div>
      : <input id={id} type={field.type === 'email' ? 'email' : field.type === 'phone' ? 'tel' : field.type === 'number' ? 'number' : field.type === 'date' ? 'date' : 'text'} required={field.required} value={value} onChange={event=>update(event.target.value)} placeholder={field.placeholder || 'Your answer'} className={inputClass} />}
    </div>;
  })}</>;
}
