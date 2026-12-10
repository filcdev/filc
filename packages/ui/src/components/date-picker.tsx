import { Calendar as CalendarIcon } from 'lucide-react';
import type { ComponentProps } from 'react';
import type { Matcher } from 'react-day-picker';

import { cn } from '../lib/utils';
import { Button } from './button';
import { Calendar } from './calendar';
import { Popover, PopoverContent, PopoverTrigger } from './popover';

type DatePickerProps = {
  date?: Date;
  disabledDays?: Matcher | Matcher[];
  onDateChange?: (date: Date | undefined) => void;
  placeholder?: string;
  disabled?: boolean;
  /** Visible heading rendered at the top of the calendar popover. */
  title?: string;
  /** BCP-47 tag used for the month names and the trigger label, e.g. `hu-HU`. */
  locale: string;
  /** Optional day-picker locale; defaults to a bare `{ code: locale }`. */
  calendarLocale?: ComponentProps<typeof Calendar>['locale'];
  /** Optional day-picker formatters, e.g. the app's own weekday labels. */
  formatters?: ComponentProps<typeof Calendar>['formatters'];
  /** Accessible name for the trigger, when its visible text is just a date. */
  ariaLabel?: string;
};

function toLocalNoon(date: Date) {
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    12,
    0,
    0,
    0
  );
}

export function DatePicker({
  date,
  disabledDays,
  onDateChange,
  placeholder = 'Pick a date',
  disabled = false,
  title,
  locale,
  calendarLocale,
  formatters,
  ariaLabel,
}: DatePickerProps) {
  const dayPickerLocale =
    calendarLocale ??
    ({ code: locale } as ComponentProps<typeof Calendar>['locale']);

  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            aria-label={ariaLabel}
            className={cn(
              'w-full min-w-0 justify-start text-left font-normal',
              !date && 'text-muted-foreground'
            )}
            disabled={disabled}
            translate="no"
            variant={'outline'}
          >
            <CalendarIcon className="shrink-0" />
            {date ? (
              <span className="truncate">
                {new Intl.DateTimeFormat(locale, {
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                }).format(date)}
              </span>
            ) : (
              <span className="truncate">{placeholder}</span>
            )}
          </Button>
        }
      />
      <PopoverContent
        align="start"
        className="w-auto max-w-[calc(100vw-2rem)] p-0"
        translate="no"
      >
        {title ? (
          <div className="border-b px-3 pt-3 pb-2 text-sm font-medium">
            {title}
          </div>
        ) : null}
        <Calendar
          autoFocus
          disabled={disabledDays}
          formatters={formatters}
          locale={dayPickerLocale}
          mode="single"
          onSelect={(selectedDate) => {
            onDateChange?.(
              selectedDate ? toLocalNoon(selectedDate) : undefined
            );
          }}
          required={false}
          selected={date}
          weekStartsOn={1}
        />
      </PopoverContent>
    </Popover>
  );
}
