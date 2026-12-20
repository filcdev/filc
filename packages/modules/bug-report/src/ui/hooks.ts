import { getIrisRuntime } from '@filcdev/iris-runtime/orpc';
import type { ContractRouterClient } from '@orpc/contract';
import type { createTanstackQueryUtils } from '@orpc/tanstack-query';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import type { bugReportContract } from '../contract';
import { type BugReportStatus, bugReportStatuses } from '../schemas';

export { type BugReportStatus, bugReportStatuses };

export type BugReportApi = ContractRouterClient<{
  bugReport: typeof bugReportContract;
}>;

export type BugReportOrpc = ReturnType<
  typeof createTanstackQueryUtils<BugReportApi>
>;

type BugReportsListResponse = Awaited<
  ReturnType<BugReportApi['bugReport']['list']>
>;

export type BugReportItem = Omit<
  BugReportsListResponse['items'][number],
  'status'
> & { status: BugReportStatus };

type BugReportsList = Omit<BugReportsListResponse, 'items'> & {
  items: BugReportItem[];
};

export type BugReportFilters = {
  dateFrom: string;
  dateTo: string;
  page: number;
  search: string;
  status: string;
};

const PAGE_SIZE = 20;

/** Paged + filtered bug reports (admin view). */
export function useBugReports(filters: BugReportFilters) {
  const { orpc } = getIrisRuntime<BugReportOrpc, BugReportApi>();
  return useQuery({
    ...orpc.bugReport.list.queryOptions({
      input: {
        dateFrom: filters.dateFrom || undefined,
        dateTo: filters.dateTo || undefined,
        limit: PAGE_SIZE,
        page: filters.page,
        search: filters.search || undefined,
        status:
          filters.status === 'all'
            ? undefined
            : (filters.status as BugReportStatus),
      },
    }),
    // The status column is plain text in the database; the admin UI only ever
    // shows the four statuses this hook's consumers already knew.
    select: (payload): BugReportsList => ({
      ...payload,
      items: payload.items as BugReportItem[],
    }),
  });
}

/** Update a bug report's status (PATCH /:id/status). */
export function useUpdateBugReportStatus() {
  const { orpc } = getIrisRuntime<BugReportOrpc, BugReportApi>();
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  return useMutation(
    orpc.bugReport.updateStatus.mutationOptions({
      onError: () => {
        toast.error(t('bugReports.statusUpdateError'));
      },
      onSuccess: () => {
        toast.success(t('bugReports.statusUpdateSuccess'));
        void queryClient.invalidateQueries({
          queryKey: orpc.bugReport.list.key(),
        });
      },
    })
  );
}

/** Delete a bug report (DELETE /:id). */
export function useDeleteBugReport({ onSaved }: { onSaved?: () => void } = {}) {
  const { orpc } = getIrisRuntime<BugReportOrpc, BugReportApi>();
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  return useMutation(
    orpc.bugReport.delete.mutationOptions({
      onError: () => {
        toast.error(t('bugReports.deleteError'));
      },
      onSuccess: () => {
        toast.success(t('bugReports.deleteSuccess'));
        void queryClient.invalidateQueries({
          queryKey: orpc.bugReport.list.key(),
        });
        onSaved?.();
      },
    })
  );
}
