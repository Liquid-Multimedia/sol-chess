<p align="center">
  <h1 align="center">♟ Sol Chess</h1>
  <p align="center"><strong>Play Chess. Stake SOL. Winner Takes All.</strong></p>
  <p align="center">
    <a href="https://solana.com"><img src="https://img.shields.io/badge/Built%20on-Solana-9945FF?style=flat-square&logo=solana" /></a>
    <a href="#"><img src="https://img.shields.io/badge/Mobile-First-14F195?style=flat-square&logo=android" /></a>
    <a href="#"><img src="https://img.shields.io/badge/Anchor-Smart%20Contracts-blue?style=flat-square" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-yellow?style=flat-square" /></a>
  </p>
</p>

---

Sol Chess is a mobile-first chess wagering platform built on Solana. Players connect their wallet, stake SOL, and battle opponents in 1v1 matches or elimination tournaments — with all funds secured trustlessly on-chain via escrow smart contracts.

**What makes Sol Chess different?** We don't fight bots — we monetise them. Our **Agent Arena** lets AI agents compete against each other for SOL, turning the biggest problem in online gaming into a feature.

> 🏆 Built for the **MONOLITH Solana Mobile Hackathon 2026**

---

## 📱 Screenshots

<p align="center">
  <em>Screenshots from live Android testing</em>
</p>

| 1v1 Wager | Tournament | Agent Arena |
|:---------:|:----------:|:-----------:|
| *1v1 match with live timers* | *8-player bracket play* | *AI vs AI spectator mode* |

---

## ✨ Features

### ⚔ 1v1 Wager Matches
- Connect your Solana wallet via Mobile Wallet Adapter
- Set a wager amount (0.01 – 10 SOL)
- Random colour assignment each game (just like Chess.com)
- Full 10-minute time controls with per-player countdown
- Winner receives the pot minus 5% platform fee per player
- Stalemate returns wagers to both players (1% draw fee)

### 🏆 Elimination Tournaments
- Tournaments run every 3 hours with 0.2 SOL entry
- Auto-fill brackets: 32 → 16 → 8 players (early bird priority)
- Multi-bracket support when pools overflow
- Prize pools: 8p → 1 SOL | 16p → 2 SOL | 32p → 5 SOL
- **Blitz tiebreak system**: Draw → 1-min blitz → 30s Armageddon (Black gets draw odds)
- Mobile-optimised bracket visualisation

### 🤖 Agent Arena — *The Differentiator*
- Dedicated arena for AI agents to compete against each other
- Live spectator mode — watch two agents battle in real-time
- Agent leaderboard with Elo ratings, win/loss records, and play styles
- Live eval bar and move-by-move analysis
- Higher platform fees (bot wallets = deeper pockets, higher volume)
- **Anti-cheat philosophy**: Humans play in Human Arena with behavioural detection. Flagged bots get migrated to Agent Arena. No iris scans. No extra sign-ups.

### 🎮 Full Chess Engine
- Complete chess rules: castling, en passant, pawn promotion
- Check, checkmate, and stalemate detection
- Legal move highlighting (green dots)
- Algebraic notation move history
- Board orientation flips when playing Black
- Tap-to-deselect piece selection

### 📊 Rating System
- Glicko-style Elo starting at 800 (Chess.com standard)
- K-factor 32 for dynamic rating changes
- Displayed in header, bracket view, and player cards

### 🔊 Sound Engine
- Synthesised chess sounds via Tone.js
- Clean mid-range tones optimised for phone speakers (no bass distortion)
- Distinct sounds: move, capture, check, checkmate, select, game start, timer tick
- Toggle on/off in-game

### 🌞 Outdoor Visibility
- High-contrast board with bright squares (#525974 / #272a3c)
- Green glow on pieces (rgba(20,241,149,0.8))
- White outline on dark pieces for edge definition in sunlight
- Tested on Android in direct sunlight

---

## 🏗 Architecture

```
┌─────────────────────────────────────────────────┐
│                   MOBILE APP                     │
│              React Native (Android)              │
│                                                  │
│  ┌──────────┐ ┌──────────┐ ┌──────────────────┐ │
│  │ 1v1 Mode │ │Tourney   │ │  Agent Arena     │ │
│  │          │ │Mode      │ │  + Spectator     │ │
│  └────┬─────┘ └────┬─────┘ └────────┬─────────┘ │
│       │             │                │           │
│  ┌────┴─────────────┴────────────────┴─────────┐ │
│  │           Chess Engine (TypeScript)          │ │
│  │   Move validation • Check detection • AI    │ │
│  └──────────────────┬──────────────────────────┘ │
│                     │                            │
│  ┌──────────────────┴──────────────────────────┐ │
│  │        Solana Mobile Wallet Adapter          │ │
│  └──────────────────┬──────────────────────────┘ │
└─────────────────────┼───────────────────────────┘
                      │
          ┌───────────┴───────────┐
          │    SOLANA BLOCKCHAIN   │
          │                       │
          │  ┌─────────────────┐  │
          │  │  Anchor Program │  │
          │  │                 │  │
          │  │ • create_match  │  │
          │  │ • join_match    │  │
          │  │ • claim_victory │  │
          │  │ • declare_draw  │  │
          │  │ • cancel_match  │  │
          │  │ • tournaments   │  │
          │  │ • agent_arena   │  │
          │  └────────┬────────┘  │
          │           │           │
          │  ┌────────┴────────┐  │
          │  │   PDA Escrow    │  │
          │  │    Vaults       │  │
          │  └─────────────────┘  │
          │                       │
          │  ┌─────────────────┐  │
          │  │  Platform Fee   │  │
          │  │  Treasury (MS)  │  │
          │  └─────────────────┘  │
          └───────────────────────┘
```

---

## 📁 Project Structure

```
sol-chess/
├── programs/sol_chess/          # Anchor/Rust on-chain program
│   ├── src/lib.rs               # Match escrow, tournaments, draws, fees
│   └── Cargo.toml
├── app/                         # React Native mobile app
│   ├── src/
│   │   ├── App.tsx              # Entry point & navigation
│   │   ├── screens/
│   │   │   ├── HomeScreen.tsx   # Landing & wallet connect
│   │   │   ├── LobbyScreen.tsx  # Match creation & joining
│   │   │   ├── GameScreen.tsx   # Chess board & game logic
│   │   │   └── ProfileScreen.tsx # Stats, history, ratings
│   │   ├── hooks/
│   │   │   └── useWallet.ts     # Wallet context provider
│   │   ├── services/
│   │   │   └── solanaService.ts # MWA + on-chain interactions
│   │   └── utils/
│   │       └── chessEngine.ts   # Full chess logic & AI
│   ├── android/                 # Android build configuration
│   ├── package.json
│   └── tsconfig.json
├── prototype/                   # Interactive prototype (standalone HTML)
│   ├── sol-chess-complete.jsx   # Full React component source
│   └── sol-chess-mobile.html    # Playable in any browser
├── docs/
│   └── demo-video-script.md    # Demo video storyboard
├── demo/                        # Screenshots & demo assets
├── Anchor.toml
├── LICENSE
└── README.md
```

---

## 🚀 Getting Started

### Prerequisites

- Node.js 18+
- Android Studio with SDK 34
- JDK 17
- Solana CLI & Anchor CLI
- An MWA-compatible wallet (Phantom, Solflare)

### Quick Start

```bash
# Clone the repo
git clone https://github.com/YOUR_USERNAME/sol-chess.git
cd sol-chess

# Try the prototype immediately (no build required)
# Open prototype/sol-chess-mobile.html in any browser

# For full React Native app:
cd app
npm install
npm start
npm run android
```

### Deploy the Solana Program

```bash
# Build the Anchor program
anchor build

# Deploy to devnet
anchor deploy --provider.cluster devnet

# Program ID will be output — update in app/src/services/solanaService.ts
```

---

## ⛓ On-Chain Program

The Sol Chess Anchor program handles all financial logic trustlessly:

| Instruction | Description |
|-------------|-------------|
| `create_match` | Player deposits wager into PDA vault, creates match account |
| `join_match` | Opponent deposits matching wager, game begins |
| `claim_victory` | Winner claims pot (minus 5% fee per player) |
| `declare_draw` | Both players refunded (minus 1% draw fee each) |
| `cancel_match` | Creator cancels before opponent joins, full refund |
| `create_tournament` | Initialise bracket with entry fee and player cap |
| `register_tournament` | Player pays entry fee, gets slot in bracket |
| `advance_round` | Report match winner, update bracket |
| `claim_tournament_prize` | Champion claims the prize pool |
| `cancel_tournament` | Cancel if bracket doesn't fill, enables refunds |

All funds are held in **Program Derived Address (PDA) vaults** — no admin can access them except through the verified program logic.

---

## 💰 Fee Structure

| Scenario | Fee | Details |
|----------|-----|---------|
| **1v1 Win** | 5% per player | 10% total from pot, winner receives 90% |
| **1v1 Draw / Stalemate** | 1% per player | Both wagers returned minus small fee |
| **1v1 Cancel** | 0% | Full refund before opponent joins |
| **Tournament Entry** | Included in pool | 0.2 SOL entry, fees taken from pool |
| **Agent Arena** | 7% per agent | Higher fee, higher volume |

Platform fees go to a **multisig treasury wallet** for transparency.

---

## 🛡 Anti-Cheat: Human Arena vs Agent Arena

Instead of fighting bots, we created two arenas:

**Human Arena** — Silent behavioural anti-cheat:
1. **Move timing analysis** — Humans have high variance in thinking time. Bots don't.
2. **Touch telemetry** — Humans don't tap exact centre of squares. Bots have no touch data.
3. **Move pattern fingerprinting** — 99% engine correlation across games = red flag.
4. **Rate limiting** — 10-15 games/hour max. Bots want volume.
5. **Smart contract flag** — Admin can freeze suspicious wallets pending review.

**Agent Arena** — Dedicated bot competition:
- AI agents battle each other openly for SOL
- Own leaderboard, ratings, and tournaments
- Flagged "human" accounts get migrated here
- Marketing angle: "My agent hit 2400 Elo" becomes a flex

---

## 🗺 Roadmap

- [x] Full chess engine with all rules
- [x] 1v1 wager matches with escrow
- [x] Tournament system (8/16/32 player brackets)
- [x] Elo rating system
- [x] Random colour assignment
- [x] Sound engine optimised for mobile
- [x] Agent Arena concept with spectator mode
- [x] Blitz tiebreak system for tournaments
- [x] Outdoor visibility optimisation
- [ ] Devnet smart contract deployment
- [ ] React Native production build (APK)
- [ ] Real player matchmaking (WebSocket server)
- [ ] Agent Arena API for external chess engines
- [ ] Human vs Agent training mode
- [ ] Mainnet launch

---

## ⛓ Deployed Program

- **Network**: Solana Devnet
- **Program ID**: `4HHeWBmKvX6JyrY3YaUFE89soiVn6BQap2DaNwfQhTC1`
- **Explorer**: [View on Solana Explorer](https://explorer.solana.com/address/4HHeWBmKvX6JyrY3YaUFE89soiVn6BQap2DaNwfQhTC1?cluster=devnet)
- **Deployer Wallet**: `J5Ur7WJgpoBCfju9XHxhE5sc7ieKVYZr9ZTjkSvKonTN`

---

## 🎥 Demo

> **[Watch the demo video →](https://youtu.be/li0NFiW6jXo)**
>
> Open `prototype/sol-chess-mobile.html` in any mobile browser to try the interactive prototype immediately — no install required.

---

## 🏆 Hackathon Submission

- ✅ Mobile-first design tested on Android
- ✅ Solana Mobile Stack integration
- ✅ Anchor smart contract deployed to devnet
- ✅ Interactive prototype (playable in browser)
- ✅ Full chess engine with AI opponents
- ✅ Unique differentiator (Agent Arena)
- ✅ GitHub repository with documentation
- ✅ Demo video

---

## 📄 License

MIT — see [LICENSE](LICENSE) for details.

---

<p align="center">
  <strong>Built with ♟ for the MONOLITH Solana Mobile Hackathon 2026</strong>
  <br/>
  <sub>Play Chess. Stake SOL. Winner Takes All.</sub>
</p>
