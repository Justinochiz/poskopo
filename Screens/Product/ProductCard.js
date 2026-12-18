import React from 'react';
import { StyleSheet, View, Text } from 'react-native';
import { useDispatch, useSelector } from 'react-redux';
import Toast from 'react-native-toast-message';
import { tryAddProductToCart } from '../../Redux/Actions/posActions';
import { formatCurrency, getStockStatus } from '../../utils/posCalculations';
import ProductImage from '../../Shared/ProductImage';
import TactilePressable from '../../Shared/TactilePressable';

const ProductCard = (props) => {
  const { name, price, image, countInStock, barcode, sku, compact = false } = props;
  const dispatch = useDispatch();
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
    <View style={[styles.container, compact && styles.compactContainer]}>
      <View style={[styles.stockPill, { backgroundColor: stockStatus.bg }]}>
        <Text
          style={[styles.stockText, { color: stockStatus.color }]}
          numberOfLines={1}
        >
          {countInStock > 0 ? `${countInStock} left` : 'Out'}
        </Text>
      </View>

      <ProductImage uri={image} style={styles.image} resizeMode="contain" />

      <Text style={[styles.title, compact && styles.compactTitle]} numberOfLines={2}>
        {name}
      </Text>
      <Text style={styles.code} numberOfLines={1}>
        {barcode || sku || ''}
      </Text>
      <Text style={[styles.price, compact && styles.compactPrice]} numberOfLines={1}>
        {formatCurrency(price, currencySymbol)}
      </Text>

      <View style={styles.actionSlot}>
        {countInStock > 0 ? (
          <TactilePressable style={styles.addBtn} onPress={handleAdd}>
            <Text style={[styles.addBtnText, compact && styles.compactButtonText]} numberOfLines={1}>
              Add to Cart
            </Text>
          </TactilePressable>
        ) : (
          <View style={styles.unavailable}>
            <Text style={styles.unavailableText} numberOfLines={1}>Out of Stock</Text>
          </View>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    margin: 0,
    flex: 1,
    minWidth: 0,
    padding: 10,
    borderRadius: 12,
    alignItems: 'stretch',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  compactContainer: { padding: 6 },
  stockPill: {
    alignSelf: 'flex-end',
    flexShrink: 0,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  stockText: { fontSize: 10, fontWeight: '700', fontVariant: ['tabular-nums'] },
  image: {
    width: '100%',
    aspectRatio: 1,
    marginVertical: 6,
    borderRadius: 8,
    backgroundColor: '#F8FAFC',
  },
  title: {
    width: '100%',
    minWidth: 0,
    minHeight: 36,
    lineHeight: 18,
    fontWeight: '700',
    fontSize: 14,
    color: '#0F172A',
    textAlign: 'center',
  },
  compactTitle: { minHeight: 28, lineHeight: 14, fontSize: 11 },
  code: {
    width: '100%',
    minWidth: 0,
    height: 16,
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
    textAlign: 'center',
  },
  price: {
    height: 24,
    fontSize: 17,
    fontWeight: '800',
    color: '#0F766E',
    marginVertical: 6,
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
  compactPrice: { height: 20, fontSize: 14, marginVertical: 4 },
  actionSlot: { width: '100%', marginTop: 'auto' },
  addBtn: {
    width: '100%',
    backgroundColor: '#0F766E',
    height: 44,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  compactButtonText: { fontSize: 11 },
  unavailable: {
    width: '100%',
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: '#FEF2F2',
  },
  unavailableText: { color: '#B91C1C', fontWeight: '700', fontSize: 11, textAlign: 'center' },
});

export default ProductCard;
