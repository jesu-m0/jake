// Spanish → English for the whole interface, one file per area. The key is the
// exact Spanish text passed to t() (see lib/i18n.js); the value keeps the same
// {placeholders}. tools/check-i18n.mjs finds missing or mismatched entries.

import { APP } from './en-app';
import { API } from './en-api';
import { PUZZLES } from './en-puzzles';
import { REVIEW } from './en-review';
import { COACH } from './en-coach';
import { PLAY } from './en-play';
import { TRAIN } from './en-train';
import { THEMES } from './en-themes';
import { BOTS } from './en-bots';

export const EN = { ...API, ...APP, ...PUZZLES, ...REVIEW, ...COACH, ...PLAY, ...TRAIN, ...THEMES, ...BOTS };
