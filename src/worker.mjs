import { guardianPanel } from './guardian-panel.mjs';
import { internalRun } from './internal-run.mjs';
import { oauth, cookie } from './oauth.mjs';
import { sessionUser, revokeSession, sessionCookie } from './session.mjs';
import { projectStore } from './d1-store.mjs';
const base = 'https://project-cto.auxwork3.workers.dev';
const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const page = (body, status = 200) =>
  new Response(
    '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Project CTO</title><style>body{font:16px system-ui;background:#111318;color:#eee;max-width:850px;margin:60px auto;padding:24px}a{color:#b8b4ff}section{border:1px solid #383a44;padding:24px;border-radius:12px}button{padding:10px}</style>' +
      body +
      '</html>',
    {
      status,
      headers: {
        'content-type': 'text/html; charset=utf-8',
        'cache-control': 'no-store',
        'content-security-policy':
          "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
        'referrer-policy': 'no-referrer',
        'x-content-type-options': 'nosniff',
      },
    },
  );
export default {
  async fetch(request, env, _ctx, build) {
    const url = new URL(request.url);
    if (url.origin !== base && !['/', '/demo', '/health'].includes(url.pathname)) return new Response('Preview route disabled', {status: 403, headers: {'cache-control': 'no-store'}});
    if (url.pathname === '/internal/analysis') return internalRun(request, env, build);
    const headers = {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    };
    const reply = (data, status = 200) => new Response(JSON.stringify(data), { status, headers });
    if (url.pathname === '/demo' && request.method === 'GET') return page("<main><p style=\"color:#a8b5ff\">PROJECT CTO / GUARDIAN</p><h1>Know what breaks before you ship.</h1><p>Historical verification demonstration · isolated business logic · not live monitoring</p><section><h2>Track The Trim — regression experiment</h2><p><strong>2 deliberate regressions detected</strong></p><table style=\"width:100%;text-align:left\"><thead><tr><th>Business workflow</th><th>Candidate</th><th>Restored copy</th></tr></thead><tbody><tr><td>Back-to-back bookings</td><td>Failed</td><td>Passed</td></tr><tr><td>Loyalty and redemption</td><td>Failed</td><td>Passed</td></tr></tbody></table><p>Eight checks passed on the restored copy.</p></section><h2>Release decision</h2><p>Human review required. Full Android application verification was not performed.</p><h2>How Guardian works</h2><p>Approved business rules → revision-specific checks → evidence → repair guidance → human approval.</p><p>No production changes were made during this experiment.</p><a href=\"/\">Return to Project CTO</a></main>");
    if (url.pathname === '/' && request.method === 'GET')
      return page(
        '<h1>Project CTO</h1><p>Your technical workspace.</p><p><a href="/demo">Explore Guardian verification demo</a></p>' +
          (url.origin === base && env.AUTH_ENABLED === 'true'
            ? '<a href="/auth/github">Continue with GitHub</a>'
            : '<p>Private development — sign-in disabled.</p>'),
      );
    if (['/auth/github', '/auth/github/callback'].includes(url.pathname))
      return oauth(request, env);
    if (['/dashboard', '/logout'].includes(url.pathname)) {
      if (env.AUTH_ENABLED !== 'true' || url.origin !== base)
        return reply({ error: 'Authentication disabled' }, 503);
      const token = cookie(request, '__Host-cto_session');
      try {
        const user = await sessionUser(env.DB, token);
        if (!user)
          return new Response(null, {
            status: 303,
            headers: { location: '/', 'cache-control': 'no-store' },
          });
        if (url.pathname === '/logout') {
          if (request.method !== 'POST' || request.headers.get('origin') !== base)
            return reply({ error: 'Forbidden' }, 403);
          await revokeSession(env.DB, token);
          return new Response(null, {
            status: 303,
            headers: {
              location: '/',
              'set-cookie': sessionCookie('', 0),
              'cache-control': 'no-store',
            },
          });
        }
        if (request.method !== 'GET') return reply({ error: 'Method not allowed' }, 405);
        const projects = await projectStore(env.DB, user.user_id).list();
        const panels = await Promise.all(projects.slice(0,20).map(async p => '<h2>'+esc(p.name)+'</h2>'+await guardianPanel(env.DB,user.user_id,p.id)));
        return page(
          '<h1>Your workspace</h1><section><h2>Projects (' +
            projects.length +
            ')</h2>' +
            (projects.length
              ? '<ul>' +
                projects
                  .map((p) => '<li>' + esc(p.name) + ' — ' + esc(p.repository) + '</li>')
                  .join('') +
                '</ul>'
              : '<p>No connected projects yet. Repository onboarding is not available.</p>') +
            '</section>'+panels.join('')+'<form method="post" action="/logout"><button>Sign out</button></form>',
        );
      } catch {
        return reply({ error: 'Workspace unavailable' }, 503);
      }
    }
    if (request.method !== 'GET' || url.pathname !== '/health')
      return reply({ error: 'Not found' }, 404);
    try {
      const row = await env.DB.prepare(
        "SELECT COUNT(*) AS n FROM sqlite_master WHERE type='table' AND name IN ('users','projects','snapshots','sessions','internal_scans','guardian_events')",
      ).first();
      const ready = Number(row?.n) === 6;
      return reply(
        {
          service: 'project-cto',
          revision: build?.commit?.slice(0, 12),
          database: ready ? 'ready' : 'not-ready',
        },
        ready ? 200 : 503,
      );
    } catch {
      return reply(
        { service: 'project-cto', revision: build?.commit?.slice(0, 12), database: 'unavailable' },
        503,
      );
    }
  },
};
