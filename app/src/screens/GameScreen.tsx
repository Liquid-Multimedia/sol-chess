/**
 * Sol Chess - Game Screen
 * Interactive chess board with real-time play and Solana settlement
 */

import React, { useState, useCallback, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Dimensions,
  ScrollView,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../App';
import { useWallet } from '../hooks/useWallet';
import {
  GameState,
  createInitialGameState,
  getLegalMoves,
  executeMove as executeChessMove,
  getPieceSymbol,
  getGameResult,
  getWinner,
  Position,
  PieceType,
} from '../utils/chessEngine';
import { claimVictory } from '../services/solanaService';

const { width } = Dimensions.get('window');
const BOARD_SIZE = Math.min(width - 40, 400);
const SQUARE_SIZE = BOARD_SIZE / 8;
const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

type GameRouteProp = RouteProp<RootStackParamList, 'Game'>;
type GameNavProp = NativeStackNavigationProp<RootStackParamList, 'Game'>;

const PROMOTION_PIECES: PieceType[] = ['Q', 'R', 'B', 'N'];

export default function GameScreen() {
  const navigation = useNavigation<GameNavProp>();
  const route = useRoute<GameRouteProp>();
  const { matchId, playerColor, wagerSol } = route.params;
  const { publicKey } = useWallet();

  const [gameState, setGameState] = useState<GameState>(createInitialGameState());
  const [selected, setSelected] = useState<Position | null>(null);
  const [legalMoves, setLegalMoves] = useState<Position[]>([]);
  const [lastMove, setLastMove] = useState<{ from: Position; to: Position } | null>(null);
  const [flipped, setFlipped] = useState(playerColor === 'black');
  const [showPromotion, setShowPromotion] = useState<{
    from: Position;
    to: Position;
  } | null>(null);
  const [claiming, setClaiming] = useState(false);

  // Timers
  const [timers, setTimers] = useState({ white: 600, black: 600 });
  const [timerRunning, setTimerRunning] = useState(false);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (timerRunning && gameState.status === 'playing') {
      timerRef.current = setInterval(() => {
        setTimers(prev => {
          const newTime = {
            ...prev,
            [gameState.turn]: prev[gameState.turn] - 1,
          };
          if (newTime[gameState.turn] <= 0) {
            clearInterval(timerRef.current!);
            setTimerRunning(false);
            // Handle timeout
            setGameState(prevState => ({
              ...prevState,
              status: gameState.turn === 'white' ? 'timeout_white' : 'timeout_black',
            }));
            return { ...prev, [gameState.turn]: 0 };
          }
          return newTime;
        });
      }, 1000);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [timerRunning, gameState.turn, gameState.status]);

  const formatTime = (seconds: number): string => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const handleSquarePress = useCallback((row: number, col: number) => {
    if (gameState.status !== 'playing') return;

    const piece = gameState.board[row][col];

    if (selected) {
      // Try to make a move
      const isLegal = legalMoves.some(m => m.row === row && m.col === col);

      if (isLegal) {
        const movingPiece = gameState.board[selected.row][selected.col];

        // Check for promotion
        if (movingPiece?.type === 'P' && (row === 0 || row === 7)) {
          setShowPromotion({ from: selected, to: { row, col } });
          return;
        }

        applyMove(selected, { row, col });
      } else if (piece && piece.color === gameState.turn) {
        // Select a different piece
        setSelected({ row, col });
        setLegalMoves(getLegalMoves(gameState, row, col));
      } else {
        setSelected(null);
        setLegalMoves([]);
      }
    } else if (piece && piece.color === gameState.turn) {
      setSelected({ row, col });
      setLegalMoves(getLegalMoves(gameState, row, col));
      if (!timerRunning && gameState.moveHistory.length === 0) {
        setTimerRunning(true);
      }
    }
  }, [gameState, selected, legalMoves, timerRunning]);

  const applyMove = useCallback((from: Position, to: Position, promotion?: PieceType) => {
    try {
      const newState = executeChessMove(gameState, from, to, promotion);
      setGameState(newState);
      setSelected(null);
      setLegalMoves([]);
      setLastMove({ from, to });
      setShowPromotion(null);

      if (newState.status !== 'playing') {
        setTimerRunning(false);
      }
    } catch (error) {
      console.error('Move error:', error);
    }
  }, [gameState]);

  const handlePromotion = useCallback((pieceType: PieceType) => {
    if (showPromotion) {
      applyMove(showPromotion.from, showPromotion.to, pieceType);
    }
  }, [showPromotion, applyMove]);

  const handleClaimVictory = useCallback(async () => {
    const winner = getWinner(gameState.status);
    if (!winner) return;

    setClaiming(true);
    try {
      await claimVictory(matchId, gameState.moveHistory.length);
      Alert.alert(
        'Victory Claimed!',
        `Winnings have been sent to your wallet.`,
        [{ text: 'OK', onPress: () => navigation.navigate('Home') }],
      );
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Failed to claim victory');
    }
    setClaiming(false);
  }, [gameState, matchId, navigation]);

  const handleResign = useCallback(() => {
    Alert.alert(
      'Resign?',
      'Are you sure you want to resign? You will lose your wager.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Resign',
          style: 'destructive',
          onPress: () => {
            setGameState(prev => ({
              ...prev,
              status: playerColor === 'white' ? 'resigned_white' : 'resigned_black',
            }));
            setTimerRunning(false);
          },
        },
      ],
    );
  }, [playerColor]);

  // Render board
  const renderBoard = () => {
    const rows = flipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];
    const cols = flipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];

    return rows.map(r => (
      <View key={r} style={styles.boardRow}>
        <Text style={styles.rankLabel}>{RANKS[r]}</Text>
        {cols.map(c => {
          const piece = gameState.board[r][c];
          const isLight = (r + c) % 2 === 0;
          const isSelected = selected?.row === r && selected?.col === c;
          const isLegal = legalMoves.some(m => m.row === r && m.col === c);
          const isLastFrom = lastMove?.from.row === r && lastMove?.from.col === c;
          const isLastTo = lastMove?.to.row === r && lastMove?.to.col === c;
          const isCheck = gameState.check && piece?.type === 'K' && piece?.color === gameState.check;

          return (
            <TouchableOpacity
              key={c}
              style={[
                styles.square,
                isLight ? styles.lightSquare : styles.darkSquare,
                isSelected && styles.selectedSquare,
                (isLastFrom || isLastTo) && styles.lastMoveSquare,
                isCheck && styles.checkSquare,
              ]}
              onPress={() => handleSquarePress(r, c)}
              activeOpacity={0.7}
            >
              {isLegal && (
                <View style={[
                  styles.legalDot,
                  piece ? styles.legalCapture : styles.legalMove,
                ]} />
              )}
              {piece && (
                <Text style={[
                  styles.pieceText,
                  piece.color === 'white' ? styles.whitePiece : styles.blackPiece,
                  isSelected && styles.selectedPiece,
                ]}>
                  {getPieceSymbol(piece)}
                </Text>
              )}
            </TouchableOpacity>
          );
        })}
      </View>
    ));
  };

  const gameOver = gameState.status !== 'playing';
  const resultText = getGameResult(gameState.status);
  const winner = getWinner(gameState.status);

  return (
    <View style={styles.container}>
      {/* Top Bar */}
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.backText}>← Exit</Text>
        </TouchableOpacity>
        <View style={styles.matchInfo}>
          <Text style={styles.matchIdText}>Match #{matchId}</Text>
          <Text style={styles.wagerText}>{(wagerSol * 2).toFixed(2)} SOL pot</Text>
        </View>
      </View>

      {/* Opponent Timer */}
      <View style={styles.playerBar}>
        <Text style={styles.playerName}>
          {playerColor === 'white' ? '♟ Black' : '♙ White'}
        </Text>
        <View style={[
          styles.timerBox,
          gameState.turn !== playerColor && gameState.status === 'playing' && styles.timerActive,
        ]}>
          <Text style={[
            styles.timerText,
            gameState.turn !== playerColor && gameState.status === 'playing' && styles.timerTextActive,
          ]}>
            {formatTime(timers[playerColor === 'white' ? 'black' : 'white'])}
          </Text>
        </View>
      </View>

      {/* Chess Board */}
      <View style={styles.boardContainer}>
        {renderBoard()}
        <View style={styles.fileLabels}>
          {(flipped ? [...FILES].reverse() : FILES).map(f => (
            <Text key={f} style={styles.fileLabel}>{f}</Text>
          ))}
        </View>
      </View>

      {/* Your Timer */}
      <View style={styles.playerBar}>
        <Text style={styles.playerNameYou}>
          {playerColor === 'white' ? '♙ You (White)' : '♟ You (Black)'}
        </Text>
        <View style={[
          styles.timerBox,
          gameState.turn === playerColor && gameState.status === 'playing' && styles.timerActive,
        ]}>
          <Text style={[
            styles.timerText,
            gameState.turn === playerColor && gameState.status === 'playing' && styles.timerTextActive,
          ]}>
            {formatTime(timers[playerColor])}
          </Text>
        </View>
      </View>

      {/* Controls */}
      <View style={styles.controls}>
        {gameOver ? (
          <View style={styles.gameOverContainer}>
            <Text style={styles.gameOverText}>{resultText}</Text>
            {winner === playerColor && (
              <TouchableOpacity
                style={styles.claimBtn}
                onPress={handleClaimVictory}
                disabled={claiming}
              >
                {claiming ? (
                  <ActivityIndicator size="small" color="#0a0b14" />
                ) : (
                  <Text style={styles.claimBtnText}>Claim Winnings</Text>
                )}
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={styles.homeBtn}
              onPress={() => navigation.navigate('Home')}
            >
              <Text style={styles.homeBtnText}>Back to Home</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.controlRow}>
            <TouchableOpacity
              style={styles.controlBtn}
              onPress={() => setFlipped(!flipped)}
            >
              <Text style={styles.controlBtnText}>⇅ Flip</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.controlBtn, styles.resignBtn]}
              onPress={handleResign}
            >
              <Text style={[styles.controlBtnText, styles.resignBtnText]}>
                Resign
              </Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {/* Move History */}
      <ScrollView style={styles.moveHistory} horizontal>
        {gameState.moveHistory.map((move, i) => (
          <View key={i} style={styles.moveItem}>
            {i % 2 === 0 && (
              <Text style={styles.moveNumber}>{Math.floor(i / 2) + 1}.</Text>
            )}
            <Text style={styles.moveNotation}>{move.notation}</Text>
          </View>
        ))}
      </ScrollView>

      {/* Promotion Modal */}
      {showPromotion && (
        <View style={styles.promotionOverlay}>
          <View style={styles.promotionModal}>
            <Text style={styles.promotionTitle}>Promote Pawn</Text>
            <View style={styles.promotionRow}>
              {PROMOTION_PIECES.map(pt => (
                <TouchableOpacity
                  key={pt}
                  style={styles.promotionBtn}
                  onPress={() => handlePromotion(pt)}
                >
                  <Text style={styles.promotionPiece}>
                    {getPieceSymbol({ type: pt, color: gameState.turn })}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0a0b14',
    paddingTop: 48,
  },

  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    marginBottom: 12,
  },
  backText: { color: '#9945FF', fontSize: 16, fontWeight: '600' },
  matchInfo: { alignItems: 'flex-end' },
  matchIdText: { color: '#5a6a7a', fontSize: 12 },
  wagerText: { color: '#14F195', fontSize: 14, fontWeight: '700' },

  playerBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 8,
  },
  playerName: { color: '#b8c4d4', fontSize: 14, fontWeight: '600' },
  playerNameYou: { color: '#f0e6ff', fontSize: 14, fontWeight: '700' },

  timerBox: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.05)',
  },
  timerActive: { backgroundColor: 'rgba(20,241,149,0.1)' },
  timerText: {
    color: '#5a6a7a',
    fontSize: 18,
    fontWeight: '700',
    fontFamily: 'monospace',
  },
  timerTextActive: { color: '#14F195' },

  boardContainer: {
    alignItems: 'center',
    paddingHorizontal: 20,
    marginVertical: 4,
  },
  boardRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  rankLabel: {
    width: 16,
    color: '#5a6a7a',
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center',
  },
  fileLabels: {
    flexDirection: 'row',
    paddingLeft: 16,
  },
  fileLabel: {
    width: SQUARE_SIZE,
    color: '#5a6a7a',
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center',
    paddingTop: 2,
  },

  square: {
    width: SQUARE_SIZE,
    height: SQUARE_SIZE,
    justifyContent: 'center',
    alignItems: 'center',
  },
  lightSquare: { backgroundColor: '#2a2d3e' },
  darkSquare: { backgroundColor: '#1a1b2e' },
  selectedSquare: { backgroundColor: '#4a2d7e' },
  lastMoveSquare: { backgroundColor: '#2d1d4e' },
  checkSquare: { backgroundColor: '#6e1a1a' },

  legalDot: {
    position: 'absolute',
    zIndex: 1,
  },
  legalMove: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: 'rgba(153,69,255,0.35)',
  },
  legalCapture: {
    width: '90%',
    height: '90%',
    borderRadius: 4,
    borderWidth: 2,
    borderColor: 'rgba(153,69,255,0.5)',
    backgroundColor: 'rgba(153,69,255,0.15)',
  },

  pieceText: {
    fontSize: SQUARE_SIZE * 0.7,
    zIndex: 2,
  },
  whitePiece: { color: '#f0e6ff' },
  blackPiece: { color: '#1a0a2e' },
  selectedPiece: { transform: [{ scale: 1.1 }] },

  controls: {
    paddingHorizontal: 20,
    paddingVertical: 8,
  },
  controlRow: {
    flexDirection: 'row',
    gap: 12,
  },
  controlBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(153,69,255,0.2)',
    backgroundColor: 'rgba(153,69,255,0.06)',
    alignItems: 'center',
  },
  controlBtnText: { color: '#b8a0d4', fontSize: 14, fontWeight: '600' },
  resignBtn: {
    borderColor: 'rgba(255,80,80,0.2)',
    backgroundColor: 'rgba(255,80,80,0.06)',
  },
  resignBtnText: { color: '#ff5050' },

  gameOverContainer: { alignItems: 'center', gap: 12 },
  gameOverText: {
    color: '#14F195',
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
  },
  claimBtn: {
    backgroundColor: '#14F195',
    paddingVertical: 14,
    paddingHorizontal: 40,
    borderRadius: 12,
  },
  claimBtnText: { color: '#0a0b14', fontSize: 16, fontWeight: '700' },
  homeBtn: {
    paddingVertical: 12,
    paddingHorizontal: 30,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(153,69,255,0.2)',
  },
  homeBtnText: { color: '#b8a0d4', fontSize: 14, fontWeight: '600' },

  moveHistory: {
    maxHeight: 36,
    paddingHorizontal: 20,
    marginTop: 8,
  },
  moveItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 8,
    paddingVertical: 4,
    paddingHorizontal: 6,
    borderRadius: 4,
    backgroundColor: 'rgba(255,255,255,0.03)',
  },
  moveNumber: { color: '#4a5a6a', fontSize: 12, marginRight: 3 },
  moveNotation: { color: '#8a9aaa', fontSize: 13, fontWeight: '500' },

  promotionOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 100,
  },
  promotionModal: {
    backgroundColor: '#1a1b2e',
    borderRadius: 16,
    padding: 24,
    borderWidth: 1,
    borderColor: 'rgba(153,69,255,0.3)',
  },
  promotionTitle: {
    color: '#b8c4d4',
    fontSize: 14,
    textTransform: 'uppercase',
    letterSpacing: 2,
    marginBottom: 16,
    textAlign: 'center',
  },
  promotionRow: { flexDirection: 'row', gap: 12 },
  promotionBtn: {
    width: 60,
    height: 60,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 1,
    borderColor: 'rgba(153,69,255,0.3)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  promotionPiece: { fontSize: 36 },
});
