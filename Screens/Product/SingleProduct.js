import React from 'react';
import { View, StyleSheet, Text, ScrollView, TouchableOpacity } from 'react-native';
import { Surface } from 'react-native-paper';
import { useDispatch, useSelector } from 'react-redux';
import Toast from 'react-native-toast-message';
import { tryAddProductToCart } from '../../Redux/Actions/posActions';
import { formatCurrency, getStockStatus } from '../../utils/posCalculations';
import ProductImage from '../../Shared/ProductImage';

const SingleProduct = ({ route }) => {
  const dispatch = useDispatch();
  const routeItem = route.params?.item;
  const { products, settings } = useSelector((state) => state.pos);
  const currencySymbol = settings?.currencySymbol || '₱';

  const item = products.find((p) => p.id === routeItem?.id) || routeItem;
  if (!item) return null;

  const stockStatus = getStockStatus(item);

  const handleAdd = () => {
    const res = dispatch(tryAddProductToCart(item, 1));
    if (res.ok) {
      Toast.show({
        topOffset: 55,
        type: 'success',
        text1: `${item.name} added to Cashier`,
      });
    } else {
      Toast.show({
        topOffset: 55,
        type: 'error',
        text1: res.reason === 'stock_limit' ? 'Stock limit reached' : 'Out of stock',
      });
    }
  };

  return (
    <Surface style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <ProductImage
          uri={item.image}
          resizeMode="contain"
          style={styles.image}
        />

        <View style={styles.contentContainer}>
          <View style={[styles.badge, { backgroundColor: stockStatus.bg }]}>
            <Text style={[styles.badgeText, { color: stockStatus.color }]}>
              {item.countInStock} in stock • {stockStatus.label}
            </Text>
          </View>
          <Text style={styles.contentHeader}>{item.name}</Text>
          <Text style={styles.brandText}>{item.brand}</Text>
          <Text style={styles.price}>{formatCurrency(item.price, currencySymbol)}</Text>
          <Text style={styles.codeText}>
            Barcode: {item.barcode || '—'} • SKU: {item.sku || '—'}
          </Text>
          {!!item.description && (
            <Text style={styles.description}>{item.description}</Text>
          )}
        </View>
      </ScrollView>

      <View style={styles.bottomBar}>
        <TouchableOpacity
          style={[
            styles.addBtn,
            item.countInStock <= 0 && { backgroundColor: '#9CA3AF' },
          ]}
          disabled={item.countInStock <= 0}
          onPress={handleAdd}
        >
          <Text style={styles.addBtnText}>
            {item.countInStock > 0 ? 'Add to Cashier' : 'Out of Stock'}
          </Text>
        </TouchableOpacity>
      </View>
    </Surface>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  scrollContent: { padding: 16, paddingBottom: 100 },
  image: { width: '100%', height: 220, backgroundColor: '#F8FAFC', borderRadius: 12 },
  contentContainer: { marginTop: 16, alignItems: 'center' },
  badge: { paddingHorizontal: 12, paddingVertical: 4, borderRadius: 14, marginBottom: 10 },
  badgeText: { fontSize: 12, fontWeight: '700' },
  contentHeader: { fontWeight: '800', fontSize: 22, color: '#0F172A', textAlign: 'center' },
  brandText: { fontSize: 15, color: '#64748B', marginTop: 4 },
  price: { fontSize: 26, fontWeight: '800', color: '#0F766E', marginTop: 10 },
  codeText: { fontSize: 12, color: '#64748B', marginTop: 6 },
  description: {
    fontSize: 14,
    color: '#334155',
    marginTop: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    padding: 14,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  addBtn: {
    backgroundColor: '#0F766E',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  addBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 15 },
});

export default SingleProduct;
