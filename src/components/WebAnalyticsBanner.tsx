import FinalCtaBanner from './GradientBlindsBanner';
import './web-analytics-banner.css';
import { WorkspaceNotifications } from './WorkspaceNotifications';
import './analytics-banner-size.css';

const greens = ['#C6ED83', '#537C38', '#163D24', '#07150D'];

export function WebAnalyticsBanner({ onAction,hideActions }: { hideActions?:boolean; onAction?: (action: string) => void }) {
  return (
    <FinalCtaBanner
      className={hideActions?"web-analytics-cta web-preview":"web-analytics-cta"}
      corner={<WorkspaceNotifications/>}
      eyebrow="Web analytics"
      heading="Understand your audience"
      body="Traffic, engagement and behaviour across your Stellar project."
      primaryLabel="Create report"
      primaryHref="#reports"
      secondaryLabel="Manage integrations"
      secondaryHref="#integrations"
      onPrimaryClick={() => onAction?.('generate-report')}
      onSecondaryClick={() => onAction?.('manage-integrations')}
      gradientColors={greens}
    />
  );
}
