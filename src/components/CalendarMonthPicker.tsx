import { useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Calendar } from './ui/icons';
import { Modal } from './ui/Primitives';

const monthNames = Array.from({ length: 12 }, (_, month) =>
  new Intl.DateTimeFormat(undefined, { month: 'short' }).format(new Date(2024, month, 1)));

export function CalendarMonthPicker({ year, month, onPick }: { year: number; month: number; onPick: (year: number, month: number) => void }) {
  const [open, setOpen] = useState(false);
  const [yearText, setYearText] = useState(String(year));
  const trigger = useRef<HTMLButtonElement>(null);
  const pickedYear = Number(yearText);
  const validYear = Number.isInteger(pickedYear) && pickedYear >= 1 && pickedYear <= 9999;

  const close = () => {
    setOpen(false);
    trigger.current?.focus();
  };

  return (
    <>
      <button ref={trigger} type="button" className="reference-button calendar-choose-month" aria-haspopup="dialog" onClick={() => {
        setYearText(String(year));
        setOpen(true);
      }}>
        <Calendar className="w-4 h-4" aria-hidden="true" /> Choose month
      </button>
      <Modal open={open} onClose={close} title="Choose month" maxWidth="max-w-sm">
        <div className="calendar-month-picker" onKeyDown={(event) => {
          if (event.key === 'Escape') { event.stopPropagation(); close(); }
        }}>
          <div className="calendar-month-year">
            <button type="button" className="reference-button" aria-label="Previous year" disabled={!validYear || pickedYear === 1} onClick={() => setYearText(String(pickedYear - 1))}>
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            </button>
            <label>Year<input type="number" autoFocus min={1} max={9999} value={yearText} onChange={(event) => setYearText(event.target.value)} /></label>
            <button type="button" className="reference-button" aria-label="Next year" disabled={!validYear || pickedYear === 9999} onClick={() => setYearText(String(pickedYear + 1))}>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
          <div className="calendar-month-options" role="group" aria-label="Months">
            {monthNames.map((name, index) => (
              <button type="button" key={index} disabled={!validYear} aria-pressed={pickedYear === year && month === index} onClick={() => {
                onPick(pickedYear, index);
                close();
              }}>{name}</button>
            ))}
          </div>
        </div>
      </Modal>
    </>
  );
}
