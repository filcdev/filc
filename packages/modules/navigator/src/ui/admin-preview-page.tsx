import { PermissionGuard } from '@filcdev/iris-runtime/components/permission-guard';
import { useTranslation } from '@filcdev/iris-runtime/i18n';
import { permissions } from '@filcdev/kernel/contracts/permissions';

import { NavigatorPreview } from './navigator-preview';

function NavigatorPreviewPage() {
  const { t } = useTranslation();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">
          {t('navigator.preview.title')}
        </h1>
        <p className="text-muted-foreground">
          {t('navigator.preview.description')}
        </p>
      </div>

      <NavigatorPreview />
    </div>
  );
}

export function AdminNavigatorPreviewPage() {
  return (
    <PermissionGuard permission={permissions.navigatorManage}>
      <NavigatorPreviewPage />
    </PermissionGuard>
  );
}
