import { CONSTRAINT_KINDS, type Violation } from '@filcdev/timetable';
import { cn } from '@filcdev/ui/lib/utils';
import { AlertTriangle, Info, Settings } from 'lucide-react';
import { useTranslation } from 'react-i18next';

const EXAMPLE_LIMIT = 50;
const CONSTRAINT_KIND_SET = new Set<string>(CONSTRAINT_KINDS);

export type ViolationGroup = {
  key: string;
  code: string;
  severity: Violation['severity'];
  count: number;
  examples: Violation[];
  placementIds: string[];
};

type VerificationSelection = {
  key: string;
  placementIds: string[];
};

type VerificationListProps = {
  violations: readonly Violation[];
  diagnostics: readonly Violation[];
  activeKey: string | null;
  onSelect: (selection: VerificationSelection | null) => void;
};

type Translate = ReturnType<typeof useTranslation>['t'];

const SEVERITY_ORDER: Record<Violation['severity'], number> = {
  hard: 0,
  info: 1,
  soft: 2,
};

/** The violations a card's Info dialog lists: only the ones naming it. */
export function violationsForPlacement(
  violations: readonly Violation[],
  placementId: string
): Violation[] {
  return violations.filter((violation) =>
    violation.placementIds.includes(placementId)
  );
}

/** One row per severity + code; the first 50 examples carry the message. */
export function groupViolations(
  violations: readonly Violation[]
): ViolationGroup[] {
  const groups = new Map<string, ViolationGroup>();
  for (const violation of violations) {
    const key = `${violation.severity}:${violation.code}`;
    let group = groups.get(key);
    if (!group) {
      group = {
        code: violation.code,
        count: 0,
        examples: [],
        key,
        placementIds: [],
        severity: violation.severity,
      };
      groups.set(key, group);
    }
    group.count += 1;
    if (group.examples.length < EXAMPLE_LIMIT) {
      group.examples.push(violation);
    }
    for (const placementId of violation.placementIds) {
      if (!group.placementIds.includes(placementId)) {
        group.placementIds.push(placementId);
      }
    }
  }
  return [...groups.values()].sort(
    (a, b) =>
      SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] ||
      a.code.localeCompare(b.code)
  );
}

/** The human sentence for a violation: `timetable.violation.<code>` + params. */
export function violationMessage(t: Translate, violation: Violation): string {
  const params: Record<string, string | number> = { ...violation.params };
  const reason = params.reason;
  if (typeof reason === 'string') {
    const reasonKey = `timetable.violation.reason.${reason}`;
    params.reason = t(reasonKey) === reasonKey ? reason : t(reasonKey);
  }
  const key = `timetable.violation.${violation.code}`;
  const message = t(key, params);
  return message === key
    ? t('timetable.violation.constraint', { code: violation.code })
    : message;
}

/** Where the row's `Beállítások` link goes. */
export function settingsHref(violation: Violation): string {
  if (violation.code.startsWith('timeOff.')) {
    const params = new URLSearchParams();
    const scope = violation.params.scope;
    const scopeId = violation.params.scopeId;
    if (typeof scope === 'string') {
      params.set('scope', scope);
    }
    if (typeof scopeId === 'string') {
      params.set('scopeId', scopeId);
    }
    const query = params.toString();
    return `/admin/timetable/time-off${query ? `?${query}` : ''}`;
  }
  if (
    violation.constraintId !== null ||
    CONSTRAINT_KIND_SET.has(violation.code)
  ) {
    const params = new URLSearchParams({ kind: violation.code });
    if (violation.constraintId) {
      params.set('id', violation.constraintId);
    }
    return `/admin/timetable/relations?${params.toString()}`;
  }
  return '/admin/timetable/lessons';
}

function severityTone(severity: Violation['severity']): string {
  if (severity === 'hard') {
    return 'text-destructive';
  }
  if (severity === 'soft') {
    return 'text-amber-600';
  }
  return 'text-muted-foreground';
}

function GroupRow({
  active,
  group,
  onSelect,
}: {
  active: boolean;
  group: ViolationGroup;
  onSelect: () => void;
}) {
  const { t } = useTranslation();
  const example = group.examples[0];
  const message = example
    ? violationMessage(t, example)
    : t('timetable.violation.constraint', { code: group.code });
  const href = example ? settingsHref(example) : '/admin/timetable/lessons';
  const Icon = group.severity === 'hard' ? AlertTriangle : Info;

  return (
    <li
      className={cn(
        'flex items-start gap-2 rounded-md border px-2 py-1.5',
        active ? 'border-primary bg-primary/10' : 'bg-background'
      )}
    >
      <button
        aria-pressed={active}
        className="flex min-w-0 flex-1 items-start gap-2 text-left"
        onClick={onSelect}
        type="button"
      >
        <Icon
          aria-hidden
          className={cn('mt-0.5 size-4 shrink-0', severityTone(group.severity))}
        />
        <span className="min-w-0 flex-1 text-xs">
          <span className="block">{message}</span>
          {group.count > 1 ? (
            <span className="text-muted-foreground block">
              {t('timetable.timetable.panel.violationCount', {
                count: group.count,
              })}
            </span>
          ) : null}
        </span>
      </button>
      <a
        className="text-muted-foreground hover:text-foreground inline-flex shrink-0 items-center gap-1 text-xs underline underline-offset-2"
        href={href}
      >
        <Settings aria-hidden className="size-3" />
        {t('timetable.timetable.panel.settings')}
      </a>
    </li>
  );
}

/** The verification tab: diagnostics first, then hard and soft violations. */
export function VerificationList({
  activeKey,
  diagnostics,
  onSelect,
  violations,
}: VerificationListProps) {
  const { t } = useTranslation();
  const diagnosticGroups = groupViolations(
    diagnostics.filter((diagnostic) => diagnostic.severity === 'info')
  );
  const problemGroups = groupViolations(
    violations.filter((violation) => violation.severity !== 'info')
  );
  const infoGroups = groupViolations(
    violations.filter((violation) => violation.severity === 'info')
  );

  if (
    diagnosticGroups.length === 0 &&
    problemGroups.length === 0 &&
    infoGroups.length === 0
  ) {
    return (
      <p className="text-muted-foreground p-3 text-xs">
        {t('timetable.timetable.panel.verificationEmpty')}
      </p>
    );
  }

  const renderGroup = (group: ViolationGroup) => (
    <GroupRow
      active={activeKey === group.key}
      group={group}
      key={group.key}
      onSelect={() =>
        onSelect(
          activeKey === group.key
            ? null
            : { key: group.key, placementIds: group.placementIds }
        )
      }
    />
  );

  return (
    <div className="space-y-2">
      {diagnosticGroups.length > 0 ? (
        <section>
          <h3 className="text-muted-foreground px-1 pb-1 text-[10px] font-bold uppercase">
            {t('timetable.timetable.panel.warnings')}
          </h3>
          <ul className="space-y-1">{diagnosticGroups.map(renderGroup)}</ul>
        </section>
      ) : null}
      {problemGroups.length + infoGroups.length > 0 ? (
        <ul className="space-y-1">
          {[...problemGroups, ...infoGroups].map(renderGroup)}
        </ul>
      ) : null}
    </div>
  );
}
