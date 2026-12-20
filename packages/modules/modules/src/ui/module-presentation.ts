import {
  Bell,
  Blocks,
  Bug,
  CalendarDays,
  DoorClosed,
  HeartPulse,
  KeyRound,
  LayoutDashboard,
  type LucideIcon,
  Map,
  Monitor,
  Newspaper,
  Palette,
  School,
  ScrollText,
  ShieldCheck,
  Users,
  Wifi,
} from 'lucide-react';
import { createElement } from 'react';

/**
 * Icons for every registered module id. Names and descriptions live in each
 * module's `./locales` fragment (app-local core-admin ones in Iris locales);
 * icons stay here so server-only modules need no UI export.
 */
export const MODULE_ICONS = {
  'activity-log': ScrollText,
  'api-keys': KeyRound,
  'bug-report': Bug,
  dashboard: LayoutDashboard,
  doorlock: DoorClosed,
  health: HeartPulse,
  kiosk: Monitor,
  modules: Blocks,
  navigator: Map,
  news: Newspaper,
  notifications: Bell,
  roles: ShieldCheck,
  school: School,
  theme: Palette,
  timetable: CalendarDays,
  users: Users,
  wifi: Wifi,
} satisfies Record<string, LucideIcon>;

export type ModuleId = keyof typeof MODULE_ICONS;

export const getModuleIcon = (id: string): LucideIcon =>
  MODULE_ICONS[id as ModuleId] ?? Blocks;

export function ModuleIcon({
  className,
  id,
}: {
  className?: string;
  id: string;
}) {
  return createElement(getModuleIcon(id), { 'aria-hidden': true, className });
}
