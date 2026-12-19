import React from 'react';
import { StyleSheet, View, Text } from 'react-native';
import { useDispatch, useSelector } from 'react-redux';
import Toast from 'react-native-toast-message';
import { tryAddProductToCart } from '../../Redux/Actions/posActions';
import { formatCurrency, getStockStatus } from '../../utils/posCalculations';
import ProductImage from '../../Shared/ProductImage';
import TactilePressable from '../../Shared/TactilePressable';
import { useAppTheme } from '../../Context/Store/AppTheme';

const ProductCard = (props) => {
  const { name, price, image, countInStock, unitLabel } = props;
  const dispatch = useDispatch();
  const { colors } = useAppTheme();
  const currencySymbol = useSelector((state) => state.pos.settings?.currencySymbol || '₱');
  const stockStatus = getStockStatus(props);

  const handleAdd = () => {
    const res = dispatch(tryAddProductToCart(props, 1));
    if (res.ok) {
      Toast.show({
        topOffset: 55,
        type: 'success',
        text1: `${name} added to cart (${res.nextQty})`,
      });
    } else if (res.reason === 'stock_limit') {
      Toast.show({
        topOffset: 55,
        type: 'error',
        text1: 'Stock Limit Reached',
        text2: `Only ${res.available} unit(s) available`,
      });
    } else {
      Toast.show({
        topOffset: 55,
        type: 'error',
        text1: 'Out of Stock',
      });
    }
  };

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: colors.surface, borderColor: colors.border },
      ]}
    >
      <View style={[styles.stockPill, { backgroundColor: stockStatus.bg }]}>
        <Text
          style={[styles.stockText, { color: stockStatus.color }]}
          numberOfLines={1}
        >
          {countInStock > 0 ? `${countInStock} left` : 'Out'}
        </Text>
      </View>

      <ProductImage uri={image} style={styles.image} resizeMode="contain" />

      <Text style={[styles.title, { color: colors.text }]} numberOfLines={2}>
        {name}
      </Text>

      <View style={styles.actionSlot}>
        {!!unitLabel && (
          <View style={styles.unitPill}>
            <Text style={styles.unitText} numberOfLines={1}>{unitLabel}</Text>
          </View>
        )}
        <View style={styles.priceRow}>
          <Text style={[styles.price, { color: colors.primary }]} numberOfLines={1}>
            {formatCurrency(price, currencySymbol)}
          </Text>
          {countInStock > 0 ? (
            <TactilePressable style={styles.addBtn} onPress={handleAdd}>
              <Text style={styles.addBtnText} numberOfLines={1}>Add</Text>
            </TactilePressable>
          ) : (
            <View style={styles.unavailable}>
              <Text style={styles.unavailableText} numberOfLines={1}>Out</Text>
            </View>
          )}
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    minHeight: 292,
    minWidth: 0,
    padding: 9,
    borderRadius: 14,
    alignItems: 'stretch',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  stockPill: {
    alignSelf: 'flex-start',
    flexShrink: 0,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 12,
  },
  stockText: { fontSize: 11, fontWeight: '700', fontVariant: ['tabular-nums'] },
  image: {
    width: '100%',
    height: 116,
    marginVertical: 8,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
  },
  title: {
    width: '100%',
    minWidth: 0,
    minHeight: 36,
    lineHeight: 18,
    fontWeight: '700',
    fontSize: 15,
    color: '#0F172A',
    textAlign: 'left',
  },
  unitPill: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginBottom: 7,
    borderRadius: 8,
    backgroundColor: '#FEF3C7',
  },
  unitText: { fontSize: 10, fontWeight: '700', color: '#78350F' },
  price: {
    flex: 1,
    minWidth: 0,
    fontSize: 16,
    fontWeight: '800',
    color: '#0F766E',
    fontVariant: ['tabular-nums'],
  },
  actionSlot: { width: '100%', marginTop: 'auto' },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 38 },
  addBtn: {
    minWidth: 42,
    backgroundColor: '#0F766E',
    height: 38,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 7,
  },
  addBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 12 },
  unavailable: {
    minWidth: 42,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: '#FEF2F2',
    paddingHorizontal: 6,
  },
  unavailableText: { color: '#B91C1C', fontWeight: '700', fontSize: 11, textAlign: 'center' },
});

export default ProductCard;
