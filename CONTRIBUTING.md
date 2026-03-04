# Contributing to Sol Chess

Thanks for your interest in Sol Chess! Here's how you can help.

## Getting Started

1. Fork the repository
2. Clone your fork: `git clone https://github.com/YOUR_USERNAME/sol-chess.git`
3. Create a feature branch: `git checkout -b feature/your-feature`
4. Make your changes
5. Test thoroughly on mobile
6. Push and open a Pull Request

## Development Setup

See the [README](README.md) for full setup instructions.

### Quick Prototype Testing

Open `prototype/sol-chess-mobile.html` in any mobile browser — no build step required. This is the fastest way to test UI and gameplay changes.

### React Native App

```bash
cd app
npm install
npm start
npm run android
```

### Anchor Program

```bash
anchor build
anchor test
anchor deploy --provider.cluster devnet
```

## Areas We Need Help

- **Chess engine improvements** — Better AI opponent, opening book support
- **Agent Arena API** — REST/WebSocket API for external chess engines to connect
- **Matchmaking server** — Real-time player matching via WebSocket
- **iOS support** — React Native iOS configuration
- **Accessibility** — Screen reader support, colour-blind friendly themes
- **Internationalisation** — Multi-language support

## Code Style

- TypeScript for the mobile app
- Rust for the Anchor program
- Descriptive variable names
- Comments for complex chess logic

## Reporting Bugs

Open an issue with:
- Steps to reproduce
- Expected vs actual behaviour
- Device/browser info
- Screenshots if relevant
