import React, { useMemo } from 'react';
import { View } from 'react-native';
import { FadeInDown, useReducedMotion } from 'react-native-reanimated';
import { useNavigation } from '@react-navigation/native';
import ProductCard from './ProductCard';
import TactilePressable from '../../Shared/TactilePressable';
import { MOTION_TOKENS } from '../../Shared/motionTokens';

const ProductList = ({ item, columns = 2, index = 0 }) => {
  const navigation = useNavigation();
  const reducedMotion = useReducedMotion();
  const entering = useMemo(() => {
    if (reducedMotion || index >= 6) return undefined;
    const delay = Math.min(index * MOTION_TOKENS.staggerStep, MOTION_TOKENS.maxStaggerDelay);
    return FadeInDown.duration(MOTION_TOKENS.entranceDuration).delay(delay);
  }, [index, reducedMotion]);

  return (
    <TactilePressable
      entering={entering}
      style={{ width: `${100 / columns}%`, minWidth: 0, paddingHorizontal: 3 }}
      onPress={() => navigation.navigate('Product Detail', { item })}
    >
      <View style={{ width: '100%', minWidth: 0 }}>
        <ProductCard {...item} compact={columns >= 8} />
      </View>
    </TactilePressable>
  );
};

export default ProductList;
