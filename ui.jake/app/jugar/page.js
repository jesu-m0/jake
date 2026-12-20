'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Chess } from 'chess.js';
import { RequireAuth } from '@/components/RequireAuth';
import { AppHeader } from '@/components/AppHeader';
import { Prose } from '@/components/San';
import { Icon } from '@/components/Icon';
import { PlayBoard } from '@/components/PlayBoard';
import { GameBar } from '@/components/GameBar';
import { COACH, MascotAvatar } from '@/components/mascots';
import { BOTS, DEFAULT_BOT, FROM_LEVEL, TIERS, botById, botsOfTier, eloText } from '@/lib/bots';
import { t } from '@/lib/i18n';
import { Rich } from '@/components/Rich';

// Play against a bot running on the server and review the game with the coach when
// it's over (the same review as a chess.com game). The rivals are the bots of
// lib/bots.js — mascots with their own openings, tastes and typical slips,
// like chess.com's (2026-11-24) — from Beee (≈250, the Scholar's mate)
// to Stocki (Stockfish at full strength), in four tiers of a similar strength
// and different styles (2026-11-26).
// «Con entrenador» (the default, remembered per device) is chess.com's Play
// Coach: Tic-Tac comments every move of yours as you play — PlayBoard.js.
// Also the landing spot for "juega esta posición" links from the analysis
// board and the opening explorer (?fen=...&color=w|b).
//
// Two screens: the setup (rival, color, coach) and the game. The game is a
// game screen: no app header, no tab bar, just GameBar. «Rivales» goes back to
// the setup without dropping the game in progress (it stays mounted, hidden),
// so a slip of the thumb can be undone with «Volver».

function Play() {
  const params = useSearchParams();
  const startFen = useMemo(() => {
    const f = params.get('fen');
    if (!f) return null;
    try {
      new Chess(f);
      return f;
    } catch {
      return null;
    }
  }, [params]);
  const colorParam = params.get('color') === 'b' ? 'b' : params.get('color') === 'w' ? 'w' : null;

  const [bot, setBot] = useState(botById(DEFAULT_BOT));
  const [colorChoice, setColorChoice] = useState(colorParam || 'w'); // 'w' | 'b' | 'random'
  const [game, setGame] = useState(null); // { fen, userColor, bot, n } — n forces remounts
  const [setup, setSetup] = useState(true); // the setup screen is showing
  // Switchable mid-game: it only changes what the coach says from then on.
  const [coach, setCoach] = useState(true);
  useEffect(() => {
    if (localStorage.getItem('jake.coach') === 'off') setCoach(false);
    const saved = botById(localStorage.getItem('jake.bot')) || botById(FROM_LEVEL[localStorage.getItem('jake.level')]);
    if (saved) setBot(saved);
  }, []);
  function pickBot(b) {
    setBot(b);
    localStorage.setItem('jake.bot', b.id);
  }
  function pickCoach(on) {
    setCoach(on);
    localStorage.setItem('jake.coach', on ? 'on' : 'off');
  }

  function start() {
    const userColor = colorChoice === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : colorChoice;
    setGame((g) => ({ fen: startFen || new Chess().fen(), userColor, bot, n: (g?.n || 0) + 1 }));
    setSetup(false);
    window.scrollTo(0, 0);
  }
  function showSetup() {
    setSetup(true);
    window.scrollTo(0, 0);
  }
  function resume() {
    setSetup(false);
    window.scrollTo(0, 0);
  }
  // Same rival, same colour, from the start: a fresh board.
  function restart() {
    setGame((g) => (g ? { ...g, n: g.n + 1 } : g));
  }

  const playing = !!game && !setup;

  return (
    <>
      {!playing && <AppHeader />}
      <div className={playing ? 'game-screen' : undefined}>
        <div className="shell">
          {!playing && (
            <Setup
              bot={bot}
              onBot={pickBot}
              colorChoice={colorChoice}
              onColor={setColorChoice}
              colorParam={colorParam}
              coach={coach}
              onCoach={pickCoach}
              startFen={startFen}
              onStart={start}
              onResume={game ? resume : null}
              resumeBot={game?.bot}
            />
          )}
          {game && (
            <div hidden={setup}>
              <GameBar onBack={showSetup} backLabel={t('Rivales')}>
                <button
                  className="btn btn-sm btn-ghost play-switch"
                  onClick={() => pickCoach(!coach)}
                  role="switch"
                  aria-checked={coach}
                  title={coach ? t('Quitar el entrenador') : t('Poner el entrenador')}
                >
                  {t('Entrenador')} <span className="switch" aria-hidden />
                </button>
                <button className="btn btn-sm btn-ghost btn-icon" onClick={restart} title={t('Empezar otra vez contra el mismo rival')} aria-label={t('Empezar otra vez')}>
                  <Icon name="retry" size={16} />
                </button>
              </GameBar>
              <PlayBoard
                key={game.n}
                startFen={game.fen}
                userColor={game.userColor}
                bot={game.bot}
                reviewable
                coach={coach}
                split
                active={!setup}
                onNew={showSetup}
              />
            </div>
          )}
        </div>
      </div>
    </>
  );
}

// The setup. The rival is the big choice, so it gets the stage: the picked bot
// big, with its greeting, how it plays and — from Tic-Tac, the coach — how to
// beat it. Below, the tiers as tabs (opening on the picked bot's) and that
// tier's bots as a grid of faces; «Otro» picks another of the same tier.
// Then colour, coach and «Empezar».
function Setup({ bot, onBot, colorChoice, onColor, colorParam, coach, onCoach, startFen, onStart, onResume, resumeBot }) {
  const [tierView, setTierView] = useState(null); // a tab looked at; null = the picked bot's
  const tier = TIERS.find((x) => x.id === (tierView || bot.tier)) || TIERS[0];
  const list = botsOfTier(tier.id);
  // «Otro»: another bot of the tier on show, never the one already picked.
  function another() {
    const pool = list.filter((b) => b.id !== bot.id);
    if (pool.length) onBot(pool[Math.floor(Math.random() * pool.length)]);
  }
  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">{t('Jugar')}</h1>
          <p className="page-sub">{t('{n} rivales en cuatro niveles: en cada uno, fuerza parecida y estilos muy distintos.', { n: BOTS.length })}</p>
        </div>
      </div>

      {onResume && (
        <div className="banner play-resume">
          {resumeBot && <MascotAvatar id={resumeBot.mascot} size={26} />}
          <span><Rich text={t('Tienes una partida contra **{name}**.', { name: resumeBot?.name })} /></span>
          <button className="btn btn-sm" onClick={onResume}>
            {t('Volver a ella')} <Icon name="arrow-right" />
          </button>
        </div>
      )}

      <div className="bot-setup">
        <BotHero bot={bot} />

        <div className="card card-pad play-setup">
          <div>
            <div className="bot-rival-head">
              <div className="caption">{t('Rival')}</div>
              {list.length > 1 && (
                <button type="button" className="btn btn-sm btn-ghost" onClick={another} title={t('Otro rival de nivel {tier}', { tier: t(tier.label) })}>
                  <Icon name="shuffle" size={14} /> {t('Otro')}
                </button>
              )}
            </div>
            <div className="bot-tiers" role="tablist" aria-label={t('Nivel')}>
              {TIERS.map((tr) => (
                <button
                  key={tr.id}
                  type="button"
                  role="tab"
                  aria-selected={tier.id === tr.id}
                  className={`bot-tier ${bot.tier === tr.id ? 'has-pick' : ''}`}
                  onClick={() => setTierView(tr.id)}
                >
                  <span className="bot-tier-name">{t(tr.label)}</span>
                  <span className="bot-tier-range">{tr.range}</span>
                </button>
              ))}
            </div>
            <p className="bot-tier-blurb">{t(tier.blurb)}</p>
            <div className="bot-grid" role="radiogroup" aria-label={t('Rivales de nivel {tier}', { tier: t(tier.label) })} key={tier.id}>
              {list.map((b, i) => (
                <button key={b.id} type="button" role="radio" className="bot-tile" onClick={() => onBot(b)} aria-checked={bot.id === b.id} style={{ '--i': i }}>
                  <MascotAvatar id={b.mascot} size={46} delay={i * 0.37} mood={bot.id === b.id ? 'happy' : 'idle'} />
                  <span className="bot-tile-name">{b.name}</span>
                  <span className="bot-tile-style">{t(b.style)}</span>
                  <span className="bot-tile-elo">{eloText(b)}</span>
                </button>
              ))}
            </div>
          </div>
          {!colorParam && (
            <div>
              <div className="caption" style={{ marginBottom: 8 }}>{t('Juegas con')}</div>
              <div className="tabs tabs-block">
                {[['w', 'Blancas'], ['b', 'Negras'], ['random', 'Al azar']].map(([k, label]) => (
                  <button key={k} className={colorChoice === k ? 'active' : ''} onClick={() => onColor(k)}>
                    {k !== 'random' && <span className={`piece-dot ${k === 'w' ? 'white' : 'black'}`} />}
                    {t(label)}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div>
            <div className="caption" style={{ marginBottom: 8 }}>{t('Entrenador')}</div>
            <div className="tabs tabs-block">
              <button className={coach ? 'active' : ''} onClick={() => onCoach(true)}>{t('Con Tic-Tac')}</button>
              <button className={!coach ? 'active' : ''} onClick={() => onCoach(false)}>{t('Sin ayuda')}</button>
            </div>
            <p className="muted" style={{ fontSize: 12, marginTop: 6, lineHeight: 1.45 }}>
              {coach
                ? t('Comenta tus jugadas, avisa de lo que está en peligro y te deja deshacer los errores.')
                : t('Una partida normal. Al acabar puedes revisarla igual.')}
            </p>
          </div>
          {startFen && (
            <div className="banner" style={{ fontSize: 12.5 }}>
              <Icon name="info" size={14} />{' '}
              {colorParam === 'w' ? t('Empiezas desde una posición elegida · con blancas. Los bots no usan sus aperturas.')
                : colorParam === 'b' ? t('Empiezas desde una posición elegida · con negras. Los bots no usan sus aperturas.')
                  : t('Empiezas desde una posición elegida. Los bots no usan sus aperturas.')}
            </div>
          )}
          <button className="btn btn-primary btn-lg btn-block play-start" onClick={onStart}>
            {startFen ? t('Jugar esta posición') : onResume ? t('Empezar otra contra {name}', { name: bot.name }) : t('Jugar contra {name}', { name: bot.name })}
          </button>
        </div>
      </div>
    </>
  );
}

// The picked bot, big: it says hello, then who it is, how it plays and the
// coach's tip to beat it. Picking another makes the new one jump in.
function BotHero({ bot }) {
  return (
    <div className="card bot-hero" key={bot.id}>
      <div className="bot-hero-stage">
        <MascotAvatar id={bot.mascot} mood="happy" size={132} jumpKey={bot.id} className="bot-hero-art" />
        <div className="bot-hero-say">{t(bot.talk.hello[0])}</div>
      </div>
      <div className="bot-hero-body">
        <div className="bot-hero-name">
          <span>{bot.name}</span>
          <span className="bot-hero-elo">{eloText(bot)} · {t(TIERS.find((x) => x.id === bot.tier)?.label)}</span>
        </div>
        <div className="bot-hero-style">{t(bot.style)}</div>
        <p className="bot-hero-bio">{t(bot.bio)}</p>
        <div className="bot-traits">
          {bot.traits.map((x) => <span key={x} className="bot-trait">{t(x)}</span>)}
        </div>
      </div>
      <div className="bot-tip">
        <MascotAvatar id={COACH} mood="think" size={30} />
        <p><b>{t('Cómo ganarle.')}</b> <Prose text={t(bot.tip)} /></p>
      </div>
    </div>
  );
}

export default function Page() {
  return (
    <RequireAuth>
      <Suspense
        fallback={(
          <>
            <AppHeader />
            <div className="center-pad"><div className="spinner" /></div>
          </>
        )}
      >
        <Play />
      </Suspense>
    </RequireAuth>
  );
}
