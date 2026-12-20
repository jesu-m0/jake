// Game phase of the position the mover was looking at. Opening = the first 10
// full moves; endgame = 6 or fewer non-pawn, non-king pieces on the board (the
// usual heuristic); middlegame = the rest. Shared by the review (per-phase
// accuracy in core/analyze.js) and /insights, so both split a game the same way.
function phaseOf(fenBefore, ply) {
  const board = fenBefore.split(' ')[0];
  const pieces = (board.match(/[nbrqNBRQ]/g) || []).length;
  if (pieces <= 6) return 'endgame';
  if (ply <= 20) return 'opening';
  return 'middlegame';
}

module.exports = { phaseOf };
