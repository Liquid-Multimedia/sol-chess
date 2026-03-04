# Sol Chess — Technical Architecture

## Overview

Sol Chess is a three-layer system: a React Native mobile frontend, a game server (planned), and a Solana on-chain program handling all financial logic.

## On-Chain Program (Anchor/Rust)

### Match Lifecycle

```
create_match (Player A deposits wager)
      │
      ▼
join_match (Player B deposits matching wager)
      │
      ▼
  Game Plays (off-chain, validated by server)
      │
      ├─── Win ──→ claim_victory (winner gets pot - 10% fee)
      ├─── Draw ──→ declare_draw (both refunded - 1% fee each)
      └─── Cancel ──→ cancel_match (full refund, pre-game only)
```

### Tournament Lifecycle

```
create_tournament (admin sets entry fee, player cap)
      │
      ▼
register_tournament (players pay entry, fill slots)
      │
      ▼
start_tournament (triggered when bracket is full or timer expires)
      │
      ▼
  Rounds play (advance_round reports each match winner)
      │
      ├─── Draw ──→ 1-min blitz tiebreak → 30s Armageddon
      │
      ▼
claim_tournament_prize (champion gets pool - platform fee)
```

### Account Structure

| Account | Seeds | Description |
|---------|-------|-------------|
| MatchAccount | `[b"match", creator.key()]` | Stores match state, players, wager |
| MatchVault | `[b"vault", match.key()]` | PDA holding escrowed SOL |
| TournamentAccount | `[b"tournament", id]` | Bracket state, players, rounds |
| TournamentVault | `[b"tvault", tournament.key()]` | PDA holding tournament pool |

### Fee Distribution

- **1v1 Win**: 5% per player (10% total) → platform treasury
- **1v1 Draw**: 1% per player (2% total) → platform treasury
- **Tournament**: ~37.5% of pool → platform treasury
- **Agent Arena**: 7% per agent → platform treasury (higher volume justifies)
- **Treasury**: Multisig wallet (recommended: Squads Protocol)

## Chess Engine

The chess engine runs client-side in TypeScript/JavaScript:

- **Board representation**: 8×8 2D array, FEN-compatible
- **Move generation**: Per-piece legal move calculation with pin detection
- **Special moves**: Castling (kingside/queenside), en passant, pawn promotion
- **Check detection**: King safety validation after every move
- **Checkmate/Stalemate**: Full legal move enumeration for position evaluation
- **AI opponent**: Prioritises captures → checks → random (prototype); Stockfish integration planned

### Move Validation Flow

```
Player taps square
      │
      ▼
Is it their turn? → No → Reject
      │ Yes
      ▼
Is own piece selected? → Show legal moves (green dots)
      │
      ▼
Is target in legal moves? → No → Deselect or select new piece
      │ Yes
      ▼
Is it pawn promotion? → Yes → Show promotion modal
      │ No
      ▼
Execute move → Update board → Check for check/checkmate/stalemate
      │
      ▼
Switch turn → Start opponent timer → Trigger AI if vs computer
```

## Rating System

- **Algorithm**: Glicko-style Elo with K-factor 32
- **Starting rating**: 800 (Chess.com beginner standard)
- **Update formula**: `newRating = oldRating + K * (actual - expected)`
- **Expected score**: `1 / (1 + 10^((opponentRating - playerRating) / 400))`
- **Stored**: On-chain per-wallet (planned), client-side in prototype

## Sound Engine

Synthesised audio via Tone.js, optimised for phone speakers:

| Sound | Waveform | Frequency | Purpose |
|-------|----------|-----------|---------|
| Move | Triangle | E5 | Piece placement click |
| Capture | Triangle + Sine | G4 + E6 | Snap with high ping |
| Check | Triangle | E5 → B5 | Double tone warning |
| Checkmate | Triangle poly | C5 → E5 → G5 → B5 → E6 | Triumphant chord |
| Select | Sine | B5 | Subtle tick |
| Game Start | Triangle | C5 → E5 → G5 | Ascending chime |
| Timer | Sine | A5 | Soft tick |

All sounds in C5+ range — no bass frequencies that distort on phone speakers at volume.

## Anti-Cheat System

### Behavioural Detection (Human Arena)

1. **Move timing variance**: Calculate σ of thinking times. Humans: high σ (2s obvious, 45s complex). Bots: low σ or detectable fake randomness.
2. **Touch telemetry**: Record tap coordinates within each square. Humans show natural distribution. Bot API calls have no touch data.
3. **Engine correlation**: Compare move accuracy vs Stockfish evaluation. >95% correlation across 5+ games = red flag.
4. **Rate limiting**: Max 10-15 games/hour. Humans fatigue. Bots grind.
5. **On-chain flag**: Admin instruction to freeze suspicious wallets, withhold payouts pending review.

### Migration Path

Flagged accounts → Warning → Second flag → Migrated to Agent Arena → Repeat offenders → Banned.

## Planned Infrastructure

### Game Server (WebSocket)
- Real-time move relay between players
- Server-side move validation (prevents client tampering)
- Match result submission to on-chain program
- Tournament bracket management

### Agent Arena API
- REST endpoint for agent registration
- WebSocket for real-time game state
- Move submission via signed transactions
- Rate limiting per agent wallet
