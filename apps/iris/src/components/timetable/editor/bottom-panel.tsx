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
  collapsed: boolean;
  onToggleCollapsed: () => void;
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

const MENU_ROW =
  'hover:bg-muted flex h-7 w-full items-center rounded-none px-2 text-left text-xs';

/** The editor's flat bottom panel: unplaced cards, verification, generation. */
export function BottomPanel({
  activeViolationKey,
  chips,
  collapsed,
  diagnostics,
  model,
  onChipClick,
  onChipPointerDown,
  onSelectViolation,
  onToggleCollapsed,
  selectedRequirementId,
  violations,
}: BottomPanelProps) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<'unplaced' | 'verification' | 'generation'>(
    'unplaced'
  );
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
      <div className="divide-border flex flex-col divide-y">
        {filtered.map((chip) => {
          const teacher = chip.noTeacher
            ? t('timetable.timetable.panel.noTeacher')
            : chip.teacherLabel;
          return (
            <button
              aria-pressed={selectedRequirementId === chip.requirementId}
              className={cn(
                'hover:bg-muted flex min-h-8 w-full min-w-0 items-center gap-2 border-l-2 px-2 py-1 text-left text-[11px]',
                selectedRequirementId === chip.requirementId
                  ? 'ring-primary ring-2 ring-inset'
                  : '',
                chip.noTeacher
                  ? 'bg-pink-100 text-pink-900 dark:bg-pink-950 dark:text-pink-100'
                  : 'bg-background'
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
              <span className="flex min-w-0 flex-1 items-baseline gap-1.5">
                <span className="shrink-0 font-semibold">
                  {chip.cohortLabel}
                </span>
                <span className="truncate">{chip.subjectLabel}</span>
                <span className="text-muted-foreground truncate">
                  {teacher}
                </span>
              </span>
              <span className="bg-muted shrink-0 px-1 font-mono text-[10px] leading-4 tabular-nums">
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
      className="bg-background relative flex h-full min-h-0 flex-col"
      data-unplace-zone=""
    >
      <div className="border-border flex h-8 shrink-0 items-center gap-1 border-b px-1">
        <div
          aria-label={t('timetable.timetable.panel.tabs')}
          className="flex h-full min-w-0 items-stretch"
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
                'h-full rounded-none border-b-2 px-2 text-[11px] font-medium whitespace-nowrap',
                tab === value
                  ? 'border-primary bg-muted text-foreground'
                  : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground border-transparent'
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
        <span className="text-muted-foreground ml-auto truncate text-[11px] font-medium tabular-nums">
          {headerCount}
        </span>
        {tab === 'unplaced' && filterActive ? (
          <IconButton
            className="h-6 w-6 rounded-none"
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
            className="h-6 w-6 rounded-none"
            label={t('timetable.timetable.panel.filter')}
            onClick={(event) => setMenu({ x: event.clientX, y: event.clientY })}
            size="icon-xs"
            variant="ghost"
          >
            <Filter />
          </IconButton>
        ) : null}
        <IconButton
          className="h-6 w-6 rounded-none"
          label={t(
            collapsed
              ? 'timetable.timetable.panel.expand'
              : 'timetable.timetable.panel.collapse'
          )}
          onClick={onToggleCollapsed}
          size="icon-xs"
          variant="ghost"
        >
          {collapsed ? <ChevronUp /> : <ChevronDown />}
        </IconButton>
      </div>

      {collapsed ? null : (
        <div className="min-h-0 flex-1 overflow-auto">{content}</div>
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
            className="bg-popover text-popover-foreground border-border absolute max-h-80 min-w-48 overflow-auto border p-1"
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
              className={MENU_ROW}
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
                className={MENU_ROW}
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
                  <div className="text-muted-foreground px-2 pt-2 pb-1 text-[10px] font-bold uppercase">
                    {t(`timetable.timetable.panel.filter.${group.kind}`)}
                  </div>
                  {group.values.map((option) => (
                    <button
                      className={MENU_ROW}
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
