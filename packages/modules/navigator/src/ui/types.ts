export type BaseDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

/** Options accepted by every mutation hook: react to a successful save. */
export type MutationCallbacks = {
  /** Called after success toast + cache invalidation; use to close dialogs. */
  onSaved?: () => void;
};
