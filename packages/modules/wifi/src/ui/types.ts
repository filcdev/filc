/** Options accepted by every mutation hook: react to a successful save. */
export type MutationCallbacks = {
  /** Called after success toast + cache invalidation; use to close dialogs. */
  onSaved?: () => void;
};

/** Common props shared by admin dialog components. */
export type BaseDialogProps = {
  onOpenChange: (open: boolean) => void;
  open: boolean;
};
