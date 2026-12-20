import type { LucideIcon } from 'lucide-react';
import type { ComponentType } from 'react';

import type { SettingsSection } from './components/settings-dialog-store';

export type IrisSettingsPaneProps = {
  /** False while the dialog is closed: the pane stops fetching. */
  active: boolean;
  onClose: () => void;
};

/** One settings-dialog pane a module contributes to the shared nav. */
export type IrisModuleSettingsPane = {
  component: ComponentType<IrisSettingsPaneProps>;
  icon: LucideIcon;
  id: SettingsSection;
  labelKey: string;
  order: number;
};
