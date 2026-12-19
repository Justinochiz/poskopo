import React from 'react';
import { View, StyleSheet, FlatList, TouchableOpacity, Text } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSelector } from 'react-redux';
import { formatCurrency } from '../../utils/posCalculations';
import ProductImage from '../../Shared/ProductImage';
import { useAppTheme } from '../../Context/Store/AppTheme';

const SearchedProduct = ({ productsFiltered }) => {
  const navigation = useNavigation();
  const { colors } = useAppTheme();
  const currencySymbol = useSelector((state) => state.pos.settings?.currencySymbol || '₱');

  return (
    <View style={styles.container}>
      {productsFiltered.length > 0 ? (
        <FlatList
          data={productsFiltered}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ padding: 10, gap: 8 }}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={[styles.row, { backgroundColor: colors.surface, borderColor: colors.border }]}
              onPress={() => navigation.navigate('Product Detail', { item })}
            >
              <ProductImage
                uri={item.image}
                style={styles.thumb}
                resizeMode="contain"
              />
              <View style={{ flex: 1 }}>
                <Text style={[styles.name, { color: colors.text }]}>{item.name}</Text>
                <Text style={[styles.meta, { color: colors.secondaryText }]}>
                  {item.barcode || item.sku} • Stock: {item.countInStock}
                </Text>
              </View>
              <Text style={[styles.price, { color: colors.primary }]}>
                {formatCurrency(item.price, currencySymbol)}
              </Text>
            </TouchableOpacity>
          )}
        />
      ) : (
        <View style={styles.center}>
          <Text style={[styles.emptyText, { color: colors.secondaryText }]}>No products match your search</Text>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, width: '100%' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 10,
  },
  thumb: { width: 42, height: 42, borderRadius: 6, backgroundColor: '#F8FAFC' },
  name: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
  meta: { fontSize: 12, color: '#64748B', marginTop: 2 },
  price: { fontSize: 15, fontWeight: '800', color: '#0F766E' },
  center: { justifyContent: 'center', alignItems: 'center', height: 140 },
  emptyText: { color: '#64748B', fontWeight: '600' },
});

export default SearchedProduct;
