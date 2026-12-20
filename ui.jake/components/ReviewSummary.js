'use client';

import { ClassIcon } from './ClassIcon';
import { MoveLabel, Prose } from './San';
import { Icon } from './Icon';
import { CLASS_META, CLASS_ORDER, PHASE_META } from '@/lib/format';
import { t } from '@/lib/i18n';

// The review's first screen, chess.com's "Revisión de partida" card: both
// accuracies, the classification table, accuracy per phase, and the handful
// of moments worth a look — each one a click away from its move.

const accTone = (v) =>
  v == null ? 'var(--text-faint)'
    : v >= 90 ? 'var(--class-best)'
    : v >= 80 ? 'var(--class-excellent)'
    : v >= 70 ? 'var(--class-good)'
    : v >= 60 ? 'var(--class-inaccuracy)'
    : v >= 45 ? 'var(--class-mistake)'
    : 'var(--class-blunder)';

function PlayerHead({ name, rating, color, acc, you }) {
  return (
    <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, textAlign: 'center' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0, maxWidth: '100%' }}>
        <span className={`piece-dot ${color}`} />
        <span style={{ fontWeight: 600, fontSize: 13.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</span>
        {you && <span className="chip" style={{ height: 18, fontSize: 10.5, padding: '0 6px' }}>{t('tú')}</span>}
      </div>
      <div
        className="mono"
        style={{
          fontSize: 30,
          fontWeight: 650,
          letterSpacing: '-0.03em',
          lineHeight: 1,
          padding: '10px 0 8px',
          width: '100%',
          borderRadius: 10,
          background: 'var(--bg-subtle)',
          border: '1px solid var(--border)',
          boxShadow: you ? 'inset 0 0 0 1px var(--border-strong)' : 'none',
        }}
      >
        {acc != null ? acc.toFixed(1) : '—'}
        <div className="caption" style={{ fontSize: 10, marginTop: 6, letterSpacing: '0.08em' }}>{t('precisión')}</div>
      </div>
      {rating != null && <span className="mono muted" style={{ fontSize: 12 }}>{rating}</span>}
    </div>
  );
}

export function ReviewSummary({ result, game, moments, onSeekMoment, onStart, userColor }) {
  const { accuracy, counts } = result;
  const phases = result.phases || null;
  const rows = CLASS_ORDER.filter((k) => (counts.white[k] || 0) + (counts.black[k] || 0) > 0 || ['best', 'mistake', 'blunder'].includes(k));
  const order = userColor === 'b' ? ['black', 'white'] : ['white', 'black'];
  const players = {
    white: { name: game.white_username, rating: game.white_rating, color: 'white', acc: accuracy.white, you: userColor === 'w' },
    black: { name: game.black_username, rating: game.black_rating, color: 'black', acc: accuracy.black, you: userColor === 'b' },
  };

  return (
    <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        {order.map((k) => <PlayerHead key={k} {...players[k]} />)}
      </div>

      <button className="btn btn-primary btn-lg btn-block" onClick={onStart}>
        {t('Empezar revisión')} <Icon name="arrow-right" />
      </button>

      <table className="table" style={{ fontSize: 13 }}>
        <tbody>
          {rows.map((k) => {
            const meta = CLASS_META[k];
            const a = counts[order[0]][k] || 0;
            const b = counts[order[1]][k] || 0;
            return (
              <tr key={k}>
                <td className="num" style={{ width: 44, textAlign: 'center', color: a ? 'var(--text-primary)' : 'var(--text-faint)', fontWeight: a ? 600 : 400 }}>{a}</td>
                <td>
                  <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, color: 'var(--text-secondary)' }}>
                    <ClassIcon cls={k} size={18} />
                    <span style={{ minWidth: 0 }}>{meta.label}</span>
                  </span>
                </td>
                <td className="num" style={{ width: 44, textAlign: 'center', color: b ? 'var(--text-primary)' : 'var(--text-faint)', fontWeight: b ? 600 : 400 }}>{b}</td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {phases && (
        <div>
          <div className="caption" style={{ marginBottom: 8 }}>{t('Por fases')}</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) repeat(3, 64px)', rowGap: 8, alignItems: 'center', fontSize: 12.5 }}>
            <span />
            {['opening', 'middlegame', 'endgame'].map((ph) => (
              <span key={ph} className="muted" style={{ textAlign: 'center', fontSize: 11.5 }}>{PHASE_META[ph]}</span>
            ))}
            {order.map((side) => (
              <div key={side} style={{ display: 'contents' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                  <span className={`piece-dot ${side}`} />
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--text-secondary)' }}>{players[side].name}</span>
                </span>
                {['opening', 'middlegame', 'endgame'].map((ph) => {
                  const v = phases[side]?.[ph];
                  return (
                    <span key={ph} className="mono" style={{ textAlign: 'center', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5, color: v == null ? 'var(--text-faint)' : 'var(--text-primary)' }}>
                      <span aria-hidden style={{ width: 7, height: 7, borderRadius: '50%', background: accTone(v), opacity: v == null ? 0.4 : 1 }} />
                      {v == null ? '—' : Math.round(v)}
                    </span>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      )}

      {moments.length > 0 && (
        <div>
          <div className="caption" style={{ marginBottom: 6 }}>{t('Momentos clave')}</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2, margin: '0 -8px' }}>
            {moments.map(({ m, why }) => (
              <button
                key={m.ply}
                onClick={() => onSeekMoment(m.ply)}
                style={{ display: 'flex', gap: 10, alignItems: 'flex-start', textAlign: 'left', padding: '8px', borderRadius: 8 }}
                className="moment"
              >
                <ClassIcon cls={m.class} size={18} style={{ marginTop: 1 }} />
                <span style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <span style={{ fontSize: 13.5, fontWeight: 550 }}>
                    <MoveLabel ply={m.ply} san={m.san} /> <span style={{ color: `var(${CLASS_META[m.class].cssVar})`, fontWeight: 500, fontSize: 12.5, marginLeft: 4 }}>{CLASS_META[m.class].label}</span>
                  </span>
                  {why?.body?.[0] && (
                    <span style={{ fontSize: 12.5, color: 'var(--text-muted)', lineHeight: 1.45 }}>
                      <Prose text={why.body[0]} />
                    </span>
                  )}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
