import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { Lead } from '../types/expolead';
import { Search, X } from './ui/icons';

const maxSuggestions = 8;
const searchable = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase();
const leadLabel = (lead: Lead) => lead.company ? `${lead.fullName} · ${lead.company}` : lead.fullName;

export function LeadMeetingPicker({ leads, selected, onSelect, disabled }: {
  leads: Lead[];
  selected: Lead | undefined;
  onSelect: (leadId: string) => void;
  disabled: boolean;
}) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const activeOption = useRef<HTMLLIElement>(null);
  const inputId = useId();
  const listId = useId();
  const terms = searchable(query.trim()).split(/\s+/).filter(Boolean);
  const matches = leads.filter((lead) => {
    const text = searchable(leadLabel(lead));
    return terms.every((term) => text.includes(term));
  });
  const suggestions = matches.slice(0, maxSuggestions);
  const expanded = !disabled && open;

  useLayoutEffect(() => {
    if (expanded && active >= 0) activeOption.current?.scrollIntoView({ block: 'nearest' });
  }, [expanded, active]);

  const choose = (lead: Lead) => {
    onSelect(lead.id);
    setQuery('');
    setOpen(false);
    setActive(-1);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape' && expanded) {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      setActive(-1);
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
      const last = suggestions.length - 1;
      if (last >= 0) setActive((current) => event.key === 'ArrowDown'
        ? (current >= last ? 0 : current + 1)
        : (current <= 0 ? last : current - 1));
    } else if (event.key === 'Enter' && expanded) {
      event.preventDefault();
      if (suggestions[active]) choose(suggestions[active]);
    }
  };

  return (
    <div className="meeting-lead-picker">
      <label htmlFor={inputId}>Lead</label>
      <div className="meeting-lead-search">
        <Search className="w-4 h-4" aria-hidden="true" />
        <input id={inputId} ref={inputRef} type="text" role="combobox" aria-label="Search leads" aria-autocomplete="list" aria-controls={expanded ? listId : undefined} aria-expanded={expanded}
          aria-activedescendant={expanded && suggestions[active] ? `${listId}-${active}` : undefined}
          data-dialog-initial-focus autoComplete="off" placeholder="Search by name or company" disabled={disabled} value={selected ? leadLabel(selected) : query}
          onFocus={() => { if (!selected && query.trim()) setOpen(true); }}
          onBlur={() => { setOpen(false); setActive(-1); }}
          onChange={(event) => { setQuery(event.target.value); onSelect(''); setOpen(true); setActive(-1); }}
          onKeyDown={onKeyDown}
        />
        {selected && <button type="button" aria-label="Clear selected lead" disabled={disabled} onClick={() => {
          onSelect('');
          setQuery('');
          setOpen(false);
          inputRef.current?.focus();
        }}><X className="w-4 h-4" aria-hidden="true" /></button>}
      </div>
      {expanded && <div className="meeting-lead-suggestions">
        <ul id={listId} role="listbox" aria-label="Matching leads">
          {suggestions.map((lead, index) => (
            <li key={lead.id} ref={active === index ? activeOption : undefined} id={`${listId}-${index}`} role="option" aria-selected={active === index}
              onMouseDown={(event) => event.preventDefault()} onClick={() => choose(lead)}>
              <strong>{lead.fullName}</strong>{lead.company && <span>{lead.company}</span>}
            </li>
          ))}
        </ul>
        {matches.length === 0 && <p role="status">No leads match that name or company.</p>}
        {matches.length > maxSuggestions && <p>Showing {maxSuggestions} of {matches.length}. Keep typing to narrow the list.</p>}
      </div>}
    </div>
  );
}
