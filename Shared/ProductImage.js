import React, { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

const ProductImage = ({ uri, style, resizeMode = 'contain', retryable = true }) => {
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    setFailed(false);
    setAttempt(0);
  }, [uri]);

  if (!uri || failed) {
    return (
      <View style={[styles.fallback, style]}>
        <Ionicons name="cube-outline" size={22} color="#64748B" />
        <Text style={styles.fallbackText}>No photo</Text>
        {Boolean(uri && failed && retryable) && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Retry product photo"
            onPress={() => {
              setFailed(false);
              setAttempt((value) => value + 1);
            }}
            hitSlop={8}
          >
            <Text style={styles.retryText}>Retry</Text>
          </Pressable>
        )}
      </View>
    );
  }

  return (
    <Image
      key={attempt}
      source={{ uri }}
      style={style}
      resizeMode={resizeMode}
      onError={() => setFailed(true)}
      accessible
      accessibilityLabel="Product photo"
    />
  );
};

const styles = StyleSheet.create({
  fallback: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F1F5F9',
    borderRadius: 8,
    gap: 2,
  },
  fallbackText: { color: '#475569', fontSize: 10, fontWeight: '600' },
  retryText: { color: '#0F766E', fontSize: 10, fontWeight: '800' },
});

export default ProductImage;
