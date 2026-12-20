'use client';

import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api } from './api';

// Who we are: Jake has no login screen of its own. The API decides (AUTH_MODE
// in api.jake/src/middleware/session.js) and we just ask /me. If it answers
// 401 it may say where to sign in (`login`, a hub's front page); /me itself
// says how to sign out (`auth.logout`), or nothing if there's nothing to sign
// out of (one local user).

// Where to send anonymous visitors to sign in once, returning here afterwards.
export function loginUrl(base) {
  const ret = typeof window !== 'undefined' ? window.location.href : '';
  return `${base}/?return=${encodeURIComponent(ret)}`;
}

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null); // { linked, username } from /me
  const [status, setStatus] = useState('loading'); // loading | authed | anon | forbidden
  const [notes, setNotes] = useState(false); // this account gets the «Notas» layer
  const [login, setLogin] = useState(null); // where to sign in (401 → `login`)
  const [signOut, setSignOut] = useState(null); // { api, url } from /me, or null

  const refresh = useCallback(async () => {
    try {
      const me = await api('/me');
      setUser(me.user);
      setProfile(me.profile);
      setNotes(!!me.notes);
      setSignOut(me.auth?.logout || null);
      setStatus('authed');
    } catch (e) {
      setUser(null);
      setProfile(null);
      setNotes(false);
      setLogin(e?.data?.login || null);
      // 403 = signed in but this account may not use Jake.
      setStatus(e && e.status === 403 ? 'forbidden' : 'anon');
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  // Sign out where the API says (a hub clears its shared cookie; a proxy has
  // its own logout page), then go there. Null when there's nothing to do.
  const logout = useCallback(async () => {
    if (!signOut) return;
    if (signOut.api) {
      try { await fetch(signOut.api, { method: 'POST', credentials: 'include' }); } catch {}
    }
    setUser(null);
    setStatus('anon');
    if (signOut.url) window.location.href = signOut.url;
  }, [signOut]);

  return (
    <AuthContext.Provider value={{ user, profile, status, notes, login, logout: signOut ? logout : null, refresh, setProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
