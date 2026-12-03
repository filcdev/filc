import { permissions } from '@filcdev/api/permissions';
import { createFileRoute } from '@tanstack/react-router';

import { TimetablePage } from '@/components/timetable/editor/timetable-page';
import { PermissionGuard } from '@/components/util/permission-guard';
import { orpc, prefetch } from '@/utils/orpc';

export const Route = createFileRoute(
  '/_private/admin/timetable/editor/$timetableId'
)({
  component: EditorRoute,
  loader: ({ context, params }) =>
    prefetch(
      context.queryClient,
      orpc.timetable.placements.getForTimetable.queryOptions({
        input: { timetableId: params.timetableId },
      })
    ),
});

function EditorRoute() {
  const { timetableId } = Route.useParams();

  return (
    <PermissionGuard permission={permissions.timetableEdit}>
      <TimetablePage timetableId={timetableId} />
    </PermissionGuard>
  );
}
