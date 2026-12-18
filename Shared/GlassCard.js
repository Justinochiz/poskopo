import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';

const GlassCard = ({ children, style, dark = false, padded = true }) => {
  return (
    <View
      style={[
        styles.base,
        dark ? styles.dark : styles.light,
        padded && styles.padded,
        Platform.OS === 'web' && styles.webGlass,
        style,
      ]}
    >
      {children}
    </View>
  );
};

const styles = StyleSheet.create({
  base: {
    borderRadius: 18,
    borderWidth: 1,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 20,
    elevation: 4,
  },
  light: {
    backgroundColor: 'rgba(255, 255, 255, 0.74)',
    borderColor: 'rgba(255, 255, 255, 0.92)',
  },
  dark: {
    backgroundColor: 'rgba(15, 23, 42, 0.84)',
    borderColor: 'rgba(255, 255, 255, 0.16)',
  },
  padded: {
    padding: 16,
  },
  webGlass: {
    backdropFilter: 'blur(16px)',
    WebkitBackdropFilter: 'blur(16px)',
  },
});

export default GlassCard;
