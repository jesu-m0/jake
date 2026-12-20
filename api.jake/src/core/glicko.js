// Glicko-2 (Glickman, http://www.glicko.net/glicko/glicko2.pdf) for the puzzle
// rating, one puzzle = one rating period, like Lichess. The puzzle is the
// opponent and keeps its own rating (a Lichess sample: their ratings come from
// millions of attempts, a family's few hundred would only add noise).
//
// A new player starts at 800 with a wide deviation, so the first dozen puzzles
// move the rating a lot and it settles fast — 1500 (Lichess' default) is far
// above a beginner and the first sessions would be all red.

const SCALE = 173.7178;
const TAU = 0.75;
const START = { rating: 800, rd: 200, vol: 0.09 };
const MIN_RD = 45;
const MAX_RD = 350;
// Pure Glicko swings ±250 on a surprising result while the deviation is wide
// (failing a 400 at 800 cost 242 in a test). For a family app that reads as a
// punishment, so one puzzle moves the rating 50 at most, either way.
const MAX_DELTA = 50;
// Above this the rating is still "provisional" (shown with a ?).
const PROVISIONAL_RD = 110;

function update(player, oppRating, oppRd, score) {
  const mu = (player.rating - 1500) / SCALE;
  const phi = player.rd / SCALE;
  const sigma = player.vol;
  const muJ = (oppRating - 1500) / SCALE;
  const phiJ = oppRd / SCALE;

  const g = 1 / Math.sqrt(1 + (3 * phiJ * phiJ) / (Math.PI * Math.PI));
  const e = 1 / (1 + Math.exp(-g * (mu - muJ)));
  const v = 1 / (g * g * e * (1 - e));
  const delta = v * g * (score - e);

  // New volatility (Illinois algorithm, step 5 of the paper).
  const a = Math.log(sigma * sigma);
  const f = (x) => {
    const ex = Math.exp(x);
    return (ex * (delta * delta - phi * phi - v - ex)) / (2 * (phi * phi + v + ex) ** 2) - (x - a) / (TAU * TAU);
  };
  let A = a;
  let B;
  if (delta * delta > phi * phi + v) {
    B = Math.log(delta * delta - phi * phi - v);
  } else {
    let k = 1;
    while (f(a - k * TAU) < 0 && k < 100) k++;
    B = a - k * TAU;
  }
  let fA = f(A);
  let fB = f(B);
  for (let i = 0; i < 100 && Math.abs(B - A) > 1e-6; i++) {
    const C = A + ((A - B) * fA) / (fB - fA);
    const fC = f(C);
    if (fC * fB <= 0) {
      A = B;
      fA = fB;
    } else {
      fA /= 2;
    }
    B = C;
    fB = fC;
  }
  const sigmaNew = Math.exp(A / 2);
  const phiStar = Math.sqrt(phi * phi + sigmaNew * sigmaNew);
  const phiNew = 1 / Math.sqrt(1 / (phiStar * phiStar) + 1 / v);
  const muNew = mu + phiNew * phiNew * g * (score - e);

  const raw = muNew * SCALE + 1500;
  return {
    rating: Math.max(100, player.rating + Math.max(-MAX_DELTA, Math.min(MAX_DELTA, raw - player.rating))),
    rd: Math.min(MAX_RD, Math.max(MIN_RD, phiNew * SCALE)),
    vol: Math.min(0.2, sigmaNew),
  };
}

module.exports = { update, START, PROVISIONAL_RD, MAX_DELTA };
