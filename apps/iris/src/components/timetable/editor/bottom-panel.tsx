import type { TimetableModel, Violation } from '@filcdev/timetable';
import { cn } from '@filcdev/ui/lib/utils';
import { ChevronDown, ChevronUp, Filter, X } from 'lucide-react';
import { type ReactNode, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { IconButton } from '../icon-button';
import type { UnplacedBlock } from './editor-store';
import { VerificationList } from './verification-list';

type FilterKind = 'all' | 'class' | 'teacher' | 'subject' | 'room';
type OnlyFilter = 'all' | 'double' | 'single' | 'noTeacher';

type Filter = {
  kind: FilterKind;
  value: string;
  only: OnlyFilter;
};

type BottomPanelProps = {
  model: TimetableModel;
  chips: UnplacedBlock[];
  onChipClick: (chip: UnplacedBlock) => void;
  onChipPointerDown: (event: React.PointerEvent, chip: UnplacedBlock) => void;
  selectedRequirementId: string | null;
  violations: readonly Violation[];
  diagnostics: readonly Violation[];
  activeViolationKey: string | null;
  onSelectViolation: (
    selection: { key: string; placementIds: string[] } | null
  ) => void;
};

const EMPTY_FILTER: Filter = { kind: 'all', only: 'all', value: '' };

const KEYS: Record<Exclude<FilterKind, 'all'>, keyof UnplacedBlock> = {
  class: 'cohortIds',
  room: 'classroomIds',
  subject: 'subjectId',
  teacher: 'teacherIds',
};

export function matches(chip: UnplacedBlock, filter: Filter): boolean {
  if (filter.only === 'double' && chip.blockLength !== 2) {
    return false;
  }
  if (filter.only === 'single' && chip.blockLength !== 1) {
    return false;
  }
  if (filter.only === 'noTeacher' && !chip.noTeacher) {
    return false;
  }
  if (filter.kind === 'all') {
    return true;
  }
  const values = chip[KEYS[filter.kind]] as readonly string[];
  return values.includes(filter.value);
}

function labelOf(
  model: TimetableModel,
  kind: Exclude<FilterKind, 'all'>,
  value: string
): string {
  if (kind === 'class') {
    return (
      model.cohorts.get(value)?.short || model.cohorts.get(value)?.name || value
    );
  }
  if (kind === 'teacher') {
    return model.teachers.get(value)?.short || value;
  }
  if (kind === 'subject') {
    return (
      model.subjects.get(value)?.short ||
      model.subjects.get(value)?.name ||
      value
    );
  }
  return (
    model.classrooms.get(value)?.short ||
    model.classrooms.get(value)?.name ||
    value
  );
}

/** The editor's bottom panel; W2.3 owns the unplaced tab (`editor.md` §2.9). */
export function BottomPanel({
  activeViolationKey,
  chips,
  diagnostics,
  model,
  onChipClick,
  onChipPointerDown,
  onSelectViolation,
  selectedRequirementId,
  violations,
}: BottomPanelProps) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<'unplaced' | 'verification' | 'generation'>(
    'unplaced'
  );
  const [collapsed, setCollapsed] = useState(false);
  const [filter, setFilter] = useState<Filter>(EMPTY_FILTER);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);

  const filtered = useMemo(
    () => chips.filter((chip) => matches(chip, filter)),
    [chips, filter]
  );
  const totalPeriods = chips.reduce((sum, chip) => sum + chip.blockLength, 0);
  const filterActive =
    filter.kind !== 'all' || filter.only !== 'all' || filter.value !== '';
  let headerCount: ReactNode = null;
  if (tab === 'unplaced') {
    headerCount = t('timetable.timetable.panel.unplacedTotal', {
      count: totalPeriods,
    });
  } else if (tab === 'verification') {
    headerCount = t('timetable.timetable.panel.verificationTotal', {
      hard: violations.filter((violation) => violation.severity === 'hard')
        .length,
      soft: violations.filter((violation) => violation.severity === 'soft')
        .length,
    });
  }

  const options = useMemo(() => {
    const groups: Record<Exclude<FilterKind, 'all'>, Set<string>> = {
      class: new Set(),
      room: new Set(),
      subject: new Set(),
      teacher: new Set(),
    };
    for (const chip of chips) {
      for (const id of chip.cohortIds) {
        groups.class.add(id);
      }
      for (const id of chip.teacherIds) {
        groups.teacher.add(id);
      }
      for (const id of chip.classroomIds) {
        groups.room.add(id);
      }
      groups.subject.add(chip.subjectId);
    }
    return (Object.keys(groups) as (keyof typeof groups)[]).map((kind) => ({
      kind,
      values: [...groups[kind]]
        .map((value) => ({ label: labelOf(model, kind, value), value }))
        .sort((a, b) =>
          a.label.localeCompare(b.label, undefined, { numeric: true })
        ),
    }));
  }, [chips, model]);

  let content: ReactNode;
  if (tab === 'verification') {
    content = (
      <VerificationList
        activeKey={activeViolationKey}
        diagnostics={diagnostics}
        onSelect={onSelectViolation}
        violations={violations}
      />
    );
  } else if (tab === 'generation') {
    content = (
      <p className="text-muted-foreground p-3 text-xs">
        {t('timetable.timetable.panel.generationEmpty')}
      </p>
    );
  } else if (filtered.length === 0) {
    content = (
      <p className="text-muted-foreground p-3 text-xs">
        {chips.length === 0
          ? t('timetable.timetable.panel.allPlaced')
          : t('timetable.timetable.panel.noFilterMatch')}
      </p>
    );
  } else {
    content = (
      <div className="flex flex-wrap gap-2">
        {filtered.map((chip) => {
          const teacher = chip.noTeacher
            ? t('timetable.timetable.panel.noTeacher')
            : chip.teacherLabel;
          return (
            <button
              aria-pressed={selectedRequirementId === chip.requirementId}
              className={cn(
                'flex max-w-full min-w-0 items-start gap-2 rounded-md border border-l-4 py-1.5 pr-2 pl-2.5 text-left text-xs shadow-sm',
                selectedRequirementId === chip.requirementId
                  ? 'ring-primary ring-2'
                  : '',
                chip.noTeacher
                  ? 'bg-pink-100 text-pink-900 dark:bg-pink-950 dark:text-pink-100'
                  : 'bg-background hover:bg-muted'
              )}
              key={chip.id}
              onClick={() => onChipClick(chip)}
              onContextMenu={(event) => {
                event.preventDefault();
                setMenu({ x: event.clientX, y: event.clientY });
              }}
              onPointerDown={(event) => onChipPointerDown(event, chip)}
              style={{ borderLeftColor: chip.color }}
              title={`${chip.cohortLabel} · ${chip.subjectLabel} · ${chip.blockLength}`}
              type="button"
            >
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="flex min-w-0 items-baseline gap-1.5">
                  <span className="shrink-0 font-semibold">
                    {chip.cohortLabel}
                  </span>
                  <span className="truncate">{chip.subjectLabel}</span>
                </span>
                <span
                  className={cn(
                    'truncate text-[11px]',
                    chip.noTeacher
                      ? 'text-pink-800/80 dark:text-pink-100/80'
                      : 'text-muted-foreground'
                  )}
                >
                  {teacher}
                </span>
              </span>
              <span className="bg-muted text-foreground mt-0.5 shrink-0 rounded px-1.5 font-mono text-[11px] leading-4 tabular-nums">
                {chip.blockLength}
              </span>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <section
      className="bg-card relative flex shrink-0 flex-col rounded-md border"
      data-unplace-zone=""
    >
      <div className="flex items-center gap-2 border-b px-3 py-1.5">
        <div
          aria-label={t('timetable.timetable.panel.tabs')}
          className="flex min-w-0 items-center gap-1"
          role="tablist"
        >
          {(
            [
              ['unplaced', 'timetable.timetable.panel.unplaced'],
              ['verification', 'timetable.timetable.panel.verification'],
              ['generation', 'timetable.timetable.panel.generation'],
            ] as const
          ).map(([value, key]) => (
            <button
              aria-selected={tab === value}
              className={cn(
                'rounded-full px-3 py-1 text-xs font-medium',
                tab === value
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:bg-muted'
              )}
              key={value}
              onClick={() => setTab(value)}
              role="tab"
              type="button"
            >
              {t(key)}
            </button>
          ))}
        </div>
        <span className="text-muted-foreground ml-auto text-xs font-medium whitespace-nowrap tabular-nums">
          {headerCount}
        </span>
        {tab === 'unplaced' && filterActive ? (
          <IconButton
            label={t('timetable.timetable.panel.clearFilter')}
            onClick={() => setFilter(EMPTY_FILTER)}
            size="icon-xs"
            variant="ghost"
          >
            <X />
          </IconButton>
        ) : null}
        {tab === 'unplaced' ? (
          <IconButton
            label={t('timetable.timetable.panel.filter')}
            onClick={(event) => setMenu({ x: event.clientX, y: event.clientY })}
            size="icon-xs"
            variant="ghost"
          >
            <Filter />
          </IconButton>
        ) : null}
        <IconButton
          label={t(
            collapsed
              ? 'timetable.timetable.panel.expand'
              : 'timetable.timetable.panel.collapse'
          )}
          onClick={() => setCollapsed((value) => !value)}
          size="icon-xs"
          variant="ghost"
        >
          {collapsed ? <ChevronUp /> : <ChevronDown />}
        </IconButton>
      </div>

      {collapsed ? null : (
        <div className="max-h-48 min-h-32 overflow-auto p-3">{content}</div>
      )}

      {menu ? (
        <div className="fixed inset-0 z-40">
          <button
            aria-label={t('timetable.timetable.panel.closeMenu')}
            className="absolute inset-0 cursor-default"
            onClick={() => setMenu(null)}
            type="button"
          />
          <div
            aria-label={t('timetable.timetable.panel.filter')}
            className="bg-popover text-popover-foreground ring-foreground/5 absolute max-h-80 min-w-48 overflow-auto rounded-xl p-1 shadow-2xl ring-1"
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                setMenu(null);
              }
            }}
            role="menu"
            style={{ left: menu.x, top: menu.y }}
            tabIndex={-1}
          >
            <button
              className="hover:bg-accent flex w-full rounded-lg px-3 py-2 text-left text-sm"
              onClick={() => {
                setFilter(EMPTY_FILTER);
                setMenu(null);
              }}
              type="button"
            >
              {t('timetable.timetable.panel.filterAll')}
            </button>
            {(
              [
                ['double', 'timetable.timetable.panel.onlyDouble'],
                ['single', 'timetable.timetable.panel.onlySingle'],
                ['noTeacher', 'timetable.timetable.panel.onlyNoTeacher'],
              ] as const
            ).map(([only, key]) => (
              <button
                className="hover:bg-accent flex w-full rounded-lg px-3 py-2 text-left text-sm"
                key={only}
                onClick={() => {
                  setFilter({ ...EMPTY_FILTER, only });
                  setMenu(null);
                }}
                type="button"
              >
                {t(key)}
              </button>
            ))}
            {options.map((group) =>
              group.values.length === 0 ? null : (
                <div key={group.kind}>
                  <div className="text-muted-foreground px-3 pt-2 pb-1 text-[10px] font-bold uppercase">
                    {t(`timetable.timetable.panel.filter.${group.kind}`)}
                  </div>
                  {group.values.map((option) => (
                    <button
                      className="hover:bg-accent flex w-full rounded-lg px-3 py-1.5 text-left text-sm"
                      key={`${group.kind}:${option.value}`}
                      onClick={() => {
                        setFilter({
                          kind: group.kind,
                          only: 'all',
                          value: option.value,
                        });
                        setMenu(null);
                      }}
                      type="button"
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              )
            )}
          </div>
        </div>
      ) : null}
    </section>
  );
}
