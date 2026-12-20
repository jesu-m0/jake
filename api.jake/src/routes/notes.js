// «Notas»: comments pinned on the UI itself. The admin taps any part of Jake (a
// button, a card, a square) and writes two words about it; the note keeps where
// it was left (page, CSS path, the element's tag and text, phone or desktop) so
// whoever reads it later finds the code without a description. For the review
// before Jake goes open source (2026-12-04).
//
// Only roles in NOTES_ROLES (admin by default) see the layer or reach these
// routes. Each user only ever sees their own notes. Reading them from the server:
//
//   docker exec jake-api node src/tools/notes.js        (tools/notes.js)

const express = require('express');

const LIMITS = { path: 300, selector: 800, target: 200, html: 1500, classes: 400, text: 2000, device: 20, viewport: 20, reply: 2000 };

// Trimmed string or null; never longer than its column's limit.
function clip(v, key) {
  if (v == null) return null;
  const s = String(v).trim();
  return s ? s.slice(0, LIMITS[key]) : null;
}

// Whether this hub user gets the notes layer (also sent in /me as `notes`).
// Hub mode only: with one local user or a proxy there is no admin to review the UI.
const canNote = (config, user) => config.authMode === 'hub'
  && config.notesRoles.includes(String((user && user.role) || '').toLowerCase());

module.exports = function notesRoutes(ctx) {
  const { db, guards, config } = ctx;
  const router = express.Router();

  function requireNotes(req, res, next) {
    if (!canNote(config, req.user)) return res.status(403).json({ error: 'las notas son solo para admin' });
    next();
  }
  const guard = [guards.requireSession, requireNotes];

  const COLS = 'id, path, selector, target, html, classes, text, device, viewport, status, reply, created_at, updated_at';
  const list = db.prepare(`SELECT ${COLS} FROM notes WHERE sub = ? ORDER BY created_at DESC, id DESC LIMIT 1000`);
  const one = db.prepare(`SELECT ${COLS} FROM notes WHERE id = ? AND sub = ?`);
  const insert = db.prepare(`
    INSERT INTO notes (sub, path, selector, target, html, classes, text, device, viewport, created_at, updated_at)
    VALUES (@sub, @path, @selector, @target, @html, @classes, @text, @device, @viewport, unixepoch(), unixepoch())
  `);
  const update = db.prepare(`
    UPDATE notes SET text = @text, status = @status, updated_at = unixepoch() WHERE id = @id AND sub = @sub
  `);
  const remove = db.prepare('DELETE FROM notes WHERE id = ? AND sub = ?');

  router.get('/notes', guard, (req, res) => {
    res.json({ notes: list.all(req.user.sub) });
  });

  router.post('/notes', guard, (req, res) => {
    const b = req.body || {};
    const text = clip(b.text, 'text');
    const path = clip(b.path, 'path');
    if (!text) return res.status(400).json({ error: 'la nota está vacía' });
    if (!path || !path.startsWith('/')) return res.status(400).json({ error: 'falta la pantalla' });
    const row = {
      sub: req.user.sub,
      path,
      selector: clip(b.selector, 'selector'),
      target: clip(b.target, 'target'),
      html: clip(b.html, 'html'),
      classes: clip(b.classes, 'classes'),
      text,
      device: clip(b.device, 'device'),
      viewport: clip(b.viewport, 'viewport'),
    };
    const { lastInsertRowid } = insert.run(row);
    res.status(201).json({ note: one.get(lastInsertRowid, req.user.sub) });
  });

  // Edit the text, or reopen / close it from the app.
  router.patch('/notes/:id', guard, (req, res) => {
    const cur = one.get(Number(req.params.id), req.user.sub);
    if (!cur) return res.status(404).json({ error: 'nota no encontrada' });
    const b = req.body || {};
    const text = b.text !== undefined ? clip(b.text, 'text') : cur.text;
    if (!text) return res.status(400).json({ error: 'la nota está vacía' });
    const status = b.status !== undefined ? (b.status === 'done' ? 'done' : 'open') : cur.status;
    update.run({ id: cur.id, sub: req.user.sub, text, status });
    res.json({ note: one.get(cur.id, req.user.sub) });
  });

  router.delete('/notes/:id', guard, (req, res) => {
    const r = remove.run(Number(req.params.id), req.user.sub);
    if (!r.changes) return res.status(404).json({ error: 'nota no encontrada' });
    res.json({ ok: true });
  });

  return router;
};

module.exports.canNote = canNote;
