// F.O.C.U.S.(c) Top 12 - data proxy (Cloudflare Worker) | Jachbit 2026
// Lets the static page (GitHub Pages) read public market data that browsers may not read directly (no CORS):
//   /chart/<SYMBOL>?interval=1d&range=2y   -> Yahoo v8 chart (daily bars + live price)
//   /stooq/<SYMBOL>                        -> Stooq daily CSV (fallback when Yahoo fails; US stocks)
//   /earnings/<SYMBOL>                     -> Nasdaq next earnings date
//   /forecast/<SYMBOL>                     -> Nasdaq quarterly EPS consensus
// Nothing else is forwarded (no open proxy), only GET, symbols are checked, no keys or cookies are used.
//
// Deploy (once, free tier = 100,000 requests a day):
//   dash.cloudflare.com -> Workers & Pages -> Create -> Worker -> name it  top12-proxy  -> Deploy ->
//   Edit code -> replace everything with this file -> Deploy.
// The page expects it at https://top12-proxy.<your-subdomain>.workers.dev (PROXY in src/lib/data.ts).

const SYM = /^[A-Z0-9.\-^=]{1,12}$/;
const UA = { 'User-Agent': 'Mozilla/5.0', 'Accept': 'application/json, text/plain, text/csv, */*' };

function reply(body, status, maxAge, type) {
  return new Response(body, {
    status: status,
    headers: {
      'Content-Type': type || 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'public, max-age=' + (maxAge || 0),
    },
  });
}

export default {
  async fetch(request) {
    if (request.method === 'OPTIONS') return reply('', 204);
    if (request.method !== 'GET') return reply('{"error":"GET only"}', 405);
    const url = new URL(request.url);
    const parts = url.pathname.split('/').filter(Boolean);
    const route = parts[0];
    const sym = decodeURIComponent(parts[1] || '').toUpperCase();
    if (parts.length !== 2 || !SYM.test(sym)) return reply('{"error":"bad symbol"}', 400);

    let target, maxAge = 0, type;
    if (route === 'chart') {
      const interval = url.searchParams.get('interval') || '1d';
      const range = url.searchParams.get('range') || '2y';
      if (!/^[0-9a-z]{1,4}$/.test(interval) || !/^[0-9a-z]{1,4}$/.test(range)) return reply('{"error":"bad query"}', 400);
      target = 'https://query1.finance.yahoo.com/v8/finance/chart/' + encodeURIComponent(sym) + '?interval=' + interval + '&range=' + range + '&includePrePost=false';
      maxAge = 15;
    } else if (route === 'stooq') {
      target = 'https://stooq.com/q/d/l/?s=' + encodeURIComponent(sym.toLowerCase().replace(/\./g, '-')) + '.us&i=d';
      maxAge = 600; type = 'text/csv';
    } else if (route === 'earnings') {
      target = 'https://api.nasdaq.com/api/analyst/' + encodeURIComponent(sym) + '/earnings-date';
      maxAge = 3600;
    } else if (route === 'forecast') {
      target = 'https://api.nasdaq.com/api/analyst/' + encodeURIComponent(sym) + '/earnings-forecast';
      maxAge = 3600;
    } else {
      return reply('{"error":"unknown route"}', 404);
    }
    try {
      const r = await fetch(target, { headers: UA });
      return reply(await r.text(), r.status, r.ok ? maxAge : 0, type);
    } catch (e) {
      return reply('{"error":"upstream failed"}', 502);
    }
  },
};
