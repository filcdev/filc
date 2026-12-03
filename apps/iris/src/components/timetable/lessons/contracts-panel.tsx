import { Button } from '@filcdev/ui/components/button';
import { Combobox } from '@filcdev/ui/components/combobox';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@filcdev/ui/components/table';
import { Pencil } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useCurriculumContracts } from '@/hooks/timetable-curriculum';

import { partCountLabel } from './helpers';
import type { GridData, Teacher, Week } from './helpers';

type ContractsPanelProps = {
  grid: GridData;
  initialTeacherId?: string;
  onOpenLesson: (requirementId: string) => void;
  teachers: Teacher[];
  weeks: Week[];
};

/** One teacher's lessons in table form (`editor.md` §1.10). */
export function ContractsPanel({
  grid,
  initialTeacherId,
  onOpenLesson,
  teachers,
  weeks,
}: ContractsPanelProps) {
  const { t } = useTranslation();
  const [teacherId, setTeacherId] = useState(initialTeacherId ?? '');
  const contracts = useCurriculumContracts(teacherId || null, grid.schoolYear);
  const cohortName = (id: string) =>
    grid.cohorts.find((cohort) => cohort.id === id)?.short ??
    grid.cohorts.find((cohort) => cohort.id === id)?.name ??
    id;
  const weekName = (id: string) =>
    weeks.find((week) => week.id === id)?.name ?? '';

  return (
    <div className="space-y-4">
      <Combobox
        className="w-full sm:max-w-sm"
        emptyMessage={t('timetable.lessons.noTeachers', 'No teachers')}
        onValueChange={setTeacherId}
        options={teachers.map((teacher) => ({
          label: `${teacher.lastName} ${teacher.firstName} (${teacher.short})`,
          value: teacher.id,
        }))}
        placeholder={t('timetable.lessons.selectTeacher', 'Select teacher')}
        value={teacherId}
      />
      <div className="overflow-hidden rounded-xl border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('timetable.lessons.subject', 'Subject')}</TableHead>
              <TableHead>{t('timetable.lessons.classes', 'Classes')}</TableHead>
              <TableHead>{t('timetable.lessons.count', 'Count')}</TableHead>
              <TableHead>{t('timetable.lessons.week', 'Week')}</TableHead>
              <TableHead>{t('timetable.lessons.groups', 'Groups')}</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {(contracts.data ?? []).map((requirement) => (
              <TableRow key={requirement.id}>
                <TableCell>
                  {grid.subjects.find(
                    (subject) => subject.id === requirement.subjectId
                  )?.name ?? requirement.subjectId}
                </TableCell>
                <TableCell>
                  {requirement.cohortIds.map(cohortName).join(', ')}
                </TableCell>
                <TableCell>{partCountLabel(requirement)}</TableCell>
                <TableCell>{weekName(requirement.weekDefinitionId)}</TableCell>
                <TableCell>
                  {requirement.groupIds
                    .map(
                      (id) =>
                        grid.groups.find((group) => group.id === id)?.name ?? id
                    )
                    .join(', ')}
                </TableCell>
                <TableCell>
                  <Button
                    aria-label={t('timetable.lessons.editTitle', 'Edit lesson')}
                    onClick={() => onOpenLesson(requirement.id)}
                    size="icon-sm"
                    variant="ghost"
                  >
                    <Pencil className="size-4" />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
            {teacherId && contracts.data?.length === 0 ? (
              <TableRow>
                <TableCell
                  className="text-muted-foreground py-6 text-center"
                  colSpan={6}
                >
                  {t(
                    'timetable.lessons.noContracts',
                    'No lessons for this teacher.'
                  )}
                </TableCell>
              </TableRow>
            ) : null}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
