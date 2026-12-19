import React, { useState } from 'react';
import { View, StyleSheet, ScrollView, ActivityIndicator, useWindowDimensions } from 'react-native';
import { Surface, Text, Searchbar } from 'react-native-paper';
import { useSelector } from 'react-redux';

import ProductList from './ProductList';
import SearchedProduct from './SearchedProduct';
import CategoryFilter from './CategoryFilter';
import { getCategoryId } from '../../utils/posCalculations';
import { getProductGridColumns } from '../../utils/productGrid';
import { useAppTheme } from '../../Context/Store/AppTheme';

const ProductContainer = () => {
  const { height } = useWindowDimensions();
  const { products, categories, loading } = useSelector((state) => state.pos);
  const { colors } = useAppTheme();
  const [focus, setFocus] = useState(false);
  const [active, setActive] = useState(-1);
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [keyword, setKeyword] = useState('');
  const [gridWidth, setGridWidth] = useState(0);
  const availableWidth = Math.max(0, gridWidth - 12);
  const columns = getProductGridColumns(availableWidth);
  const cardWidth =
    availableWidth > 0
      ? Math.max(0, Math.min(160, availableWidth / columns - 6))
      : 132;

  const productsFiltered = products.filter((i) => {
    const q = keyword.trim().toLowerCase();
    if (!q) return true;
    return (
      i.name?.toLowerCase().includes(q) ||
      i.brand?.toLowerCase().includes(q) ||
      i.barcode?.toLowerCase().includes(q) ||
      i.sku?.toLowerCase().includes(q)
    );
  });

  const productsCtg =
    selectedCategory === 'all'
      ? products
      : products.filter((i) => getCategoryId(i.category) === selectedCategory);

  const changeCtg = (ctg) => {
    setSelectedCategory(ctg);
  };

  if (loading && products.length === 0) {
    return (
      <View style={[styles.loader, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color="#0F766E" />
      </View>
    );
  }

  return (
    <Surface style={[styles.screen, { backgroundColor: colors.background }]}>
      <Searchbar
        placeholder="Search name, barcode, or SKU"
        onChangeText={(text) => {
          setKeyword(text);
          setFocus(Boolean(text.trim()));
        }}
        value={keyword}
        onClearIconPress={() => {
          setKeyword('');
          setFocus(false);
        }}
        style={[
          styles.searchBar,
          {
            backgroundColor: colors.surface,
          },
        ]}
      />

      {focus ? (
        <SearchedProduct productsFiltered={productsFiltered} />
      ) : (
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          <CategoryFilter
            categories={categories}
            categoryFilter={changeCtg}
            productsCtg={productsCtg}
            active={active}
            setActive={setActive}
          />
          {productsCtg.length > 0 ? (
            <View
              style={styles.listContainer}
              onLayout={({ nativeEvent }) => {
                setGridWidth(nativeEvent.layout.width);
              }}
            >
              {productsCtg.map((item, index) => (
                <ProductList
                  key={item.id}
                  item={item}
                  columns={columns}
                  cardWidth={cardWidth}
                  index={index}
                />
              ))}
            </View>
          ) : (
            <View style={[styles.center, { height: height / 2 }]}>
              <Text style={{ color: colors.secondaryText }}>No products found</Text>
            </View>
          )}
        </ScrollView>
      )}
    </Surface>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, width: '100%', backgroundColor: '#F1F5F9' },
  loader: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#F1F5F9' },
  searchBar: { margin: 10, borderRadius: 12, backgroundColor: '#FFFFFF' },
  scrollContent: { width: '100%', paddingBottom: 24 },
  listContainer: {
    flexDirection: 'row',
    alignItems: 'stretch',
    flexWrap: 'wrap',
    paddingHorizontal: 6,
    width: '100%',
  },
  center: { justifyContent: 'center', alignItems: 'center' },
});

export default ProductContainer;
