import React, { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '../Context/Store/AppTheme';

const ProductImage = ({ uri, style, resizeMode = 'contain', retryable = true }) => {
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const { colors } = useAppTheme();

  useEffect(() => {
    setFailed(false);
    setAttempt(0);
  }, [uri]);

  if (!uri || failed) {
    return (
      <View style={[styles.fallback, style, { backgroundColor: colors.mutedSurface }]}>
        <Ionicons name="cube-outline" size={22} color={colors.secondaryText} />
        <Text style={[styles.fallbackText, { color: colors.secondaryText }]}>No photo</Text>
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
            <Text style={[styles.retryText, { color: colors.primary }]}>Retry</Text>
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
    borderRadius: 8,
    gap: 2,
  },
  fallbackText: { fontSize: 10, fontWeight: '600' },
  retryText: { fontSize: 10, fontWeight: '800' },
});

export default ProductImage;
