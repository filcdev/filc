---
name: iris-dialog-form
description: Procedures for building or editing Iris dialogs, admin forms, doorlock forms, TanStack Form usage, or submit flows in module UI packages and apps/iris. Use when creating *dialog.tsx components, form validation schemas, or mutation-driven submit flows.
---

# Iris Dialog Form Procedure

- Follow the dialog structure used in `packages/modules/users/src/ui/user-dialog.tsx`: create the form near the top of the component, derive reactive slices with `useStore(form.store, selector)`, and render fields with `<form.Field>{(field) => ...}</form.Field>`.
- Dialogs are self-contained: they call domain mutation hooks directly and close themselves via `onOpenChange(false)` from the hook's `onSaved` callback. Never pass payload-submit callbacks (`onSubmit`) into dialogs. Reference: `packages/modules/roles/src/ui/role-dialog.tsx` or a module dialog such as `packages/modules/timetable/src/ui/substitution-dialog.tsx`.
- Reuse validation schemas from the owning module's `./ui/form-schemas.ts` (`api-keys`, `users`, `timetable`) or its `./schemas` exports. `apps/iris/src/utils/form-schemas.ts` is removed; move a schema to a module `./ui/form-schemas.ts` once it has multiple consumers instead of copying it.
- `form.reset(values)` takes raw values, not `{ values: ... }`. Do not re-seed a form from a prop inside a `useEffect` (React Doctor `no-adjust-state-on-prop-change`; unstable dependencies can loop). Let the parent remount the dialog with a changing `key` when it opens or the edited item changes, and keep defaults stable (never mint a random UUID inside `initialState`/`toFormValues`).
- A dialog's submit handler calls `event.preventDefault()` as its first statement, before `form.handleSubmit()`; a dialog is client-only, so keep the call even though react-doctor's `no-prevent-default` reports it.
- Extend shared dialog prop types: `BaseDialogProps` (and admin-only `PaginationProps`) live in `packages/iris-runtime/src/admin-types.ts` (`@filcdev/iris-runtime/admin-types`); module UI uses its own type file (e.g. `packages/modules/doorlock/src/ui/doorlock.types.ts`) instead of defining near-duplicate props. Shared `StatCard` lives in `@filcdev/iris-runtime/components/stat-card`.
- Import shared runtime components directly from `@filcdev/iris-runtime/components/*` (never via app re-export shims); import module UI from the module's explicit `./ui/<entry>` exports.
- Keep submit side effects together: mutation success should close the dialog, invalidate the relevant query keys, and surface translated success or failure feedback.
- New labels, button text, placeholders, and empty states belong in `t(...)` and both locale files (module `src/locales/{en,hu}.json` fragments for module UI, Iris locale trees for app-shell UI), even if older dialogs still have hardcoded strings.
