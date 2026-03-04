/**
 * Sol Chess - Complete Chess Engine
 * Full move validation, check/checkmate detection, and game state management.
 * Designed to run on both client devices for move validation.
 */

export type PieceColor = 'white' | 'black';
export type PieceType = 'K' | 'Q' | 'R' | 'B' | 'N' | 'P';

export interface Piece {
  type: PieceType;
  color: PieceColor;
}

export interface Position {
  row: number;
  col: number;
}

export interface Move {
  from: Position;
  to: Position;
  piece: Piece;
  captured?: Piece;
  promotion?: PieceType;
  isCastle?: 'kingside' | 'queenside';
  isEnPassant?: boolean;
  notation?: string;
}

export interface CastlingRights {
  whiteKingside: boolean;
  whiteQueenside: boolean;
  blackKingside: boolean;
  blackQueenside: boolean;
}

export interface GameState {
  board: (Piece | null)[][];
  turn: PieceColor;
  castling: CastlingRights;
  enPassant: Position | null;
  moveHistory: Move[];
  halfMoveClock: number; // for 50-move rule
  fullMoveNumber: number;
  status: GameStatus;
  check: PieceColor | null;
}

export type GameStatus =
  | 'playing'
  | 'checkmate_white' // white wins
  | 'checkmate_black' // black wins
  | 'stalemate'
  | 'draw_50_move'
  | 'draw_insufficient'
  | 'draw_agreement'
  | 'resigned_white' // black wins by resignation
  | 'resigned_black' // white wins by resignation
  | 'timeout_white' // black wins on time
  | 'timeout_black'; // white wins on time

// Unicode piece symbols
export const PIECE_SYMBOLS: Record<string, string> = {
  'K_white': '♔', 'Q_white': '♕', 'R_white': '♖',
  'B_white': '♗', 'N_white': '♘', 'P_white': '♙',
  'K_black': '♚', 'Q_black': '♛', 'R_black': '♜',
  'B_black': '♝', 'N_black': '♞', 'P_black': '♟',
};

export function getPieceSymbol(piece: Piece): string {
  return PIECE_SYMBOLS[`${piece.type}_${piece.color}`] || '?';
}

// ============================================================
// BOARD INITIALIZATION
// ============================================================

const INITIAL_BACK_RANK: PieceType[] = ['R', 'N', 'B', 'Q', 'K', 'B', 'N', 'R'];

export function createInitialBoard(): (Piece | null)[][] {
  const board: (Piece | null)[][] = Array(8).fill(null).map(() => Array(8).fill(null));

  // Black pieces (top)
  for (let c = 0; c < 8; c++) {
    board[0][c] = { type: INITIAL_BACK_RANK[c], color: 'black' };
    board[1][c] = { type: 'P', color: 'black' };
  }

  // White pieces (bottom)
  for (let c = 0; c < 8; c++) {
    board[7][c] = { type: INITIAL_BACK_RANK[c], color: 'white' };
    board[6][c] = { type: 'P', color: 'white' };
  }

  return board;
}

export function createInitialGameState(): GameState {
  return {
    board: createInitialBoard(),
    turn: 'white',
    castling: {
      whiteKingside: true,
      whiteQueenside: true,
      blackKingside: true,
      blackQueenside: true,
    },
    enPassant: null,
    moveHistory: [],
    halfMoveClock: 0,
    fullMoveNumber: 1,
    status: 'playing',
    check: null,
  };
}

// ============================================================
// UTILITY
// ============================================================

function cloneBoard(board: (Piece | null)[][]): (Piece | null)[][] {
  return board.map(row => row.map(cell => (cell ? { ...cell } : null)));
}

function inBounds(r: number, c: number): boolean {
  return r >= 0 && r < 8 && c >= 0 && c < 8;
}

function isAlly(piece: Piece | null, color: PieceColor): boolean {
  return piece !== null && piece.color === color;
}

function isEnemy(piece: Piece | null, color: PieceColor): boolean {
  return piece !== null && piece.color !== color;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

export function toAlgebraic(pos: Position): string {
  return `${FILES[pos.col]}${RANKS[pos.row]}`;
}

export function fromAlgebraic(notation: string): Position {
  return {
    col: FILES.indexOf(notation[0]),
    row: RANKS.indexOf(notation[1]),
  };
}

// ============================================================
// MOVE GENERATION
// ============================================================

function getPseudoLegalMoves(
  board: (Piece | null)[][],
  row: number,
  col: number,
  enPassant: Position | null,
  castling: CastlingRights,
): Position[] {
  const piece = board[row][col];
  if (!piece) return [];

  const moves: Position[] = [];
  const color = piece.color;
  const dir = color === 'white' ? -1 : 1;

  const addIfValid = (r: number, c: number) => {
    if (inBounds(r, c) && !isAlly(board[r][c], color)) {
      moves.push({ row: r, col: c });
    }
  };

  const addSlide = (dr: number, dc: number) => {
    let r = row + dr, c = col + dc;
    while (inBounds(r, c)) {
      if (board[r][c]) {
        if (isEnemy(board[r][c], color)) moves.push({ row: r, col: c });
        break;
      }
      moves.push({ row: r, col: c });
      r += dr; c += dc;
    }
  };

  switch (piece.type) {
    case 'P': {
      // Forward
      if (inBounds(row + dir, col) && !board[row + dir][col]) {
        moves.push({ row: row + dir, col });
        const startRow = color === 'white' ? 6 : 1;
        if (row === startRow && !board[row + 2 * dir][col]) {
          moves.push({ row: row + 2 * dir, col });
        }
      }
      // Captures
      for (const dc of [-1, 1]) {
        const nr = row + dir, nc = col + dc;
        if (inBounds(nr, nc)) {
          if (isEnemy(board[nr][nc], color)) {
            moves.push({ row: nr, col: nc });
          }
          if (enPassant && enPassant.row === nr && enPassant.col === nc) {
            moves.push({ row: nr, col: nc });
          }
        }
      }
      break;
    }
    case 'N':
      for (const [dr, dc] of [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]) {
        addIfValid(row + dr, col + dc);
      }
      break;
    case 'B':
      for (const [dr, dc] of [[-1,-1],[-1,1],[1,-1],[1,1]]) addSlide(dr, dc);
      break;
    case 'R':
      for (const [dr, dc] of [[-1,0],[1,0],[0,-1],[0,1]]) addSlide(dr, dc);
      break;
    case 'Q':
      for (const [dr, dc] of [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]]) addSlide(dr, dc);
      break;
    case 'K': {
      for (const [dr, dc] of [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]]) {
        addIfValid(row + dr, col + dc);
      }
      // Castling
      const rank = color === 'white' ? 7 : 0;
      if (row === rank && col === 4) {
        const ks = color === 'white' ? castling.whiteKingside : castling.blackKingside;
        if (ks && !board[rank][5] && !board[rank][6] && board[rank][7]?.type === 'R' && board[rank][7]?.color === color) {
          if (!isSquareAttacked(board, rank, 4, color) &&
              !isSquareAttacked(board, rank, 5, color) &&
              !isSquareAttacked(board, rank, 6, color)) {
            moves.push({ row: rank, col: 6 });
          }
        }
        const qs = color === 'white' ? castling.whiteQueenside : castling.blackQueenside;
        if (qs && !board[rank][3] && !board[rank][2] && !board[rank][1] && board[rank][0]?.type === 'R' && board[rank][0]?.color === color) {
          if (!isSquareAttacked(board, rank, 4, color) &&
              !isSquareAttacked(board, rank, 3, color) &&
              !isSquareAttacked(board, rank, 2, color)) {
            moves.push({ row: rank, col: 2 });
          }
        }
      }
      break;
    }
  }

  return moves;
}

function isSquareAttacked(board: (Piece | null)[][], row: number, col: number, byColor: PieceColor): boolean {
  const enemy = byColor === 'white' ? 'black' : 'white';
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (p && p.color === enemy) {
        // Use simplified attack check (no castling in attack checks)
        const attacks = getPseudoLegalMoves(board, r, c, null, {
          whiteKingside: false, whiteQueenside: false,
          blackKingside: false, blackQueenside: false,
        });
        if (attacks.some(a => a.row === row && a.col === col)) return true;
      }
    }
  }
  return false;
}

function findKing(board: (Piece | null)[][], color: PieceColor): Position | null {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (p && p.type === 'K' && p.color === color) return { row: r, col: c };
    }
  }
  return null;
}

function isInCheck(board: (Piece | null)[][], color: PieceColor): boolean {
  const king = findKing(board, color);
  if (!king) return false;
  return isSquareAttacked(board, king.row, king.col, color);
}

function applyMoveToBoard(
  board: (Piece | null)[][],
  from: Position,
  to: Position,
  enPassant: Position | null,
  promotion?: PieceType,
): (Piece | null)[][] {
  const nb = cloneBoard(board);
  const piece = nb[from.row][from.col]!;

  // En passant capture
  if (piece.type === 'P' && enPassant && to.row === enPassant.row && to.col === enPassant.col) {
    nb[from.row][to.col] = null;
  }

  // Castling - move rook
  if (piece.type === 'K' && Math.abs(to.col - from.col) === 2) {
    const rank = from.row;
    if (to.col === 6) { nb[rank][5] = nb[rank][7]; nb[rank][7] = null; }
    if (to.col === 2) { nb[rank][3] = nb[rank][0]; nb[rank][0] = null; }
  }

  nb[to.row][to.col] = promotion
    ? { type: promotion, color: piece.color }
    : piece;
  nb[from.row][from.col] = null;

  return nb;
}

// ============================================================
// PUBLIC API
// ============================================================

/**
 * Get all legal moves for a piece at the given position
 */
export function getLegalMoves(state: GameState, row: number, col: number): Position[] {
  const piece = state.board[row][col];
  if (!piece || piece.color !== state.turn) return [];

  const pseudo = getPseudoLegalMoves(state.board, row, col, state.enPassant, state.castling);

  return pseudo.filter(to => {
    const newBoard = applyMoveToBoard(state.board, { row, col }, to, state.enPassant);
    return !isInCheck(newBoard, state.turn);
  });
}

/**
 * Check if a player has any legal moves
 */
export function hasAnyLegalMoves(state: GameState, color: PieceColor): boolean {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = state.board[r][c];
      if (p && p.color === color) {
        const tempState = { ...state, turn: color };
        if (getLegalMoves(tempState, r, c).length > 0) return true;
      }
    }
  }
  return false;
}

/**
 * Execute a move and return the new game state
 */
export function executeMove(
  state: GameState,
  from: Position,
  to: Position,
  promotion?: PieceType,
): GameState {
  const piece = state.board[from.row][from.col];
  if (!piece) throw new Error('No piece at source position');

  const captured = state.board[to.row][to.col];
  const isEnPassantCapture = piece.type === 'P' && state.enPassant &&
    to.row === state.enPassant.row && to.col === state.enPassant.col;
  const epCaptured = isEnPassantCapture ? state.board[from.row][to.col] : null;

  // Apply the move
  const newBoard = applyMoveToBoard(state.board, from, to, state.enPassant, promotion);

  // Update castling rights
  const newCastling = { ...state.castling };
  if (piece.type === 'K') {
    if (piece.color === 'white') {
      newCastling.whiteKingside = false;
      newCastling.whiteQueenside = false;
    } else {
      newCastling.blackKingside = false;
      newCastling.blackQueenside = false;
    }
  }
  if (piece.type === 'R') {
    if (from.row === 7 && from.col === 0) newCastling.whiteQueenside = false;
    if (from.row === 7 && from.col === 7) newCastling.whiteKingside = false;
    if (from.row === 0 && from.col === 0) newCastling.blackQueenside = false;
    if (from.row === 0 && from.col === 7) newCastling.blackKingside = false;
  }
  // If a rook is captured on its starting square
  if (to.row === 7 && to.col === 0) newCastling.whiteQueenside = false;
  if (to.row === 7 && to.col === 7) newCastling.whiteKingside = false;
  if (to.row === 0 && to.col === 0) newCastling.blackQueenside = false;
  if (to.row === 0 && to.col === 7) newCastling.blackKingside = false;

  // Update en passant
  let newEnPassant: Position | null = null;
  if (piece.type === 'P' && Math.abs(to.row - from.row) === 2) {
    newEnPassant = { row: (from.row + to.row) / 2, col: from.col };
  }

  // Build move record
  const move: Move = {
    from,
    to,
    piece,
    captured: captured || epCaptured || undefined,
    promotion,
    isCastle: piece.type === 'K' && Math.abs(to.col - from.col) === 2
      ? (to.col === 6 ? 'kingside' : 'queenside')
      : undefined,
    isEnPassant: isEnPassantCapture || undefined,
  };

  // Build notation
  move.notation = buildNotation(state.board, move, newBoard);

  const nextTurn: PieceColor = state.turn === 'white' ? 'black' : 'white';

  // Half-move clock for 50-move rule
  const newHalfMoveClock = (piece.type === 'P' || captured || epCaptured)
    ? 0
    : state.halfMoveClock + 1;

  const newFullMoveNumber = state.turn === 'black'
    ? state.fullMoveNumber + 1
    : state.fullMoveNumber;

  // Check game status
  const inCheck = isInCheck(newBoard, nextTurn);
  const newState: GameState = {
    board: newBoard,
    turn: nextTurn,
    castling: newCastling,
    enPassant: newEnPassant,
    moveHistory: [...state.moveHistory, move],
    halfMoveClock: newHalfMoveClock,
    fullMoveNumber: newFullMoveNumber,
    status: 'playing',
    check: inCheck ? nextTurn : null,
  };

  const hasMoves = hasAnyLegalMoves(newState, nextTurn);

  if (inCheck && !hasMoves) {
    newState.status = state.turn === 'white' ? 'checkmate_white' : 'checkmate_black';
  } else if (!inCheck && !hasMoves) {
    newState.status = 'stalemate';
  } else if (newHalfMoveClock >= 100) {
    newState.status = 'draw_50_move';
  } else if (isInsufficientMaterial(newBoard)) {
    newState.status = 'draw_insufficient';
  }

  return newState;
}

/**
 * Check for insufficient material (K vs K, K+B vs K, K+N vs K)
 */
function isInsufficientMaterial(board: (Piece | null)[][]): boolean {
  const pieces: Piece[] = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (board[r][c]) pieces.push(board[r][c]!);
    }
  }

  if (pieces.length === 2) return true; // K vs K
  if (pieces.length === 3) {
    const nonKing = pieces.find(p => p.type !== 'K');
    if (nonKing && (nonKing.type === 'B' || nonKing.type === 'N')) return true;
  }
  return false;
}

/**
 * Build algebraic notation for a move
 */
function buildNotation(
  board: (Piece | null)[][],
  move: Move,
  newBoard: (Piece | null)[][],
): string {
  if (move.isCastle === 'kingside') return 'O-O';
  if (move.isCastle === 'queenside') return 'O-O-O';

  let n = '';
  if (move.piece.type !== 'P') n += move.piece.type;
  if (move.captured) {
    if (move.piece.type === 'P') n += FILES[move.from.col];
    n += 'x';
  }
  n += toAlgebraic(move.to);
  if (move.promotion) n += '=' + move.promotion;

  const nextColor: PieceColor = move.piece.color === 'white' ? 'black' : 'white';
  if (isInCheck(newBoard, nextColor)) {
    // Check if it's checkmate
    const tempState: GameState = {
      board: newBoard,
      turn: nextColor,
      castling: { whiteKingside: false, whiteQueenside: false, blackKingside: false, blackQueenside: false },
      enPassant: null,
      moveHistory: [],
      halfMoveClock: 0,
      fullMoveNumber: 0,
      status: 'playing',
      check: nextColor,
    };
    n += hasAnyLegalMoves(tempState, nextColor) ? '+' : '#';
  }

  return n;
}

/**
 * Get the game result string
 */
export function getGameResult(status: GameStatus): string {
  switch (status) {
    case 'playing': return '';
    case 'checkmate_white': return 'Checkmate! White wins!';
    case 'checkmate_black': return 'Checkmate! Black wins!';
    case 'stalemate': return 'Stalemate - Draw!';
    case 'draw_50_move': return 'Draw by 50-move rule';
    case 'draw_insufficient': return 'Draw - Insufficient material';
    case 'draw_agreement': return 'Draw by agreement';
    case 'resigned_white': return 'White resigned - Black wins!';
    case 'resigned_black': return 'Black resigned - White wins!';
    case 'timeout_white': return 'White ran out of time - Black wins!';
    case 'timeout_black': return 'Black ran out of time - White wins!';
  }
}

/**
 * Determine the winner color from game status
 */
export function getWinner(status: GameStatus): PieceColor | null {
  switch (status) {
    case 'checkmate_white':
    case 'resigned_black':
    case 'timeout_black':
      return 'white';
    case 'checkmate_black':
    case 'resigned_white':
    case 'timeout_white':
      return 'black';
    default:
      return null;
  }
}

/**
 * Serialize game state for network transmission
 */
export function serializeGameState(state: GameState): string {
  return JSON.stringify({
    board: state.board,
    turn: state.turn,
    castling: state.castling,
    enPassant: state.enPassant,
    moveHistory: state.moveHistory.map(m => ({
      from: m.from,
      to: m.to,
      promotion: m.promotion,
      notation: m.notation,
    })),
    halfMoveClock: state.halfMoveClock,
    fullMoveNumber: state.fullMoveNumber,
    status: state.status,
  });
}
