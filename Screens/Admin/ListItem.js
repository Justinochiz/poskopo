import React from 'react';
import { View, StyleSheet, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import ProductImage from '../../Shared/ProductImage';
import TactilePressable from '../../Shared/TactilePressable';
import { formatCurrency, getStockStatus } from '../../utils/posCalculations';

const TouchableOpacity = TactilePressable;
const ListItem = ({ item, currencySymbol = '₱', deleteProduct, onRestock }) => {
  const navigation = useNavigation();
  const stockStatus = getStockStatus(item);

  return (
    <View style={styles.card}>
      <ProductImage uri={item.image} resizeMode="contain" style={styles.image} />

      <View style={styles.infoCol}>
        <View style={styles.topRow}>
          <Text style={styles.name} numberOfLines={1}>
            {item.name}
          </Text>
          <View style={[styles.stockBadge, { backgroundColor: stockStatus.bg }]}>
            <Text
              style={[styles.stockText, { color: stockStatus.color }]}
              numberOfLines={1}
            >
              {item.countInStock} • {stockStatus.label}
            </Text>
          </View>
        </View>

        <Text style={styles.meta} numberOfLines={1}>
          {item.brand} • {item.category?.name || 'Uncategorized'}
        </Text>
        <Text style={styles.codes} numberOfLines={1}>
          Barcode: {item.barcode || '—'} • SKU: {item.sku || '—'}
        </Text>

        <View style={styles.bottomRow}>
          <Text style={styles.price}>{formatCurrency(item.price, currencySymbol)}</Text>

          <View style={styles.actions}>
            <TouchableOpacity
              style={styles.restockBtn}
              onPress={() => onRestock?.(item)}
            >
              <Ionicons name="add-outline" size={14} color="#0F766E" />
              <Text style={styles.restockText}>Restock</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.iconBtn}
              onPress={() => navigation.navigate('ProductForm', { item })}
            >
              <Ionicons name="create-outline" size={18} color="#0369A1" />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.iconBtn}
              onPress={() => deleteProduct(item.id)}
            >
              <Ionicons name="trash-outline" size={18} color="#DC2626" />
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    gap: 10,
  },
  image: {
    width: 52,
    height: 52,
    borderRadius: 8,
    backgroundColor: '#F8FAFC',
  },
  infoCol: { flex: 1, minWidth: 0 },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  name: { flex: 1, fontSize: 15, fontWeight: '700', color: '#0F172A' },
  stockBadge: { flexShrink: 0, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10 },
  stockText: { fontSize: 11, fontWeight: '700', fontVariant: ['tabular-nums'] },
  meta: { fontSize: 12, color: '#475569', marginTop: 2 },
  codes: { fontSize: 11, color: '#64748B', marginTop: 2 },
  bottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
  },
  price: { fontSize: 16, fontWeight: '800', color: '#0F766E', fontVariant: ['tabular-nums'] },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  restockBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: '#CCFBF1',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
  },
  restockText: { fontSize: 12, fontWeight: '700', color: '#0F766E' },
  iconBtn: {
    padding: 6,
    borderRadius: 8,
    backgroundColor: '#F8FAFC',
  },
});

export default ListItem;
