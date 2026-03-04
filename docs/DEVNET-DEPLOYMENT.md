# 🚀 Sol Chess — Devnet Deployment Guide

**For first-time Solana deployers.** This guide walks you through deploying the Sol Chess smart contract to Solana's devnet (test network). It's free, safe, and reversible.

---

## What You're Doing

You're deploying your Anchor program (the Rust smart contract in `/programs/sol_chess/src/lib.rs`) to Solana's **devnet** — a public test blockchain. This gives you:

- A **real program ID** on-chain (proves ownership with your wallet + timestamp)
- A **verifiable deployment** that judges can inspect
- Confidence that your smart contract compiles and deploys correctly

**devnet = free.** You use fake SOL from an airdrop faucet. No real money involved.

---

## Prerequisites

You need to install three things. Open your terminal and follow these steps.

### Step 1: Install Rust

```bash
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
```

When prompted, choose option 1 (default installation). Then reload your terminal:

```bash
source $HOME/.cargo/env
```

Verify it worked:

```bash
rustc --version
# Should show something like: rustc 1.75.0 (or newer)
```

### Step 2: Install Solana CLI

```bash
sh -c "$(curl -sSfL https://release.anza.xyz/stable/install)"
```

Add to your PATH (the installer will tell you the exact line, but it's usually):

```bash
export PATH="$HOME/.local/share/solana/install/active_release/bin:$PATH"
```

Add that line to your `~/.bashrc` or `~/.zshrc` so it persists.

Verify:

```bash
solana --version
# Should show something like: solana-cli 1.18.x (or newer)
```

### Step 3: Install Anchor CLI

```bash
cargo install --git https://github.com/coral-xyz/anchor avm --force
avm install latest
avm use latest
```

Verify:

```bash
anchor --version
# Should show something like: anchor-cli 0.30.x
```

---

## Setup (One-Time)

### Step 4: Create Your Wallet Keypair

This creates a new Solana wallet for deploying. **Save the seed phrase somewhere safe.**

```bash
solana-keygen new -o ~/.config/solana/id.json
```

It will show you:
- A **public key** (your wallet address) — e.g. `7xK9m3FpABCDEF...`
- A **seed phrase** (12 words) — **WRITE THIS DOWN AND KEEP IT SAFE**

### Step 5: Set Network to Devnet

```bash
solana config set --url https://api.devnet.solana.com
```

Verify your config:

```bash
solana config get
```

You should see:
```
RPC URL: https://api.devnet.solana.com
Keypair Path: /home/YOUR_USER/.config/solana/id.json
```

### Step 6: Get Free Devnet SOL

You need ~5 SOL to deploy. It's free on devnet:

```bash
solana airdrop 5
```

Check your balance:

```bash
solana balance
# Should show: 5 SOL
```

> **Note:** If the airdrop fails (rate limited), wait a minute and try `solana airdrop 2` instead. You can also use the web faucet at https://faucet.solana.com

---

## Build & Deploy

### Step 7: Navigate to Your Project

```bash
cd /path/to/sol-chess-repo
```

### Step 8: Build the Program

```bash
anchor build
```

This compiles your Rust program. It takes 1-3 minutes the first time. You'll see output ending with something like:

```
Finished `release` profile [optimized] target(s)
```

**If you get errors:** The most common issue is Rust version. Run `rustup update` and try again.

### Step 9: Get Your Program ID

After building, Anchor generates a keypair for your program:

```bash
solana address -k target/deploy/sol_chess-keypair.json
```

This outputs your **program ID** — something like:

```
ChE5sAbCdEfGhIjKlMnOpQrStUvWxYz1234567890
```

**Copy this.** You need it in the next step.

### Step 10: Update Your Program ID

You need to replace the placeholder ID in three places:

**1. In `programs/sol_chess/src/lib.rs` (line 4):**

Change:
```rust
declare_id!("SoLChe55XXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX");
```
To:
```rust
declare_id!("YOUR_REAL_PROGRAM_ID_HERE");
```

**2. In `Anchor.toml`:**

Change both occurrences of `SoLChe55XX...` to your real program ID:
```toml
[programs.localnet]
sol_chess = "YOUR_REAL_PROGRAM_ID_HERE"

[programs.devnet]
sol_chess = "YOUR_REAL_PROGRAM_ID_HERE"
```

**3. Rebuild after updating:**

```bash
anchor build
```

### Step 11: Deploy!

```bash
anchor deploy --provider.cluster devnet
```

You should see:

```
Deploying program "sol_chess"...
Program path: target/deploy/sol_chess.so
Program Id: YOUR_REAL_PROGRAM_ID_HERE

Deploy success
```

🎉 **Congratulations — your program is now live on Solana devnet!**

---

## Verify Your Deployment

### Check on Solana Explorer

Open this URL in your browser (replace with your program ID):

```
https://explorer.solana.com/address/YOUR_PROGRAM_ID?cluster=devnet
```

You'll see:
- ✅ Program account exists
- ✅ Executable: Yes
- ✅ Owner: BPFLoaderUpgradeab1e...
- ✅ Deploy timestamp

**Screenshot this page** — it's proof of your on-chain deployment for the hackathon submission.

### Check via CLI

```bash
solana program show YOUR_PROGRAM_ID --url devnet
```

---

## After Deployment

### Update Your App Code

In `app/src/services/solanaService.ts`, find the program ID constant and update it:

```typescript
const PROGRAM_ID = new PublicKey("YOUR_REAL_PROGRAM_ID_HERE");
```

### Update Your README

In your README.md, add your program ID:

```markdown
## Deployed Program

- **Network**: Solana Devnet
- **Program ID**: `YOUR_REAL_PROGRAM_ID_HERE`
- **Explorer**: [View on Solana Explorer](https://explorer.solana.com/address/YOUR_PROGRAM_ID?cluster=devnet)
```

### Commit & Push

```bash
git add .
git commit -m "Deploy to devnet — program ID: YOUR_PROGRAM_ID"
git push origin main
```

---

## Troubleshooting

| Problem | Solution |
|---------|----------|
| `anchor build` fails with Rust errors | Run `rustup update` then try again |
| `anchor build` can't find `anchor-lang` | Make sure you're in the project root (where `Anchor.toml` is) |
| `solana airdrop` fails | Wait 60s and retry, or use https://faucet.solana.com |
| `anchor deploy` says insufficient funds | Run `solana airdrop 5` again |
| `anchor deploy` timeout | Try `anchor deploy --provider.cluster devnet` again |
| Program ID mismatch | Make sure the ID in `lib.rs`, `Anchor.toml`, and the keypair all match |

---

## Quick Reference

```bash
# Check your wallet address
solana address

# Check your balance
solana balance

# Check your config
solana config get

# View your deployed program
solana program show YOUR_PROGRAM_ID --url devnet

# Redeploy after changes
anchor build
anchor deploy --provider.cluster devnet
```

---

## What This Proves to Judges

1. **Technical competence** — You can write, compile, and deploy a Solana program
2. **On-chain ownership** — Your wallet deployed this program at a verifiable timestamp
3. **Working smart contract** — The program is executable on a real Solana network
4. **Production readiness** — Devnet → mainnet is a config change, not a rewrite

---

**You've got this. One command at a time. 🚀**
