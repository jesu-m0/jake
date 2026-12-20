// Who is using Jake — AUTH_MODE (config.js). Every route but /health goes
// through requireSession, which attaches req.user = { sub, role, email, name,
// username }; everything a user owns is keyed by `sub`.
//
//   none  — one fixed user ('local'), no login at all. For a LAN, or behind
//           auth you already have.
//   proxy — the user a reverse proxy that authenticates (Authelia, Authentik,
//           oauth2-proxy…) puts in a header, Remote-User by default. Several
//           users, each with their own account and games. Only safe if nothing
//           but that proxy can reach the API: it trusts the header blindly.
//   hub   — the single sign-on cookie of a separate hub service
//           (middleware/hubSession.js; not part of the public build).

function loadHub(config) {
  try {
    return require('./hubSession').createHubResolver(config);
  } catch (e) {
    if (e.code === 'MODULE_NOT_FOUND') {
      throw new Error('AUTH_MODE=hub is not available in this build: use none or proxy');
    }
    throw e;
  }
}

function createResolver(config) {
  if (config.authMode === 'none') {
    const user = { sub: 'local', role: 'admin', email: null, name: null, username: 'local' };
    return () => ({ user });
  }
  if (config.authMode === 'proxy') {
    const header = (req, name) => String(req.headers[name] || '').trim() || null;
    return (req) => {
      const id = header(req, config.proxyUserHeader);
      if (!id) return { status: 401, error: 'el proxy no ha dicho quién eres' };
      return {
        user: {
          sub: id,
          role: 'user',
          username: id,
          email: header(req, config.proxyEmailHeader),
          name: header(req, config.proxyNameHeader),
        },
      };
    };
  }
  return loadHub(config);
}

// What the UI needs to know about signing in and out (sent in /me). `logout`
// is null when there is nothing to log out of.
function authInfo(config) {
  if (config.authMode === 'hub') {
    return {
      mode: 'hub',
      logout: { api: config.hubApi ? `${config.hubApi}/auth/logout` : null, url: config.hubUrl || null },
    };
  }
  return { mode: config.authMode, logout: config.logoutUrl ? { api: null, url: config.logoutUrl } : null };
}

function createGuards({ config }) {
  const resolveUser = createResolver(config);

  // Requires a known user (per AUTH_MODE); attaches req.user. A 401 may carry
  // `login`: where the UI should send the visitor to sign in.
  function requireSession(req, res, next) {
    const r = resolveUser(req);
    if (r.error) return res.status(r.status).json({ error: r.error, ...(r.login ? { login: r.login } : null) });
    req.user = r.user;
    next();
  }

  return { requireSession };
}

module.exports = { createGuards, authInfo };
