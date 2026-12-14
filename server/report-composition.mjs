import { buildReportDocument, reportPeriodForDraft, validateReportDraft } from './report-builder.mjs';
import { growthPeriods } from './metric-growth.mjs';

/** One clock and the existing overview contract; no UI, storage or outbound delivery. */
export async function composeReport({ project, draft: input, overviewProvider, clock = () => new Date(), signal } = {}) {
  if (typeof overviewProvider !== 'function') throw new TypeError('Report composition requires an overview provider.');
  const at = new Date(clock());
  if (!Number.isFinite(+at)) throw new TypeError('Report composition clock is invalid.');
  const draft = validateReportDraft(input, { now: at });
  const currentPeriod = reportPeriodForDraft(draft, at);
  const current = await overviewProvider(project, currentPeriod, { signal });
  if (!project?.id || current?.project?.id !== project.id) throw new Error('Report overview project does not match the requested project.');
  let previousOverview = null, comparisonFailure = null;
  if (draft.to < at.toISOString().slice(0, 10)) {
    const periods = growthPeriods({ from: draft.from, to: draft.to }, at);
    if (periods.baselineAvailable) {
      try {
        previousOverview = await overviewProvider(project, periods.previous, { signal });
        if (previousOverview?.project?.id !== project.id) { previousOverview = null; comparisonFailure = 'previous-project-mismatch'; }
      }
      catch { comparisonFailure = 'previous-source-unavailable'; }
    }
  }
  return buildReportDocument(current, draft, { generatedAt: at, previousOverview, comparisonRequested: true, comparisonFailure });
}
