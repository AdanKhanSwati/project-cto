import worker from './worker.mjs';
import report from '../.cto/report.json';
import { scheduledAnalysis } from './internal-analysis.mjs';

export default {
  fetch(request, env, ctx) {
    return worker.fetch(request, env, ctx, report);
  },
  async scheduled(_event, env) {
    await scheduledAnalysis(env, report);
  },
};
