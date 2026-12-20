// Read-only check of the display snapshot endpoint: latency, payload size and ETag stability.
// Usage: node scripts/snapshot-bench.mjs http://127.0.0.1:3000 TV1
const [base, target] = process.argv.slice(2);
if (!base || !target) throw new Error('Usage: node scripts/snapshot-bench.mjs <base-url> <target>');
const N = 200, WARM = 10;
const q = (xs, p) => { const s = [...xs].sort((a, b) => a - b); const i = (s.length - 1) * p; const lo = Math.floor(i); return s[lo] + (s[Math.ceil(i)] - s[lo]) * (i - lo); };
const r1 = x => Math.round(x * 10) / 10;

async function measure(label, url, conditional) {
  let etag = null, bytes = 0;
  const statuses = {}, times = [], etags = new Set();
  for (let i = 0; i < WARM + N; i++) {
    const headers = conditional && etag ? { 'if-none-match': etag } : {};
    const t0 = performance.now();
    const res = await fetch(url, { headers });
    const body = await res.text();
    const ms = performance.now() - t0;
    if (res.headers.get('etag')) etag = res.headers.get('etag');
    if (i < WARM) continue;
    times.push(ms);
    etags.add(etag);
    statuses[res.status] = (statuses[res.status] ?? 0) + 1;
    if (res.status === 200) bytes = Buffer.byteLength(body);
  }
  return { label, n: N, statuses, distinctEtags: etags.size, jsonBytes: bytes, p50: r1(q(times, 0.5)), p95: r1(q(times, 0.95)), max: r1(Math.max(...times)) };
}

const full = `${base}/api/tv-display/snapshot?target=${encodeURIComponent(target)}`;
const poll = `${full}&include=announcements,ticker,events,settings,device,faculty`;
const results = [
  await measure('full snapshot', full, false),
  await measure('4 s content poll', poll, false),
  await measure('full snapshot, If-None-Match', full, true),
];
console.log(JSON.stringify({ target, at: new Date().toISOString(), node: process.version, results }, null, 1));
