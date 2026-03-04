/**
 * Sol Chess - Lobby Screen
 * Create or join matches, set wagers, and find opponents
 */

import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  TextInput,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../App';
import { useWallet } from '../hooks/useWallet';
import {
  createMatch,
  joinMatch,
  generateMatchId,
} from '../services/solanaService';

type LobbyNavigationProp = NativeStackNavigationProp<RootStackParamList, 'Lobby'>;

const TIME_CONTROLS = [
  { label: '1 min', value: 60, tag: 'Bullet' },
  { label: '3 min', value: 180, tag: 'Blitz' },
  { label: '5 min', value: 300, tag: 'Blitz' },
  { label: '10 min', value: 600, tag: 'Rapid' },
];

const WAGER_PRESETS = [0.01, 0.05, 0.1, 0.25, 0.5, 1.0];

export default function LobbyScreen() {
  const navigation = useNavigation<LobbyNavigationProp>();
  const { connected, balance, publicKey, shortenAddress } = useWallet();

  const [selectedTime, setSelectedTime] = useState(300);
  const [wagerAmount, setWagerAmount] = useState('0.05');
  const [creating, setCreating] = useState(false);
  const [tab, setTab] = useState<'create' | 'join'>('create');
  const [joinMatchId, setJoinMatchId] = useState('');
  const [joining, setJoining] = useState(false);

  const handleCreateMatch = useCallback(async () => {
    const wager = parseFloat(wagerAmount);
    if (isNaN(wager) || wager <= 0) {
      Alert.alert('Invalid Wager', 'Please enter a valid wager amount');
      return;
    }
    if (wager > balance) {
      Alert.alert('Insufficient Balance', `You need ${wager} SOL but only have ${balance.toFixed(4)} SOL`);
      return;
    }

    setCreating(true);
    try {
      const matchId = generateMatchId();
      await createMatch(matchId, wager, selectedTime);

      navigation.navigate('Game', {
        matchId,
        playerColor: 'white',
        wagerSol: wager,
      });
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Failed to create match');
    }
    setCreating(false);
  }, [wagerAmount, balance, selectedTime, navigation]);

  const handleJoinMatch = useCallback(async () => {
    const matchId = parseInt(joinMatchId);
    if (isNaN(matchId)) {
      Alert.alert('Invalid Match ID', 'Please enter a valid match ID');
      return;
    }

    setJoining(true);
    try {
      await joinMatch(matchId);
      navigation.navigate('Game', {
        matchId,
        playerColor: 'black',
        wagerSol: 0, // Will be fetched from chain
      });
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Failed to join match');
    }
    setJoining(false);
  }, [joinMatchId, navigation]);

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Match Lobby</Text>
      </View>

      {/* Tab Selector */}
      <View style={styles.tabRow}>
        <TouchableOpacity
          style={[styles.tab, tab === 'create' && styles.tabActive]}
          onPress={() => setTab('create')}
        >
          <Text style={[styles.tabText, tab === 'create' && styles.tabTextActive]}>
            Create Match
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, tab === 'join' && styles.tabActive]}
          onPress={() => setTab('join')}
        >
          <Text style={[styles.tabText, tab === 'join' && styles.tabTextActive]}>
            Join Match
          </Text>
        </TouchableOpacity>
      </View>

      {tab === 'create' ? (
        <>
          {/* Time Control */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Time Control</Text>
            <View style={styles.timeGrid}>
              {TIME_CONTROLS.map(tc => (
                <TouchableOpacity
                  key={tc.value}
                  style={[
                    styles.timeCard,
                    selectedTime === tc.value && styles.timeCardActive,
                  ]}
                  onPress={() => setSelectedTime(tc.value)}
                >
                  <Text style={[
                    styles.timeLabel,
                    selectedTime === tc.value && styles.timeLabelActive,
                  ]}>
                    {tc.label}
                  </Text>
                  <Text style={styles.timeTag}>{tc.tag}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Wager Amount */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Wager Amount</Text>
            <View style={styles.wagerInput}>
              <TextInput
                style={styles.wagerTextInput}
                value={wagerAmount}
                onChangeText={setWagerAmount}
                keyboardType="decimal-pad"
                placeholderTextColor="#3a4a5a"
                placeholder="0.05"
              />
              <Text style={styles.wagerCurrency}>SOL</Text>
            </View>
            <View style={styles.presetRow}>
              {WAGER_PRESETS.map(amount => (
                <TouchableOpacity
                  key={amount}
                  style={[
                    styles.presetBtn,
                    parseFloat(wagerAmount) === amount && styles.presetBtnActive,
                  ]}
                  onPress={() => setWagerAmount(amount.toString())}
                >
                  <Text style={[
                    styles.presetText,
                    parseFloat(wagerAmount) === amount && styles.presetTextActive,
                  ]}>
                    {amount}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={styles.balanceHint}>
              Balance: {balance.toFixed(4)} SOL
            </Text>
          </View>

          {/* Summary */}
          <View style={styles.summaryCard}>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Your Wager</Text>
              <Text style={styles.summaryValue}>{wagerAmount} SOL</Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Winner Gets</Text>
              <Text style={styles.summaryValueGreen}>
                {(parseFloat(wagerAmount || '0') * 2 * 0.98).toFixed(4)} SOL
              </Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Platform Fee</Text>
              <Text style={styles.summaryValueDim}>2%</Text>
            </View>
          </View>

          {/* Create Button */}
          <TouchableOpacity
            style={[styles.primaryBtn, !connected && styles.primaryBtnDisabled]}
            onPress={handleCreateMatch}
            disabled={creating || !connected}
          >
            {creating ? (
              <ActivityIndicator size="small" color="#0a0b14" />
            ) : (
              <Text style={styles.primaryBtnText}>
                {connected ? 'Create Match & Deposit' : 'Connect Wallet First'}
              </Text>
            )}
          </TouchableOpacity>
        </>
      ) : (
        <>
          {/* Join Match */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Enter Match ID</Text>
            <TextInput
              style={styles.joinInput}
              value={joinMatchId}
              onChangeText={setJoinMatchId}
              keyboardType="number-pad"
              placeholderTextColor="#3a4a5a"
              placeholder="e.g. 1234567890"
            />
            <Text style={styles.joinHint}>
              Get the match ID from the player who created the match
            </Text>
          </View>

          <TouchableOpacity
            style={[styles.primaryBtn, !connected && styles.primaryBtnDisabled]}
            onPress={handleJoinMatch}
            disabled={joining || !connected}
          >
            {joining ? (
              <ActivityIndicator size="small" color="#0a0b14" />
            ) : (
              <Text style={styles.primaryBtnText}>
                {connected ? 'Join Match & Deposit' : 'Connect Wallet First'}
              </Text>
            )}
          </TouchableOpacity>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0a0b14' },
  content: { padding: 20, paddingTop: 50, paddingBottom: 40 },

  header: { marginBottom: 24 },
  backBtn: { marginBottom: 12 },
  backText: { color: '#9945FF', fontSize: 16, fontWeight: '600' },
  title: { color: '#f0e6ff', fontSize: 28, fontWeight: '700' },

  tabRow: {
    flexDirection: 'row', borderRadius: 12, overflow: 'hidden',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)', marginBottom: 24,
  },
  tab: {
    flex: 1, paddingVertical: 14, alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.02)',
  },
  tabActive: { backgroundColor: 'rgba(153,69,255,0.15)' },
  tabText: { color: '#5a6a7a', fontSize: 14, fontWeight: '600' },
  tabTextActive: { color: '#b8a0d4' },

  section: { marginBottom: 24 },
  sectionTitle: {
    color: '#7a8a9a', fontSize: 12, fontWeight: '600',
    textTransform: 'uppercase', letterSpacing: 2, marginBottom: 12,
  },

  timeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  timeCard: {
    flex: 1, minWidth: '45%', padding: 16, borderRadius: 12,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)',
    backgroundColor: 'rgba(255,255,255,0.02)', alignItems: 'center',
  },
  timeCardActive: {
    borderColor: 'rgba(153,69,255,0.4)',
    backgroundColor: 'rgba(153,69,255,0.1)',
  },
  timeLabel: { color: '#b8c4d4', fontSize: 18, fontWeight: '700' },
  timeLabelActive: { color: '#f0e6ff' },
  timeTag: { color: '#5a6a7a', fontSize: 11, marginTop: 4, textTransform: 'uppercase' },

  wagerInput: {
    flexDirection: 'row', alignItems: 'center', borderRadius: 12,
    borderWidth: 1, borderColor: 'rgba(153,69,255,0.2)',
    backgroundColor: 'rgba(255,255,255,0.03)', paddingHorizontal: 16,
  },
  wagerTextInput: {
    flex: 1, color: '#14F195', fontSize: 28, fontWeight: '700',
    fontFamily: 'monospace', paddingVertical: 16,
  },
  wagerCurrency: { color: '#5a6a7a', fontSize: 16, fontWeight: '600' },

  presetRow: {
    flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12,
  },
  presetBtn: {
    paddingHorizontal: 16, paddingVertical: 8, borderRadius: 8,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)',
    backgroundColor: 'rgba(255,255,255,0.02)',
  },
  presetBtnActive: {
    borderColor: 'rgba(20,241,149,0.3)',
    backgroundColor: 'rgba(20,241,149,0.08)',
  },
  presetText: { color: '#5a6a7a', fontSize: 13, fontWeight: '600' },
  presetTextActive: { color: '#14F195' },
  balanceHint: { color: '#4a5a6a', fontSize: 12, marginTop: 8 },

  summaryCard: {
    backgroundColor: 'rgba(255,255,255,0.03)', borderRadius: 12,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)',
    padding: 16, marginBottom: 24,
  },
  summaryRow: {
    flexDirection: 'row', justifyContent: 'space-between',
    paddingVertical: 8,
  },
  summaryLabel: { color: '#5a6a7a', fontSize: 14 },
  summaryValue: { color: '#b8c4d4', fontSize: 14, fontWeight: '600' },
  summaryValueGreen: { color: '#14F195', fontSize: 14, fontWeight: '700' },
  summaryValueDim: { color: '#5a6a7a', fontSize: 14 },

  primaryBtn: {
    backgroundColor: '#14F195', paddingVertical: 18, borderRadius: 14,
    alignItems: 'center',
  },
  primaryBtnDisabled: { backgroundColor: '#2a3a4a' },
  primaryBtnText: {
    color: '#0a0b14', fontSize: 16, fontWeight: '700', letterSpacing: 0.5,
  },

  joinInput: {
    color: '#f0e6ff', fontSize: 20, fontFamily: 'monospace',
    borderRadius: 12, borderWidth: 1, borderColor: 'rgba(153,69,255,0.2)',
    backgroundColor: 'rgba(255,255,255,0.03)', padding: 16,
  },
  joinHint: { color: '#4a5a6a', fontSize: 12, marginTop: 8 },
});
