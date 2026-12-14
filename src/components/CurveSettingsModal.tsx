import { AppDialog } from './AppDialog';
import { WorkspaceAdminPage, type WorkspaceSettings } from '../pages/WorkspaceAdminPage';

export interface CurveSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: WorkspaceSettings;
  onSettingsChange: (settings: WorkspaceSettings) => void;
  onAction: (action: string) => void;
}

export function CurveSettingsModal({isOpen,onClose,...props}:CurveSettingsModalProps) {
  return <AppDialog open={isOpen} title="Workspace settings" onClose={onClose} description="Preferences for this browser">
    <WorkspaceAdminPage {...props} view="Settings" onClose={onClose}/>
  </AppDialog>
}
