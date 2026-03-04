/**
 * Sol Chess - Main App Entry Point
 * React Native app with Solana Mobile Wallet Adapter integration
 */

import 'react-native-get-random-values';
import { Buffer } from 'buffer';
global.Buffer = global.Buffer || Buffer;

import React from 'react';
import { StatusBar } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import HomeScreen from './screens/HomeScreen';
import GameScreen from './screens/GameScreen';
import LobbyScreen from './screens/LobbyScreen';
import ProfileScreen from './screens/ProfileScreen';
import { WalletProvider } from './hooks/useWallet';

export type RootStackParamList = {
  Home: undefined;
  Lobby: undefined;
  Game: {
    matchId: number;
    playerColor: 'white' | 'black';
    wagerSol: number;
    opponentAddress?: string;
  };
  Profile: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();

export default function App() {
  return (
    <WalletProvider>
      <NavigationContainer>
        <StatusBar barStyle="light-content" backgroundColor="#0a0b14" />
        <Stack.Navigator
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: '#0a0b14' },
            animation: 'slide_from_right',
          }}
        >
          <Stack.Screen name="Home" component={HomeScreen} />
          <Stack.Screen name="Lobby" component={LobbyScreen} />
          <Stack.Screen name="Game" component={GameScreen} />
          <Stack.Screen name="Profile" component={ProfileScreen} />
        </Stack.Navigator>
      </NavigationContainer>
    </WalletProvider>
  );
}
