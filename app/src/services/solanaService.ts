/**
 * Sol Chess - Solana Wallet Service
 * Handles wallet connection via Mobile Wallet Adapter (MWA)
 * and all on-chain interactions with the Sol Chess program.
 */

import {
  transact,
  Web3MobileWallet,
} from '@solana-mobile/mobile-wallet-adapter-protocol-web3js';
import {
  Connection,
  PublicKey,
  Transaction,
  SystemProgram,
  LAMPORTS_PER_SOL,
  TransactionInstruction,
  clusterApiUrl,
} from '@solana/web3.js';
import AsyncStorage from '@react-native-async-storage/async-storage';
import BN from 'bn.js';

// ============================================================
// CONSTANTS
// ============================================================

export const APP_IDENTITY = {
  name: 'Sol Chess',
  uri: 'https://solchess.app',
  icon: 'favicon.ico',
};

const AUTH_TOKEN_KEY = 'sol_chess_auth_token';
const WALLET_KEY = 'sol_chess_wallet_address';

// Program ID - update after deploying your program
export const SOL_CHESS_PROGRAM_ID = new PublicKey(
  'SoLChe55XXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX'
);

// Treasury for platform fees
export const TREASURY_PUBKEY = new PublicKey(
  '11111111111111111111111111111111' // Replace with actual treasury
);

// Solana cluster config
export const CLUSTER = 'devnet';
export const RPC_ENDPOINT = clusterApiUrl('devnet');

// ============================================================
// CONNECTION
// ============================================================

let connectionInstance: Connection | null = null;

export function getConnection(): Connection {
  if (!connectionInstance) {
    connectionInstance = new Connection(RPC_ENDPOINT, 'confirmed');
  }
  return connectionInstance;
}

// ============================================================
// WALLET CONNECTION
// ============================================================

export interface WalletState {
  connected: boolean;
  publicKey: string | null;
  balance: number;
}

/**
 * Connect to a mobile wallet via MWA
 */
export async function connectWallet(): Promise<string> {
  const storedAuthToken = await AsyncStorage.getItem(AUTH_TOKEN_KEY);

  const authResult = await transact(async (wallet: Web3MobileWallet) => {
    const result = await wallet.authorize({
      identity: APP_IDENTITY,
      chain: `solana:${CLUSTER}`,
      auth_token: storedAuthToken || undefined,
    });
    return result;
  });

  // Cache auth token
  if (authResult.auth_token) {
    await AsyncStorage.setItem(AUTH_TOKEN_KEY, authResult.auth_token);
  }

  const account = authResult.accounts[0];
  const address = (account as any).display_address || account.address;
  await AsyncStorage.setItem(WALLET_KEY, address);

  return address;
}

/**
 * Disconnect wallet
 */
export async function disconnectWallet(): Promise<void> {
  const authToken = await AsyncStorage.getItem(AUTH_TOKEN_KEY);
  if (authToken) {
    try {
      await transact(async (wallet: Web3MobileWallet) => {
        await wallet.deauthorize({ auth_token: authToken });
      });
    } catch (e) {
      // Ignore deauth errors
    }
  }
  await AsyncStorage.removeItem(AUTH_TOKEN_KEY);
  await AsyncStorage.removeItem(WALLET_KEY);
}

/**
 * Get wallet balance in SOL
 */
export async function getBalance(publicKey: string): Promise<number> {
  const connection = getConnection();
  const balance = await connection.getBalance(new PublicKey(publicKey));
  return balance / LAMPORTS_PER_SOL;
}

/**
 * Request an airdrop (devnet only)
 */
export async function requestAirdrop(publicKey: string, amount: number = 1): Promise<string> {
  const connection = getConnection();
  const signature = await connection.requestAirdrop(
    new PublicKey(publicKey),
    amount * LAMPORTS_PER_SOL,
  );
  await connection.confirmTransaction(signature, 'confirmed');
  return signature;
}

// ============================================================
// PDA DERIVATION
// ============================================================

export function getMatchPDA(matchId: number): [PublicKey, number] {
  const matchIdBuffer = Buffer.alloc(8);
  matchIdBuffer.writeBigUInt64LE(BigInt(matchId));

  return PublicKey.findProgramAddressSync(
    [Buffer.from('match'), matchIdBuffer],
    SOL_CHESS_PROGRAM_ID,
  );
}

export function getVaultPDA(matchId: number): [PublicKey, number] {
  const matchIdBuffer = Buffer.alloc(8);
  matchIdBuffer.writeBigUInt64LE(BigInt(matchId));

  return PublicKey.findProgramAddressSync(
    [Buffer.from('vault'), matchIdBuffer],
    SOL_CHESS_PROGRAM_ID,
  );
}

// ============================================================
// PROGRAM INTERACTIONS
// ============================================================

/**
 * Create a new chess match with a wager
 */
export async function createMatch(
  matchId: number,
  wagerSol: number,
  timeControl: number, // seconds
): Promise<string> {
  const connection = getConnection();
  const [matchPDA] = getMatchPDA(matchId);
  const [vaultPDA] = getVaultPDA(matchId);
  const wagerLamports = Math.floor(wagerSol * LAMPORTS_PER_SOL);

  const signature = await transact(async (wallet: Web3MobileWallet) => {
    const authResult = await wallet.authorize({
      identity: APP_IDENTITY,
      chain: `solana:${CLUSTER}`,
    });

    const playerPubkey = new PublicKey(authResult.accounts[0].address);

    // Build the create_match instruction
    // Anchor discriminator for create_match
    const discriminator = Buffer.from([
      171, 182, 235, 16, 186, 208, 75, 46, // sha256("global:create_match")[..8]
    ]);

    const matchIdBuffer = Buffer.alloc(8);
    matchIdBuffer.writeBigUInt64LE(BigInt(matchId));

    const wagerBuffer = Buffer.alloc(8);
    wagerBuffer.writeBigUInt64LE(BigInt(wagerLamports));

    const timeBuffer = Buffer.alloc(4);
    timeBuffer.writeUInt32LE(timeControl);

    const data = Buffer.concat([discriminator, matchIdBuffer, wagerBuffer, timeBuffer]);

    const instruction = new TransactionInstruction({
      keys: [
        { pubkey: playerPubkey, isSigner: true, isWritable: true },
        { pubkey: matchPDA, isSigner: false, isWritable: true },
        { pubkey: vaultPDA, isSigner: false, isWritable: true },
        { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
      ],
      programId: SOL_CHESS_PROGRAM_ID,
      data,
    });

    const latestBlockhash = await connection.getLatestBlockhash();
    const tx = new Transaction({
      ...latestBlockhash,
      feePayer: playerPubkey,
    }).add(instruction);

    const signedTxs = await wallet.signAndSendTransactions({
      transactions: [tx],
    });

    return signedTxs[0];
  });

  return signature as unknown as string;
}

/**
 * Join an existing match
 */
export async function joinMatch(matchId: number): Promise<string> {
  const connection = getConnection();
  const [matchPDA] = getMatchPDA(matchId);
  const [vaultPDA] = getVaultPDA(matchId);

  const signature = await transact(async (wallet: Web3MobileWallet) => {
    const authResult = await wallet.authorize({
      identity: APP_IDENTITY,
      chain: `solana:${CLUSTER}`,
    });

    const playerPubkey = new PublicKey(authResult.accounts[0].address);

    const discriminator = Buffer.from([
      51, 57, 208, 93, 108, 181, 143, 197, // sha256("global:join_match")[..8]
    ]);

    const instruction = new TransactionInstruction({
      keys: [
        { pubkey: playerPubkey, isSigner: true, isWritable: true },
        { pubkey: matchPDA, isSigner: false, isWritable: true },
        { pubkey: vaultPDA, isSigner: false, isWritable: true },
        { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
      ],
      programId: SOL_CHESS_PROGRAM_ID,
      data: discriminator,
    });

    const latestBlockhash = await connection.getLatestBlockhash();
    const tx = new Transaction({
      ...latestBlockhash,
      feePayer: playerPubkey,
    }).add(instruction);

    const signedTxs = await wallet.signAndSendTransactions({
      transactions: [tx],
    });

    return signedTxs[0];
  });

  return signature as unknown as string;
}

/**
 * Claim victory after winning a match
 */
export async function claimVictory(
  matchId: number,
  moveCount: number,
): Promise<string> {
  const connection = getConnection();
  const [matchPDA] = getMatchPDA(matchId);
  const [vaultPDA] = getVaultPDA(matchId);

  const signature = await transact(async (wallet: Web3MobileWallet) => {
    const authResult = await wallet.authorize({
      identity: APP_IDENTITY,
      chain: `solana:${CLUSTER}`,
    });

    const claimerPubkey = new PublicKey(authResult.accounts[0].address);

    const discriminator = Buffer.from([
      18, 112, 35, 121, 209, 44, 173, 87, // sha256("global:claim_victory")[..8]
    ]);

    const moveCountBuffer = Buffer.alloc(2);
    moveCountBuffer.writeUInt16LE(moveCount);

    const data = Buffer.concat([discriminator, moveCountBuffer]);

    const instruction = new TransactionInstruction({
      keys: [
        { pubkey: claimerPubkey, isSigner: true, isWritable: true },
        { pubkey: matchPDA, isSigner: false, isWritable: true },
        { pubkey: vaultPDA, isSigner: false, isWritable: true },
        { pubkey: TREASURY_PUBKEY, isSigner: false, isWritable: true },
        { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
      ],
      programId: SOL_CHESS_PROGRAM_ID,
      data,
    });

    const latestBlockhash = await connection.getLatestBlockhash();
    const tx = new Transaction({
      ...latestBlockhash,
      feePayer: claimerPubkey,
    }).add(instruction);

    const signedTxs = await wallet.signAndSendTransactions({
      transactions: [tx],
    });

    return signedTxs[0];
  });

  return signature as unknown as string;
}

/**
 * Cancel a match (only before opponent joins)
 */
export async function cancelMatch(matchId: number): Promise<string> {
  const connection = getConnection();
  const [matchPDA] = getMatchPDA(matchId);
  const [vaultPDA] = getVaultPDA(matchId);

  const signature = await transact(async (wallet: Web3MobileWallet) => {
    const authResult = await wallet.authorize({
      identity: APP_IDENTITY,
      chain: `solana:${CLUSTER}`,
    });

    const playerPubkey = new PublicKey(authResult.accounts[0].address);

    const discriminator = Buffer.from([
      100, 157, 230, 58, 1, 208, 68, 138, // sha256("global:cancel_match")[..8]
    ]);

    const instruction = new TransactionInstruction({
      keys: [
        { pubkey: playerPubkey, isSigner: true, isWritable: true },
        { pubkey: matchPDA, isSigner: false, isWritable: true },
        { pubkey: vaultPDA, isSigner: false, isWritable: true },
        { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
      ],
      programId: SOL_CHESS_PROGRAM_ID,
      data: discriminator,
    });

    const latestBlockhash = await connection.getLatestBlockhash();
    const tx = new Transaction({
      ...latestBlockhash,
      feePayer: playerPubkey,
    }).add(instruction);

    const signedTxs = await wallet.signAndSendTransactions({
      transactions: [tx],
    });

    return signedTxs[0];
  });

  return signature as unknown as string;
}

/**
 * Fetch match data from on-chain account
 */
export async function fetchMatchData(matchId: number): Promise<any> {
  const connection = getConnection();
  const [matchPDA] = getMatchPDA(matchId);

  const accountInfo = await connection.getAccountInfo(matchPDA);
  if (!accountInfo) return null;

  // Decode the account data (skip 8-byte discriminator)
  const data = accountInfo.data.slice(8);

  return {
    matchId: new BN(data.slice(0, 8), 'le').toNumber(),
    playerWhite: new PublicKey(data.slice(8, 40)).toBase58(),
    playerBlack: new PublicKey(data.slice(40, 72)).toBase58(),
    wagerLamports: new BN(data.slice(72, 80), 'le').toNumber(),
    timeControl: data.readUInt32LE(80),
    status: data[84], // enum index
    winner: new PublicKey(data.slice(85, 117)).toBase58(),
    createdAt: new BN(data.slice(117, 125), 'le').toNumber(),
    startedAt: new BN(data.slice(125, 133), 'le').toNumber(),
    endedAt: new BN(data.slice(133, 141), 'le').toNumber(),
    totalMoves: data.readUInt16LE(141),
  };
}

/**
 * Generate a unique match ID based on timestamp + random
 */
export function generateMatchId(): number {
  return Date.now() % 2_000_000_000 + Math.floor(Math.random() * 1000);
}
