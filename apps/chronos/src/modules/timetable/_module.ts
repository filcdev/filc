import type { Module } from '@/modules/module';
import { timetableNotifications } from '@/modules/timetable/_notifications';

/**
 * The timetable: lessons, substitutions and moved lessons, and the four
 * notifications it raises. The daily cleanup job is gone in v0
 * (`validation.md` V8).
 */
export const timetableModule = {
  notifications: timetableNotifications,
} satisfies Module;
