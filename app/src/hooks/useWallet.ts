/**
 * Sol Chess - Wallet Context & Hook
 * Provides wallet state management across the app
 */

import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  connectWallet as connectWalletService,
  disconnectWallet as disconnectWalletService,
  getBalance,
  requestAirdrop as requestAirdropService,
} from '../services/solanaService';

interface WalletContextType {
  connected: boolean;
  publicKey: string | null;
  balance: number;
  connecting: boolean;
  connect: () => Promise<void>;
  disconnect: () => Promise<void>;
  refreshBalance: () => Promise<void>;
  requestAirdrop: (amount?: number) => Promise<void>;
  shortenAddress: (address: string) => string;
}

const WalletContext = createContext<WalletContextType>({
  connected: false,
  publicKey: null,
  balance: 0,
  connecting: false,
  connect: async () => {},
  disconnect: async () => {},
  refreshBalance: async () => {},
  requestAirdrop: async () => {},
  shortenAddress: () => '',
});

export function WalletProvider({ children }: { children: React.ReactNode }) {
  const [connected, setConnected] = useState(false);
  const [publicKey, setPublicKey] = useState<string | null>(null);
  const [balance, setBalance] = useState(0);
  const [connecting, setConnecting] = useState(false);

  // Check for stored wallet on mount
  useEffect(() => {
    const checkStoredWallet = async () => {
      const storedAddress = await AsyncStorage.getItem('sol_chess_wallet_address');
      if (storedAddress) {
        setPublicKey(storedAddress);
        setConnected(true);
        try {
          const bal = await getBalance(storedAddress);
          setBalance(bal);
        } catch (e) {
          // Silent fail on balance fetch
        }
      }
    };
    checkStoredWallet();
  }, []);

  const connect = useCallback(async () => {
    setConnecting(true);
    try {
      const address = await connectWalletService();
      setPublicKey(address);
      setConnected(true);
      const bal = await getBalance(address);
      setBalance(bal);
    } catch (error) {
      console.error('Wallet connection failed:', error);
      throw error;
    } finally {
      setConnecting(false);
    }
  }, []);

  const disconnect = useCallback(async () => {
    try {
      await disconnectWalletService();
    } catch (e) {
      // Ignore disconnect errors
    }
    setConnected(false);
    setPublicKey(null);
    setBalance(0);
  }, []);

  const refreshBalance = useCallback(async () => {
    if (publicKey) {
      try {
        const bal = await getBalance(publicKey);
        setBalance(bal);
      } catch (e) {
        console.error('Balance refresh failed:', e);
      }
    }
  }, [publicKey]);

  const requestAirdrop = useCallback(async (amount: number = 1) => {
    if (publicKey) {
      await requestAirdropService(publicKey, amount);
      await refreshBalance();
    }
  }, [publicKey, refreshBalance]);

  const shortenAddress = useCallback((address: string) => {
    if (!address) return '';
    return `${address.slice(0, 4)}...${address.slice(-4)}`;
  }, []);

  return (
    <WalletContext.Provider
      value={{
        connected,
        publicKey,
        balance,
        connecting,
        connect,
        disconnect,
        refreshBalance,
        requestAirdrop,
        shortenAddress,
      }}
    >
      {children}
    </WalletContext.Provider>
  );
}

export function useWallet() {
  return useContext(WalletContext);
}
