/**
 * Sol Chess - Profile Screen
 * Player stats, match history, earnings, and wallet management
 */

import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Alert,
  Clipboard,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../App';
import { useWallet } from '../hooks/useWallet';

type ProfileNavProp = NativeStackNavigationProp<RootStackParamList, 'Profile'>;

// Mock data — in production this would come from on-chain account data
const MOCK_STATS = {
  totalGames: 24,
  wins: 15,
  losses: 7,
  draws: 2,
  winRate: 62.5,
  totalEarned: 3.847,
  totalWagered: 4.8,
  netProfit: 1.247,
  currentStreak: 3,
  bestStreak: 7,
  avgGameLength: 42, // moves
  tournamentsPlayed: 5,
  tournamentsWon: 1,
};

const MOCK_HISTORY = [
  { id: 1, opponent: '3bR2..n8Lq', result: 'win', wager: 0.1, payout: 0.18, moves: 38, date: '2026-02-15', type: '1v1', time: '14:32' },
  { id: 2, opponent: '9eF5..p2Ws', result: 'loss', wager: 0.2, payout: 0, moves: 52, date: '2026-02-15', type: 'tournament', time: '12:10' },
  { id: 3, opponent: '5tH1..k7Jv', result: 'win', wager: 0.05, payout: 0.09, moves: 29, date: '2026-02-14', type: '1v1', time: '22:45' },
  { id: 4, opponent: '2mN8..r4Cx', result: 'win', wager: 0.1, payout: 0.18, moves: 45, date: '2026-02-14', type: '1v1', time: '20:15' },
  { id: 5, opponent: '8pQ3..s9Dh', result: 'draw', wager: 0.25, payout: 0.2375, moves: 60, date: '2026-02-13', type: '1v1', time: '18:30' },
  { id: 6, opponent: '4wL6..u1Gy', result: 'win', wager: 0.2, payout: 1.0, moves: 33, date: '2026-02-13', type: 'tournament', time: '15:00' },
  { id: 7, opponent: '6aS4..v5Bz', result: 'loss', wager: 0.1, payout: 0, moves: 41, date: '2026-02-12', type: '1v1', time: '21:20' },
  { id: 8, opponent: '1cT7..w2En', result: 'win', wager: 0.05, payout: 0.09, moves: 27, date: '2026-02-12', type: '1v1', time: '19:05' },
];

export default function ProfileScreen() {
  const navigation = useNavigation<ProfileNavProp>();
  const {
    connected, publicKey, balance,
    refreshBalance, requestAirdrop, disconnect, shortenAddress,
  } = useWallet();
  const [airdropping, setAirdropping] = useState(false);
  const [activeTab, setActiveTab] = useState<'stats' | 'history'>('stats');

  const handleAirdrop = async () => {
    setAirdropping(true);
    try {
      await requestAirdrop(2);
      Alert.alert('Airdrop Successful', '2 SOL added to your devnet wallet');
    } catch (error: any) {
      Alert.alert('Airdrop Failed', error.message || 'Could not request airdrop');
    }
    setAirdropping(false);
  };

  const handleCopyAddress = () => {
    if (publicKey) {
      Clipboard.setString(publicKey);
      Alert.alert('Copied', 'Wallet address copied to clipboard');
    }
  };

  const handleDisconnect = () => {
    Alert.alert(
      'Disconnect Wallet',
      'Are you sure you want to disconnect?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Disconnect',
          style: 'destructive',
          onPress: async () => {
            await disconnect();
            navigation.navigate('Home');
          },
        },
      ],
    );
  };

  if (!connected) {
    return (
      <View style={styles.container}>
        <View style={styles.emptyState}>
          <Text style={styles.emptyIcon}>👤</Text>
          <Text style={styles.emptyTitle}>No Wallet Connected</Text>
          <Text style={styles.emptySubtitle}>
            Connect your wallet to view your profile and match history
          </Text>
          <TouchableOpacity
            style={styles.primaryBtn}
            onPress={() => navigation.navigate('Home')}
          >
            <Text style={styles.primaryBtnText}>Go to Home</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  const stats = MOCK_STATS;
  const history = MOCK_HISTORY;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Profile</Text>
      </View>

      {/* Wallet Card */}
      <View style={styles.walletCard}>
        <View style={styles.walletRow}>
          <View>
            <View style={styles.connectedRow}>
              <View style={styles.connectedDot} />
              <Text style={styles.connectedLabel}>Connected</Text>
            </View>
            <TouchableOpacity onPress={handleCopyAddress}>
              <Text style={styles.walletAddress}>
                {shortenAddress(publicKey || '')} 📋
              </Text>
            </TouchableOpacity>
          </View>
          <View style={styles.balanceBlock}>
            <Text style={styles.balanceAmount}>{balance.toFixed(4)}</Text>
            <Text style={styles.balanceCurrency}>SOL</Text>
          </View>
        </View>
        <View style={styles.walletActions}>
          <TouchableOpacity style={styles.walletBtn} onPress={refreshBalance}>
            <Text style={styles.walletBtnText}>Refresh</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.walletBtn}
            onPress={handleAirdrop}
            disabled={airdropping}
          >
            {airdropping ? (
              <ActivityIndicator size="small" color="#14F195" />
            ) : (
              <Text style={styles.walletBtnText}>Airdrop 2 SOL</Text>
            )}
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.walletBtn, styles.disconnectBtn]}
            onPress={handleDisconnect}
          >
            <Text style={[styles.walletBtnText, styles.disconnectText]}>Disconnect</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Earnings Summary */}
      <View style={styles.earningsCard}>
        <View style={styles.earningsRow}>
          <View style={styles.earningsItem}>
            <Text style={styles.earningsValue}>
              +{stats.netProfit.toFixed(3)}
            </Text>
            <Text style={styles.earningsLabel}>Net Profit (SOL)</Text>
          </View>
          <View style={styles.earningsDivider} />
          <View style={styles.earningsItem}>
            <Text style={styles.earningsValueDim}>
              {stats.totalEarned.toFixed(3)}
            </Text>
            <Text style={styles.earningsLabel}>Total Earned</Text>
          </View>
          <View style={styles.earningsDivider} />
          <View style={styles.earningsItem}>
            <Text style={styles.earningsValueDim}>
              {stats.totalWagered.toFixed(3)}
            </Text>
            <Text style={styles.earningsLabel}>Total Wagered</Text>
          </View>
        </View>
      </View>

      {/* Tab Selector */}
      <View style={styles.tabRow}>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'stats' && styles.tabActive]}
          onPress={() => setActiveTab('stats')}
        >
          <Text style={[styles.tabText, activeTab === 'stats' && styles.tabTextActive]}>
            Statistics
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'history' && styles.tabActive]}
          onPress={() => setActiveTab('history')}
        >
          <Text style={[styles.tabText, activeTab === 'history' && styles.tabTextActive]}>
            Match History
          </Text>
        </TouchableOpacity>
      </View>

      {/* Stats Tab */}
      {activeTab === 'stats' && (
        <View style={styles.statsContainer}>
          {/* Win/Loss Overview */}
          <View style={styles.statsCard}>
            <Text style={styles.sectionTitle}>Performance</Text>
            <View style={styles.statsGrid}>
              {[
                { value: stats.totalGames.toString(), label: 'Games', color: '#f0e6ff' },
                { value: stats.wins.toString(), label: 'Wins', color: '#14F195' },
                { value: stats.losses.toString(), label: 'Losses', color: '#ff6b6b' },
                { value: stats.draws.toString(), label: 'Draws', color: '#5a6a7a' },
              ].map(({ value, label, color }) => (
                <View key={label} style={styles.statBox}>
                  <Text style={[styles.statValue, { color }]}>{value}</Text>
                  <Text style={styles.statLabel}>{label}</Text>
                </View>
              ))}
            </View>

            {/* Win Rate Bar */}
            <View style={styles.winRateContainer}>
              <View style={styles.winRateHeader}>
                <Text style={styles.winRateLabel}>Win Rate</Text>
                <Text style={styles.winRatePercent}>{stats.winRate}%</Text>
              </View>
              <View style={styles.winRateBar}>
                <View
                  style={[
                    styles.winRateFill,
                    { width: `${stats.winRate}%` },
                  ]}
                />
              </View>
            </View>
          </View>

          {/* Streaks & Details */}
          <View style={styles.statsCard}>
            <Text style={styles.sectionTitle}>Details</Text>
            {[
              { label: 'Current Streak', value: `${stats.currentStreak} wins`, icon: '🔥' },
              { label: 'Best Streak', value: `${stats.bestStreak} wins`, icon: '⭐' },
              { label: 'Avg Game Length', value: `${stats.avgGameLength} moves`, icon: '♟' },
              { label: 'Tournaments Played', value: stats.tournamentsPlayed.toString(), icon: '🏆' },
              { label: 'Tournaments Won', value: stats.tournamentsWon.toString(), icon: '👑' },
            ].map(({ label, value, icon }) => (
              <View key={label} style={styles.detailRow}>
                <Text style={styles.detailIcon}>{icon}</Text>
                <Text style={styles.detailLabel}>{label}</Text>
                <Text style={styles.detailValue}>{value}</Text>
              </View>
            ))}
          </View>
        </View>
      )}

      {/* History Tab */}
      {activeTab === 'history' && (
        <View style={styles.historyContainer}>
          {history.map(match => (
            <View key={match.id} style={styles.historyCard}>
              <View style={styles.historyTop}>
                <View style={styles.historyLeft}>
                  <View style={[
                    styles.resultBadge,
                    match.result === 'win' && styles.resultWin,
                    match.result === 'loss' && styles.resultLoss,
                    match.result === 'draw' && styles.resultDraw,
                  ]}>
                    <Text style={[
                      styles.resultText,
                      match.result === 'win' && styles.resultTextWin,
                      match.result === 'loss' && styles.resultTextLoss,
                      match.result === 'draw' && styles.resultTextDraw,
                    ]}>
                      {match.result.toUpperCase()}
                    </Text>
                  </View>
                  <View>
                    <Text style={styles.historyOpponent}>vs {match.opponent}</Text>
                    <Text style={styles.historyMeta}>
                      {match.moves} moves • {match.type === 'tournament' ? '🏆 Tournament' : '⚔ 1v1'}
                    </Text>
                  </View>
                </View>
                <View style={styles.historyRight}>
                  <Text style={[
                    styles.historyPayout,
                    match.result === 'win' && { color: '#14F195' },
                    match.result === 'loss' && { color: '#ff6b6b' },
                    match.result === 'draw' && { color: '#5a6a7a' },
                  ]}>
                    {match.result === 'win' ? '+' : match.result === 'loss' ? '-' : ''}
                    {match.result === 'loss'
                      ? match.wager.toFixed(2)
                      : match.payout.toFixed(2)
                    } SOL
                  </Text>
                  <Text style={styles.historyDate}>
                    {match.date} {match.time}
                  </Text>
                </View>
              </View>
            </View>
          ))}
        </View>
      )}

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
    paddingTop: 50,
    paddingBottom: 40,
  },

  // Header
  header: { marginBottom: 24 },
  backBtn: { marginBottom: 12 },
  backText: { color: '#9945FF', fontSize: 16, fontWeight: '600' },
  title: { color: '#f0e6ff', fontSize: 28, fontWeight: '700' },

  // Empty State
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 40,
  },
  emptyIcon: { fontSize: 48, marginBottom: 16 },
  emptyTitle: { color: '#f0e6ff', fontSize: 20, fontWeight: '700', marginBottom: 8 },
  emptySubtitle: { color: '#5a6a7a', fontSize: 14, textAlign: 'center', marginBottom: 24 },
  primaryBtn: {
    backgroundColor: '#14F195',
    paddingVertical: 14,
    paddingHorizontal: 32,
    borderRadius: 12,
  },
  primaryBtnText: { color: '#0a0b14', fontSize: 16, fontWeight: '700' },

  // Wallet Card
  walletCard: {
    backgroundColor: 'rgba(255,255,255,0.03)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(153,69,255,0.15)',
    padding: 18,
    marginBottom: 16,
  },
  walletRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 14,
  },
  connectedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  connectedDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#14F195',
    marginRight: 6,
  },
  connectedLabel: {
    color: '#14F195',
    fontSize: 11,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  walletAddress: {
    color: '#b8c4d4',
    fontSize: 14,
    fontFamily: 'monospace',
  },
  balanceBlock: {
    alignItems: 'flex-end',
  },
  balanceAmount: {
    color: '#14F195',
    fontSize: 24,
    fontWeight: '700',
    fontFamily: 'monospace',
  },
  balanceCurrency: {
    color: '#5a6a7a',
    fontSize: 13,
    fontWeight: '600',
  },
  walletActions: {
    flexDirection: 'row',
    gap: 8,
  },
  walletBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(153,69,255,0.2)',
    backgroundColor: 'rgba(153,69,255,0.06)',
    alignItems: 'center',
  },
  walletBtnText: { color: '#b8a0d4', fontSize: 12, fontWeight: '600' },
  disconnectBtn: {
    borderColor: 'rgba(255,80,80,0.2)',
    backgroundColor: 'rgba(255,80,80,0.06)',
  },
  disconnectText: { color: '#ff5050' },

  // Earnings
  earningsCard: {
    backgroundColor: 'rgba(20,241,149,0.04)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(20,241,149,0.12)',
    padding: 18,
    marginBottom: 20,
  },
  earningsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  earningsItem: {
    flex: 1,
    alignItems: 'center',
  },
  earningsValue: {
    color: '#14F195',
    fontSize: 20,
    fontWeight: '700',
    fontFamily: 'monospace',
  },
  earningsValueDim: {
    color: '#b8c4d4',
    fontSize: 16,
    fontWeight: '600',
    fontFamily: 'monospace',
  },
  earningsLabel: {
    color: '#5a6a7a',
    fontSize: 10,
    marginTop: 3,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  earningsDivider: {
    width: 1,
    height: 36,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },

  // Tabs
  tabRow: {
    flexDirection: 'row',
    borderRadius: 10,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
    marginBottom: 20,
  },
  tab: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.02)',
  },
  tabActive: { backgroundColor: 'rgba(153,69,255,0.12)' },
  tabText: { color: '#5a6a7a', fontSize: 14, fontWeight: '600' },
  tabTextActive: { color: '#b8a0d4' },

  // Stats
  statsContainer: { gap: 16 },
  statsCard: {
    backgroundColor: 'rgba(255,255,255,0.02)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
    padding: 18,
  },
  sectionTitle: {
    color: '#7a8a9a',
    fontSize: 11,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 2,
    marginBottom: 14,
  },
  statsGrid: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 18,
  },
  statBox: { alignItems: 'center' },
  statValue: {
    fontSize: 26,
    fontWeight: '700',
    fontFamily: 'monospace',
  },
  statLabel: { color: '#5a6a7a', fontSize: 11, marginTop: 2 },

  // Win Rate
  winRateContainer: {},
  winRateHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  winRateLabel: { color: '#5a6a7a', fontSize: 12 },
  winRatePercent: { color: '#14F195', fontSize: 14, fontWeight: '700' },
  winRateBar: {
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.05)',
    overflow: 'hidden',
  },
  winRateFill: {
    height: '100%',
    borderRadius: 3,
    backgroundColor: '#14F195',
  },

  // Detail rows
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.03)',
  },
  detailIcon: { fontSize: 16, width: 28 },
  detailLabel: { flex: 1, color: '#7a8a9a', fontSize: 14 },
  detailValue: { color: '#f0e6ff', fontSize: 14, fontWeight: '600' },

  // History
  historyContainer: { gap: 10 },
  historyCard: {
    backgroundColor: 'rgba(255,255,255,0.02)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
    padding: 14,
  },
  historyTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  historyLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  historyRight: { alignItems: 'flex-end' },
  resultBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  resultWin: { backgroundColor: 'rgba(20,241,149,0.12)' },
  resultLoss: { backgroundColor: 'rgba(255,107,107,0.12)' },
  resultDraw: { backgroundColor: 'rgba(90,106,122,0.12)' },
  resultText: { fontSize: 10, fontWeight: '700', letterSpacing: 1 },
  resultTextWin: { color: '#14F195' },
  resultTextLoss: { color: '#ff6b6b' },
  resultTextDraw: { color: '#5a6a7a' },
  historyOpponent: { color: '#b8c4d4', fontSize: 13, fontWeight: '600' },
  historyMeta: { color: '#4a5a6a', fontSize: 11, marginTop: 2 },
  historyPayout: { fontSize: 14, fontWeight: '700', fontFamily: 'monospace' },
  historyDate: { color: '#4a5a6a', fontSize: 10, marginTop: 2 },

  // Network Badge
  networkBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    marginTop: 20,
  },
  networkDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#14F195',
    marginRight: 8,
  },
  networkText: { color: '#4a5a6a', fontSize: 12, fontWeight: '500' },
});
