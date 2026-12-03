import { permissions } from '@filcdev/api/permissions';
import { useSession } from '@filcdev/auth/client';
import { Button } from '@filcdev/ui/components/button';
import { Input } from '@filcdev/ui/components/input';
import {
  Select,
  SelectTrigger,
  SelectValue,
} from '@filcdev/ui/components/select';
import { Skeleton } from '@filcdev/ui/components/skeleton';
import { createFileRoute } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { TimetableImportDialog } from '@/components/admin/timetable-import-dialog';
import { ContractsPanel } from '@/components/timetable/lessons/contracts-panel';
import { DivisionManager } from '@/components/timetable/lessons/division-manager';
import {
  buildCells,
  defaultWeekId,
  selectedRequirementIds,
} from '@/components/timetable/lessons/helpers';
import { LessonDialog } from '@/components/timetable/lessons/lesson-dialog';
import {
  LessonGrid,
  LessonTopPanel,
} from '@/components/timetable/lessons/lesson-grid';
import { SplitDialog } from '@/components/timetable/lessons/split-dialog';
import { PermissionGuard } from '@/components/util/permission-guard';
import {
  lessonsSearchSchema,
  useCurriculumGrid,
  useCurriculumTeachers,
  useCurriculumWeeks,
  useDeleteLesson,
} from '@/hooks/timetable-curriculum';
import { useHasPermission } from '@/hooks/use-has-permission';
import { orpc, prefetch } from '@/utils/orpc';

export const Route = createFileRoute('/_private/admin/timetable/lessons')({
  validateSearch: lessonsSearchSchema,
  loaderDeps: ({ search }) => ({ year: search.year }),
  component: () => (
    <PermissionGuard permission={permissions.timetableEdit}>
      <LessonsPage />
    </PermissionGuard>
  ),
  loader: ({ context, deps }) =>
    Promise.all([
      prefetch(
        context.queryClient,
        orpc.timetable.curriculum.grid.queryOptions({
          input: deps.year === undefined ? {} : { schoolYear: deps.year },
        })
      ),
      prefetch(
        context.queryClient,
        orpc.timetable.teachers.getAll.queryOptions()
      ),
      prefetch(
        context.queryClient,
        orpc.timetable.settings.weeks.list.queryOptions()
      ),
    ]),
});

function LessonsPage() {
  const { t } = useTranslation();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const { data: session } = useSession();
  const canManageDivisions = useHasPermission(
    permissions.timetableSettings,
    session?.user?.permissions
  );
  const gridQuery = useCurriculumGrid(search.year);
  const teachersQuery = useCurriculumTeachers();
  const weeksQuery = useCurriculumWeeks();
  const deleteLesson = useDeleteLesson();
  const [selection, setSelection] = useState<Set<string>>(new Set());
  const [anchor, setAnchor] = useState<string | null>(null);
  const [weekChoice, setWeekChoice] = useState('');
  const [lesson, setLesson] = useState<{
    cellKey: string;
    requirementId: string | null;
  } | null>(null);
  const [splitId, setSplitId] = useState<string | null>(null);
  const [divisionsOpen, setDivisionsOpen] = useState(false);
  const [contractsOpen, setContractsOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importPaste, setImportPaste] = useState('');

  useEffect(() => {
    if (importOpen) {
      return;
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (
        !(event.ctrlKey || event.metaKey) ||
        event.key.toLowerCase() !== 'v'
      ) {
        return;
      }
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      event.preventDefault();
      navigator.clipboard
        .readText()
        .then((text) => {
          if (text.trim()) {
            setImportPaste(text);
          }
          setImportOpen(true);
        })
        .catch(() => setImportOpen(true));
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [importOpen]);

  const grid = gridQuery.data;
  const weeks = weeksQuery.data ?? [];
  const teachers = teachersQuery.data ?? [];
  const weekId = weekChoice || defaultWeekId(weeks);
  const cells = useMemo(() => (grid ? buildCells(grid) : new Map()), [grid]);

  if (gridQuery.isLoading && !grid) {
    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-8 w-56" />
        </div>
        <Skeleton className="h-11 w-full rounded-none" />
        <div className="space-y-px border-y p-1">
          {Array.from({ length: 10 }, (_, index) => `skeleton-${index}`).map(
            (key) => (
              <Skeleton className="h-9 w-full rounded-none" key={key} />
            )
          )}
        </div>
      </div>
    );
  }

  if (!grid) {
    return (
      <div className="space-y-3">
        <h1 className="text-base font-semibold tracking-tight">
          {t('timetable.lessons.title', 'Lesson grid')}
        </h1>
        <div className="border-destructive/30 bg-destructive/5 flex flex-wrap items-center justify-between gap-3 border-y p-3">
          <p className="text-destructive text-xs">
            {t(
              'timetable.lessons.loadError',
              'Could not load the lesson grid.'
            )}
          </p>
          <Button
            className="h-8 rounded-none"
            onClick={() => gridQuery.refetch()}
            size="sm"
            variant="outline"
          >
            {t('timetable.refresh')}
          </Button>
        </div>
      </div>
    );
  }

  const subjectFilter = search.subject?.trim().toLowerCase() ?? '';
  const classFilter = search.class?.trim().toLowerCase() ?? '';
  const subjects = grid.subjects.filter(
    (subject) =>
      !subjectFilter ||
      subject.name.toLowerCase().includes(subjectFilter) ||
      subject.short.toLowerCase().includes(subjectFilter)
  );
  const cohorts = grid.cohorts.filter(
    (cohort) =>
      !classFilter ||
      cohort.name.toLowerCase().includes(classFilter) ||
      cohort.short.toLowerCase().includes(classFilter)
  );
  const visibleGrid = { ...grid, cohorts, subjects };
  const years = [
    ...new Set([
      ...grid.cohorts.map((cohort) => cohort.schoolYear),
      grid.schoolYear,
    ]),
  ].sort((a, b) => b - a);

  const selectedLesson = lesson?.requirementId
    ? grid.requirements.find((item) => item.id === lesson.requirementId)
    : null;
  const splitRequirement = splitId
    ? (grid.requirements.find((item) => item.id === splitId) ?? null)
    : null;
  const [initialCohortId, initialSubjectId] = lesson?.cellKey.split(':') ?? [];

  const handleDelete = () => {
    for (const requirementId of selectedRequirementIds(cells, selection)) {
      deleteLesson.mutate({ id: requirementId });
    }
    setSelection(new Set());
    setAnchor(null);
  };

  return (
    <div className="space-y-3">
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-3 border-b">
        <div>
          <h1 className="text-base font-semibold tracking-tight">
            {t('timetable.lessons.title', 'Lesson grid')}
          </h1>
          <p className="text-muted-foreground text-xs">
            {t('timetable.lessons.subtitle')}
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <Button
            className="h-8 rounded-none"
            onClick={() => setContractsOpen((open) => !open)}
            size="sm"
            variant="outline"
          >
            {t('timetable.lessons.contracts', 'Contracts')}
          </Button>
          {canManageDivisions ? (
            <Button
              className="h-8 rounded-none"
              onClick={() => setDivisionsOpen(true)}
              size="sm"
              variant="outline"
            >
              {t('timetable.lessons.divisions', 'Divisions')}
            </Button>
          ) : null}
          <Button
            className="h-8 rounded-none"
            onClick={() => setLesson({ cellKey: '', requirementId: null })}
            size="sm"
          >
            <Plus className="size-4" />
            {t('timetable.lessons.new', 'New lesson')}
          </Button>
        </div>
      </div>

      <div className="border-border flex min-h-11 flex-wrap items-center gap-2 border-y px-2 py-1">
        <Select
          items={years.map((year) => ({
            label: String(year),
            value: String(year),
          }))}
          onValueChange={(value) => {
            if (!value) {
              return;
            }
            setSelection(new Set());
            void navigate({
              search: (previous) => ({ ...previous, year: Number(value) }),
            });
          }}
          value={String(search.year ?? grid.schoolYear)}
        >
          <SelectTrigger
            aria-label={t('timetable.lessons.schoolYear')}
            className="h-8 w-28 rounded-none"
            size="sm"
          >
            <SelectValue />
          </SelectTrigger>
        </Select>
        <Input
          aria-label={t('timetable.lessons.filterSubject', 'Subject')}
          className="h-8 w-40 rounded-none"
          onChange={(event) =>
            void navigate({
              search: (previous) => ({
                ...previous,
                subject: event.target.value || undefined,
              }),
            })
          }
          placeholder={t('timetable.lessons.filterSubject', 'Subject')}
          value={search.subject ?? ''}
        />
        <Input
          aria-label={t('timetable.lessons.filterClass', 'Class')}
          className="h-8 w-40 rounded-none"
          onChange={(event) =>
            void navigate({
              search: (previous) => ({
                ...previous,
                class: event.target.value || undefined,
              }),
            })
          }
          placeholder={t('timetable.lessons.filterClass', 'Class')}
          value={search.class ?? ''}
        />
        <Select
          items={weeks.map((week) => ({
            label: week.name,
            value: week.id,
          }))}
          onValueChange={(value) => value && setWeekChoice(value)}
          value={weekId}
        >
          <SelectTrigger
            aria-label={t('timetable.lessons.week', 'Week')}
            className="h-8 w-36 rounded-none"
            size="sm"
          >
            <SelectValue />
          </SelectTrigger>
        </Select>
        {subjectFilter || classFilter ? (
          <Button
            className="h-8 rounded-none"
            onClick={() =>
              void navigate({
                search: (previous) => ({
                  ...previous,
                  class: undefined,
                  subject: undefined,
                }),
              })
            }
            size="sm"
            variant="ghost"
          >
            {t('timetable.lessons.clearFilters')}
          </Button>
        ) : null}
        <span className="text-muted-foreground ml-auto text-[11px] tabular-nums">
          {cohorts.length}/{grid.cohorts.length}{' '}
          {t('timetable.lessons.classes', 'Classes')} · {subjects.length}{' '}
          {t('timetable.lessons.subject', 'Subject')}
        </span>
      </div>

      {grid.requirements.length === 0 && (
        <div className="border-border flex flex-col items-center gap-1 border-y px-4 py-8 text-center">
          <p className="text-sm font-medium">
            {t('timetable.baseImport.emptyYearTitle')}
          </p>
          <p className="text-muted-foreground max-w-md text-xs">
            {t('timetable.baseImport.emptyYearDescription')}
          </p>
          {canManageDivisions ? (
            <Button
              className="mt-2 h-8 rounded-none"
              onClick={() => setImportOpen(true)}
              size="sm"
              variant="outline"
            >
              {t('timetable.baseImport.emptyYearAction')}
            </Button>
          ) : null}
        </div>
      )}
      {grid.requirements.length > 0 && contractsOpen && (
        <ContractsPanel
          grid={grid}
          initialTeacherId={search.teacher}
          onOpenLesson={(requirementId) =>
            setLesson({ cellKey: '', requirementId })
          }
          teachers={teachers}
          weeks={weeks}
        />
      )}
      {grid.requirements.length > 0 &&
        !contractsOpen &&
        (cohorts.length === 0 || subjects.length === 0) && (
          <div className="border-border flex flex-col items-center gap-1 border-y px-4 py-8 text-center">
            <p className="text-sm font-medium">
              {t('timetable.lessons.noMatchesTitle')}
            </p>
            <p className="text-muted-foreground max-w-md text-xs">
              {t('timetable.lessons.noMatchesDescription')}
            </p>
            <Button
              className="mt-2 h-8 rounded-none"
              onClick={() =>
                void navigate({
                  search: (previous) => ({
                    ...previous,
                    class: undefined,
                    subject: undefined,
                  }),
                })
              }
              size="sm"
              variant="outline"
            >
              {t('timetable.lessons.clearFilters')}
            </Button>
          </div>
        )}
      {grid.requirements.length > 0 &&
        !contractsOpen &&
        cohorts.length > 0 &&
        subjects.length > 0 && (
          <>
            <LessonTopPanel
              cells={cells}
              grid={visibleGrid}
              onDelete={handleDelete}
              onOpenLesson={(requirementId, cellKey) =>
                setLesson({ cellKey, requirementId })
              }
              onOpenSplit={setSplitId}
              selection={selection}
              teachers={teachers}
            />
            <LessonGrid
              anchor={anchor}
              cells={cells}
              grid={visibleGrid}
              onAnchorChange={setAnchor}
              onDelete={handleDelete}
              onOpenLesson={(requirementId, cellKey) =>
                setLesson({ cellKey, requirementId })
              }
              onOpenSplit={setSplitId}
              onSelectionChange={setSelection}
              selection={selection}
              teachers={teachers}
              weekId={weekId}
              weeks={weeks}
            />
          </>
        )}

      {lesson ? (
        <LessonDialog
          grid={grid}
          initialCohortId={initialCohortId}
          initialSubjectId={initialSubjectId}
          key={`${lesson.requirementId ?? 'new'}:${lesson.cellKey}`}
          onOpenChange={(open) => {
            if (!open) {
              setLesson(null);
            }
          }}
          open
          requirement={selectedLesson}
          teachers={teachers}
          weekId={weekId}
          weeks={weeks}
        />
      ) : null}

      <SplitDialog
        onOpenChange={(open) => {
          if (!open) {
            setSplitId(null);
          }
        }}
        onOpenManager={() => setDivisionsOpen(true)}
        open={!!splitRequirement}
        requirement={splitRequirement}
      />

      <DivisionManager
        cohorts={grid.cohorts}
        initialCohortId={splitRequirement?.cohortIds[0]}
        key={divisionsOpen ? 'open' : 'closed'}
        onOpenChange={setDivisionsOpen}
        open={divisionsOpen}
      />

      {importOpen ? (
        <TimetableImportDialog
          initialPaste={importPaste}
          onOpenChange={(open) => {
            setImportOpen(open);
            if (!open) {
              setImportPaste('');
            }
          }}
          open
        />
      ) : null}
    </div>
  );
}
