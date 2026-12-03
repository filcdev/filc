import { Checkbox } from '@filcdev/ui/components/checkbox';
import { Input } from '@filcdev/ui/components/input';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

type MultiSelectOption = {
  label: string;
  value: string;
};

type MultiSelectProps = {
  emptyMessage: string;
  onChange: (value: string[]) => void;
  options: MultiSelectOption[];
  value: string[];
};

/** Flat filtered checkbox list used for cohorts, groups and rooms. */
export function MultiSelect({
  emptyMessage,
  onChange,
  options,
  value,
}: MultiSelectProps) {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const term = search.trim().toLowerCase();
  const filtered = term
    ? options.filter((option) => option.label.toLowerCase().includes(term))
    : options;

  return (
    <div className="border-border border">
      <Input
        className="h-7 rounded-none border-0 border-b text-xs"
        onChange={(event) => setSearch(event.target.value)}
        placeholder={t('search')}
        value={search}
      />
      <div className="max-h-32 overflow-y-auto p-1">
        {filtered.length === 0 ? (
          <p className="text-muted-foreground px-1 py-2 text-xs">
            {emptyMessage}
          </p>
        ) : (
          filtered.map((option) => (
            <label
              className="hover:bg-muted flex cursor-pointer items-center gap-2 px-1 py-0.5 text-xs"
              key={option.value}
            >
              <Checkbox
                checked={value.includes(option.value)}
                onCheckedChange={(checked) =>
                  onChange(
                    checked === true
                      ? [...value, option.value]
                      : value.filter((id) => id !== option.value)
                  )
                }
              />
              <span className="truncate">{option.label}</span>
            </label>
          ))
        )}
      </div>
    </div>
  );
}
