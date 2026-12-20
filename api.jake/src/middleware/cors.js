// Minimal CORS. With credentials we cannot use "*": echo the request Origin only
// when it is in the allowlist (CORS_ORIGINS). An entry may be a wildcard
// subdomain, https://*.example.com, which also matches example.com itself.

function corsMiddleware(allowedOrigins) {
  const exact = new Set(allowedOrigins.filter((o) => !o.includes('*')));
  const wild = allowedOrigins
    .filter((o) => o.includes('://*.'))
    .map((o) => {
      const [scheme, host] = o.split('://*.');
      const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return new RegExp(`^${esc(scheme)}://([a-z0-9-]+\\.)*${esc(host)}$`);
    });
  const ok = (o) => exact.has(o) || wild.some((re) => re.test(o));

  return (req, res, next) => {
    const origin = req.headers.origin;
    if (origin && ok(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    }
    res.setHeader('Vary', 'Origin');
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  };
}

module.exports = corsMiddleware;
