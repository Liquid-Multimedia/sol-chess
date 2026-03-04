const { getDefaultConfig, mergeConfig } = require('@react-native/metro-config');

/**
 * Metro configuration for Sol Chess
 * https://reactnative.dev/docs/metro
 *
 * Includes extra module resolution needed for Solana web3.js
 * and crypto polyfills to work in React Native.
 */

const defaultConfig = getDefaultConfig(__dirname);

const config = {
  resolver: {
    extraNodeModules: {
      crypto: require.resolve('react-native-get-random-values'),
      buffer: require.resolve('buffer'),
      stream: require.resolve('readable-stream'),
    },
  },
  transformer: {
    getTransformOptions: async () => ({
      transform: {
        experimentalImportSupport: false,
        inlineRequires: true,
      },
    }),
  },
};

module.exports = mergeConfig(defaultConfig, config);
