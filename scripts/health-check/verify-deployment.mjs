// ==============================================================================
// CloudDesk ITSM — Post-Deployment Health & Security Verification Script
// Usage: node scripts/health-check/verify-deployment.mjs https://your-url.example
// ==============================================================================
const rawBase = process.argv[2];
if (!rawBase) {
  console.error('Usage: node scripts/health-check/verify-deployment.mjs <base-url>');
  process.exit(1);
}

const baseUrl = rawBase.replace(/\/+$/, '');
const results = [];

async function check(name, fn) {
  try {
    const detail = await fn();
    results.push({ name, ok: true, detail });
    console.log(`[PASS] ${name}: ${detail}`);
  } catch (err) {
    results.push({ name, ok: false, detail: err.message });
    console.error(`[FAIL] ${name}: ${err.message}`);
  }
}

await check('Frontend HTML responds 200', async () => {
  const res = await fetch(`${baseUrl}/`);
  if (res.status !== 200) throw new Error(`HTTP ${res.status}`);
  const ct = res.headers.get('content-type') || '';
  if (!ct.includes('text/html')) throw new Error(`Unexpected content-type: ${ct}`);
  const xcto = res.headers.get('x-content-type-options');
  const xfo = res.headers.get('x-frame-options');
  return `HTTP 200, nosniff=${xcto}, frame=${xfo}`;
});

await check('SPA deep-link fallback (/login) responds 200 HTML', async () => {
  const res = await fetch(`${baseUrl}/login`);
  if (res.status !== 200) throw new Error(`HTTP ${res.status}`);
  const ct = res.headers.get('content-type') || '';
  if (!ct.includes('text/html')) throw new Error(`Unexpected content-type: ${ct}`);
  return 'HTTP 200 HTML';
});

await check('API liveness (/api/v1/health)', async () => {
  const res = await fetch(`${baseUrl}/api/v1/health`);
  if (res.status !== 200) throw new Error(`HTTP ${res.status}`);
  const body = await res.json();
  if (body?.data?.status !== 'ok') throw new Error(`Unexpected payload: ${JSON.stringify(body)}`);
  return `status=ok uptime=${body.data.uptimeSeconds}s`;
});

await check('API readiness + DB (/api/v1/health/ready)', async () => {
  const res = await fetch(`${baseUrl}/api/v1/health/ready`);
  if (res.status !== 200) throw new Error(`HTTP ${res.status}`);
  const body = await res.json();
  if (body?.data?.database !== 'connected') throw new Error(`Unexpected payload: ${JSON.stringify(body)}`);
  return 'database=connected';
});

await check('Protected route enforces auth (/api/v1/tickets -> 401)', async () => {
  const res = await fetch(`${baseUrl}/api/v1/tickets`);
  if (res.status !== 401) throw new Error(`Expected 401, got HTTP ${res.status}`);
  return 'HTTP 401 unauthenticated rejected';
});

await check('API 404 returns JSON (not SPA index.html)', async () => {
  const res = await fetch(`${baseUrl}/api/v1/__nonexistent__`);
  if (res.status !== 404) throw new Error(`Expected 404, got HTTP ${res.status}`);
  const ct = res.headers.get('content-type') || '';
  if (!ct.includes('application/json')) throw new Error(`Expected JSON, got ${ct}`);
  return 'HTTP 404 JSON';
});

await check('No server version header leaked', async () => {
  const res = await fetch(`${baseUrl}/api/v1/health`);
  const xpb = res.headers.get('x-powered-by');
  if (xpb) throw new Error(`X-Powered-By exposed: ${xpb}`);
  return 'x-powered-by absent';
});

const failed = results.filter((r) => !r.ok).length;
console.log(`\nSummary: ${results.length - failed}/${results.length} passed, ${failed} failed.`);
if (failed > 0) process.exit(1);
