'use client';

import { useEffect, useLayoutEffect, useState } from 'react';
import { Actions, EvalPill } from './CoachCard';
import { ClassIcon } from './ClassIcon';
import { Icon } from './Icon';
import { Prose } from './San';
import { COACH, MascotAvatar, moodForClass } from './mascots';
import { CLASS_META } from '@/lib/format';
import { REVIEW_STYLES, setReviewUi, useReviewUi } from '@/lib/reviewUi';
import './review.css';
import { t } from '@/lib/i18n';

// The review's coach, two ways (lib/reviewUi.js): «Por jugada» is CoachCard
// itself; «Comentada» is NoteBar over AnnotatedGame. Both take the card the page
// builds — { cls, icon, title, body, ev, better, children, actions, note, mood }.

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;
const faceFor = (cls, icon, mood) => mood || (icon === 'search' ? 'think' : moodForClass(cls));
const tone = (cls) => (CLASS_META[cls] ? `var(${CLASS_META[cls].cssVar})` : 'var(--border-strong)');

// ── «Comentada»: the bar over the annotated game, for the move on the board ──
export function NoteBar({ cls, icon, title, ev, actions = [], mood = null }) {
  return (
    <div className="annbar" style={{ '--c': tone(cls) }}>
      <div className="annbar-head">
        <span className="coach-who annbar-who" aria-hidden="true">
          <MascotAvatar id={COACH} mood={faceFor(cls, icon, mood)} size={32} jumpKey={title} />
          {cls && <span className="coach-who-badge"><ClassIcon cls={cls} size={14} /></span>}
        </span>
        <div className="annbar-title"><Prose text={title} /></div>
        <EvalPill ev={ev} />
      </div>
      <Actions actions={actions} className="annbar-actions" />
    </div>
  );
}

// ── the switch, at the right of the panel's tabs ───────────────────────────
// Two options in sight instead of a menu («una manera fácil e intuitiva
// de cambiar entre ellas»). The key e flips it too.
export function ViewSwitch() {
  const ui = useReviewUi();
  return (
    <div className="view-switch" role="radiogroup" aria-label={t('Cómo ver la revisión')}>
      {REVIEW_STYLES.map((st) => (
        <button
          key={st.id}
          type="button"
          role="radio"
          aria-checked={ui === st.id}
          className={ui === st.id ? 'on' : ''}
          title={t('{hint} (tecla e)', { hint: t(st.hint) })}
          onClick={() => setReviewUi(st.id)}
        >
          <Icon name={st.icon} size={14} />
          {t(st.label)}
        </button>
      ))}
    </div>
  );
}

// ── on a phone, the slot fills the screen down to the bar ───────────────────
// Under the sticky board there is room for exactly one thing; the slot takes
// all of it, so the explanation never needs the page to scroll (and, being of
// fixed height, never moves what's below). The height is measured once per
// layout — against 100svh, the viewport with the browser's bars shown — and
// not when the bars slide away mid-scroll, or the slot would grow under the
// finger. Wide screens: null, the CSS height holds.
export function useFitHeight(el, { min = 170 } = {}) {
  const [h, setH] = useState(null);
  useIsoLayoutEffect(() => {
    if (!el) return undefined;
    const narrow = window.matchMedia('(max-width: 959px)');
    const probe = document.createElement('div');
    probe.style.cssText = 'position:fixed;top:0;left:0;width:0;height:100svh;visibility:hidden;pointer-events:none';
    document.body.appendChild(probe);
    const measure = () => {
      if (!narrow.matches) { setH(null); return; }
      const view = probe.offsetHeight || window.innerHeight;
      const top = el.getBoundingClientRect().top + window.scrollY;
      const bar = document.querySelector('.review-board .controls');
      const fixed = bar && getComputedStyle(bar).position === 'fixed' ? bar.getBoundingClientRect().height : 0;
      setH(Math.max(min, Math.floor(view - top - fixed - 10)));
    };
    measure();
    let width = window.innerWidth;
    const onResize = () => { if (window.innerWidth !== width) { width = window.innerWidth; measure(); } };
    const ro = new ResizeObserver(measure);
    ro.observe(el.closest('.review-wrap') || document.body);
    window.addEventListener('resize', onResize);
    narrow.addEventListener('change', measure);
    return () => {
      ro.disconnect();
      probe.remove();
      window.removeEventListener('resize', onResize);
      narrow.removeEventListener('change', measure);
    };
  }, [el, min]);
  return h;
}
