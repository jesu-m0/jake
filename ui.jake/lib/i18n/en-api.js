// The API's error messages (api.jake answers in Spanish); lib/api.js passes
// them through t() before any screen shows them.

export const API = {
  'error interno': 'internal error',
  'no encontrado': 'not found',
  'no hay sesión': 'not signed in',
  'usuario no encontrado': 'user not found',
  'no tienes acceso a Jake': "you don't have access to Jake",
  'el proxy no ha dicho quién eres': "the proxy didn't say who you are",
  'nombre de usuario no válido': 'invalid username',
  'ese usuario no existe en chess.com': "that user doesn't exist on chess.com",
  'primero vincula tu cuenta de chess.com': 'link your chess.com account first',
  'partida no encontrada': 'game not found',
  'sin análisis': 'no analysis yet',
  'solo puedes borrar partidas que hayas importado tú': 'you can only delete games you imported',
  'pega el PGN de la partida': "paste the game's PGN",
  'ese PGN es demasiado largo para una sola partida': 'that PGN is too long for a single game',
  'no se entiende ese PGN: copia la partida entera desde chess.com (Compartir → PGN)':
    "can't read that PGN: copy the whole game from chess.com (Share → PGN)",
  'la partida no tiene jugadas suficientes para revisarla': 'the game is too short to review',
  'posición (FEN) no válida': 'invalid position (FEN)',
  'secuencia de jugadas no válida': 'invalid move sequence',
  'la base de datos de aperturas está saturada; prueba en unos segundos':
    'the opening database is busy; try again in a few seconds',
  'Lichess rechazó el token del explorador (revisa LICHESS_TOKEN)': 'Lichess rejected the explorer token (check LICHESS_TOKEN)',
  'el explorador de aperturas está desactivado': 'the opening explorer is turned off',
  'Preparando los puzles…': 'Preparing the puzzles…',
  'puzle desconocido': 'unknown puzzle',
  'hoy no hay puzle': 'no puzzle today',
  'nivel desconocido': 'unknown level',
  'este nivel todavía está cerrado': 'this level is still locked',
  'no quedan puzles para este nivel': 'no puzzles left for this level',
  'no quedan puzles de este tipo': 'no puzzles of this kind left',
  'partida de puzles desconocida': 'unknown puzzle run',
  'esa partida de puzles ya terminó': 'that puzzle run is already over',
  'ese puzle no es de esta partida': "that puzzle isn't part of this run",
};
