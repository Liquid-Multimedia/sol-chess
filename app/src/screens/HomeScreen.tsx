/**
 * Sol Chess - Home Screen
 * Main landing screen with wallet connection, quick play, and navigation
 */

import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Alert,
  Dimensions,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../App';
import { useWallet } from '../hooks/useWallet';

const { width } = Dimensions.get('window');

type HomeNavigationProp = NativeStackNavigationProp<RootStackParamList, 'Home'>;

export default function HomeScreen() {
  const navigation = useNavigation<HomeNavigationProp>();
  const {
    connected, publicKey, balance, connecting,
    connect, disconnect, refreshBalance, requestAirdrop, shortenAddress,
  } = useWallet();
  const [airdropping, setAirdropping] = useState(false);

  const handleConnect = async () => {
    try {
      await connect();
    } catch (error: any) {
      Alert.alert('Connection Failed', error.message || 'Could not connect to wallet');
    }
  };

  const handleAirdrop = async () => {
    setAirdropping(true);
    try {
      await requestAirdrop(2);
      Alert.alert('Airdrop Successful', '2 SOL has been added to your devnet wallet');
    } catch (error: any) {
      Alert.alert('Airdrop Failed', error.message || 'Could not request airdrop');
    }
    setAirdropping(false);
  };

  const handleQuickPlay = () => {
    if (!connected) {
      Alert.alert('Connect Wallet', 'Please connect your wallet to play');
      return;
    }
    navigation.navigate('Lobby');
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Header / Logo */}
      <View style={styles.header}>
        <Text style={styles.logoText}>SOL</Text>
        <Text style={styles.logoChess}>CHESS</Text>
        <Text style={styles.tagline}>Play • Wager • Win</Text>
        <View style={styles.logoUnderline} />
      </View>

      {/* Wallet Card */}
      <View style={styles.walletCard}>
        {connected ? (
          <>
            <View style={styles.walletHeader}>
              <View style={styles.connectedDot} />
              <Text style={styles.connectedText}>Connected</Text>
            </View>
            <Text style={styles.walletAddress}>
              {shortenAddress(publicKey || '')}
            </Text>
            <View style={styles.balanceRow}>
              <Text style={styles.balanceAmount}>{balance.toFixed(4)}</Text>
              <Text style={styles.balanceCurrency}>SOL</Text>
            </View>
            <View style={styles.walletActions}>
              <TouchableOpacity
                style={styles.walletActionBtn}
                onPress={refreshBalance}
              >
                <Text style={styles.walletActionText}>Refresh</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.walletActionBtn}
                onPress={handleAirdrop}
                disabled={airdropping}
              >
                {airdropping ? (
                  <ActivityIndicator size="small" color="#14F195" />
                ) : (
                  <Text style={styles.walletActionText}>Airdrop</Text>
                )}
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.walletActionBtn, styles.disconnectBtn]}
                onPress={disconnect}
              >
                <Text style={[styles.walletActionText, styles.disconnectText]}>
                  Disconnect
                </Text>
              </TouchableOpacity>
            </View>
          </>
        ) : (
          <TouchableOpacity
            style={styles.connectButton}
            onPress={handleConnect}
            disabled={connecting}
          >
            {connecting ? (
              <ActivityIndicator size="small" color="#0a0b14" />
            ) : (
              <Text style={styles.connectButtonText}>Connect Wallet</Text>
            )}
          </TouchableOpacity>
        )}
      </View>

      {/* Quick Actions */}
      <View style={styles.actionsGrid}>
        <TouchableOpacity
          style={[styles.actionCard, styles.playCard]}
          onPress={handleQuickPlay}
        >
          <Text style={styles.actionIcon}>♟</Text>
          <Text style={styles.actionTitle}>Play Now</Text>
          <Text style={styles.actionSubtitle}>Find a match & wager SOL</Text>
        </TouchableOpacity>

        <View style={styles.actionRow}>
          <TouchableOpacity
            style={[styles.actionCard, styles.actionCardHalf]}
            onPress={() => navigation.navigate('Lobby')}
          >
            <Text style={styles.actionIconSmall}>⚔</Text>
            <Text style={styles.actionTitleSmall}>Lobby</Text>
            <Text style={styles.actionSubtitleSmall}>Browse matches</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionCard, styles.actionCardHalf]}
            onPress={() => navigation.navigate('Profile')}
          >
            <Text style={styles.actionIconSmall}>👤</Text>
            <Text style={styles.actionTitleSmall}>Profile</Text>
            <Text style={styles.actionSubtitleSmall}>Stats & history</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Stats Preview */}
      <View style={styles.statsCard}>
        <Text style={styles.statsTitle}>Your Stats</Text>
        <View style={styles.statsRow}>
          <View style={styles.statItem}>
            <Text style={styles.statValue}>0</Text>
            <Text style={styles.statLabel}>Games</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statItem}>
            <Text style={styles.statValue}>0</Text>
            <Text style={styles.statLabel}>Wins</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statItem}>
            <Text style={styles.statValue}>0.00</Text>
            <Text style={styles.statLabel}>SOL Won</Text>
          </View>
        </View>
      </View>

      {/* Network Badge */}
      <View style={styles.networkBadge}>
        <View style={styles.networkDot} />
        <Text style={styles.networkText}>Solana Devnet</Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0a0b14',
  },
  content: {
    padding: 20,
    paddingTop: 60,
    paddingBottom: 40,
  },

  // Header
  header: {
    alignItems: 'center',
    marginBottom: 32,
  },
  logoText: {
    fontFamily: 'monospace',
    fontSize: 48,
    fontWeight: '900',
    color: '#9945FF',
    letterSpacing: 8,
  },
  logoChess: {
    fontFamily: 'monospace',
    fontSize: 48,
    fontWeight: '900',
    color: '#14F195',
    letterSpacing: 8,
    marginTop: -12,
  },
  tagline: {
    color: '#5a6a7a',
    fontSize: 13,
    letterSpacing: 4,
    textTransform: 'uppercase',
    marginTop: 8,
  },
  logoUnderline: {
    width: 60,
    height: 2,
    backgroundColor: '#9945FF',
    marginTop: 16,
    borderRadius: 1,
  },

  // Wallet Card
  walletCard: {
    backgroundColor: 'rgba(255,255,255,0.03)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(153,69,255,0.15)',
    padding: 20,
    marginBottom: 24,
  },
  walletHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  connectedDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#14F195',
    marginRight: 8,
  },
  connectedText: {
    color: '#14F195',
    fontSize: 12,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  walletAddress: {
    color: '#b8c4d4',
    fontSize: 16,
    fontFamily: 'monospace',
    marginBottom: 12,
  },
  balanceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginBottom: 16,
  },
  balanceAmount: {
    color: '#14F195',
    fontSize: 32,
    fontWeight: '700',
    fontFamily: 'monospace',
  },
  balanceCurrency: {
    color: '#5a6a7a',
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 8,
  },
  walletActions: {
    flexDirection: 'row',
    gap: 8,
  },
  walletActionBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(153,69,255,0.2)',
    backgroundColor: 'rgba(153,69,255,0.06)',
    alignItems: 'center',
  },
  walletActionText: {
    color: '#b8a0d4',
    fontSize: 13,
    fontWeight: '600',
  },
  disconnectBtn: {
    borderColor: 'rgba(255,80,80,0.2)',
    backgroundColor: 'rgba(255,80,80,0.06)',
  },
  disconnectText: {
    color: '#ff5050',
  },
  connectButton: {
    backgroundColor: '#14F195',
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  connectButtonText: {
    color: '#0a0b14',
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 1,
  },

  // Actions Grid
  actionsGrid: {
    marginBottom: 24,
  },
  actionCard: {
    backgroundColor: 'rgba(255,255,255,0.03)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
    padding: 24,
  },
  playCard: {
    marginBottom: 12,
    borderColor: 'rgba(153,69,255,0.25)',
    backgroundColor: 'rgba(153,69,255,0.06)',
    alignItems: 'center',
  },
  actionRow: {
    flexDirection: 'row',
    gap: 12,
  },
  actionCardHalf: {
    flex: 1,
    padding: 16,
  },
  actionIcon: {
    fontSize: 48,
    marginBottom: 12,
  },
  actionIconSmall: {
    fontSize: 28,
    marginBottom: 8,
  },
  actionTitle: {
    color: '#f0e6ff',
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 4,
  },
  actionTitleSmall: {
    color: '#b8c4d4',
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 2,
  },
  actionSubtitle: {
    color: '#5a6a7a',
    fontSize: 14,
  },
  actionSubtitleSmall: {
    color: '#4a5a6a',
    fontSize: 12,
  },

  // Stats Card
  statsCard: {
    backgroundColor: 'rgba(255,255,255,0.03)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
    padding: 20,
    marginBottom: 24,
  },
  statsTitle: {
    color: '#7a8a9a',
    fontSize: 12,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 2,
    marginBottom: 16,
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
  },
  statItem: {
    alignItems: 'center',
    flex: 1,
  },
  statValue: {
    color: '#f0e6ff',
    fontSize: 24,
    fontWeight: '700',
    fontFamily: 'monospace',
  },
  statLabel: {
    color: '#5a6a7a',
    fontSize: 12,
    marginTop: 4,
  },
  statDivider: {
    width: 1,
    height: 40,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },

  // Network Badge
  networkBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
  },
  networkDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#14F195',
    marginRight: 8,
  },
  networkText: {
    color: '#4a5a6a',
    fontSize: 12,
    fontWeight: '500',
  },
});
