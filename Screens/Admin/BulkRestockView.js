import React, { useMemo, useState, useCallback } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useSelector } from 'react-redux';
import { FadeInDown, useReducedMotion } from 'react-native-reanimated';

import GlassCard from '../../Shared/GlassCard';
import ProductImage from '../../Shared/ProductImage';
import TactilePressable from '../../Shared/TactilePressable';
import { MOTION_TOKENS } from '../../Shared/motionTokens';
import RestockChecklist from './RestockChecklist';
import { buildMonthlyProductMovement } from '../../utils/posAnalytics';
import {
  formatCurrency,
  getCategoryId,
  getStockStatus,
} from '../../utils/posCalculations';

const TouchableOpacity = TactilePressable;
const MOVEMENT_FILTERS = [
  { id: 'all', label: 'All movement' },
  { id: 'fast', label: 'Fast moving' },
  { id: 'slow', label: 'Slow moving' },
];

const ProductCatalogCard = ({ product, currencySymbol, index, width, onEdit }) => {
  const reducedMotion = useReducedMotion();
  const status = getStockStatus(product);
  const entering =
    reducedMotion || index >= 6
      ? undefined
      : FadeInDown.duration(MOTION_TOKENS.entranceDuration).delay(
          Math.min(index * MOTION_TOKENS.staggerStep, MOTION_TOKENS.maxStaggerDelay)
        );

  return (
    <TactilePressable
      entering={entering}
      style={[styles.productCard, { width }]}
      onPress={() => onEdit(product)}
      accessibilityRole="button"
      accessibilityLabel={`Edit ${product.name}, ${formatCurrency(
        product.price,
        currencySymbol
      )}, ${product.countInStock} in stock`}
    >
      <ProductImage uri={product.image} style={styles.productImage} />
      <Text style={styles.productName} numberOfLines={2}>{product.name}</Text>
      <Text style={styles.productPrice} numberOfLines={1}>
        {formatCurrency(product.price, currencySymbol)}
      </Text>
      <View style={[styles.stockBadge, { backgroundColor: status.bg }]}>
        <Text style={[styles.stockBadgeText, { color: status.color }]} numberOfLines={1}>
          {status.label} · {product.countInStock}
        </Text>
      </View>
      <View style={styles.cardFooter}>
        <Text style={styles.salesLabel} numberOfLines={1}>
          30-day sales: {product.monthlySold}
        </Text>
        <View
          style={[
            styles.movementBadge,
            product.movement === 'fast' ? styles.fastBadge : styles.slowBadge,
          ]}
        >
          <Text
            style={[
              styles.movementBadgeText,
              product.movement === 'fast' ? styles.fastText : styles.slowText,
            ]}
          >
            {product.movement === 'fast' ? 'Fast' : 'Slow'}
          </Text>
        </View>
      </View>
      <Text style={styles.editHint}>Edit product</Text>
    </TactilePressable>
  );
};

const BulkRestockView = ({ initialSupplierId = '' }) => {
  const navigation = useNavigation();
  const { width } = useWindowDimensions();
  const productColumns = width >= 1280 ? 10 : width >= 640 ? 3 : 2;
  const { products, categories, transactions, settings } = useSelector((state) => state.pos);
  const currencySymbol = settings?.currencySymbol || '₱';
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [movementFilter, setMovementFilter] = useState('all');
  const [catalogWidth, setCatalogWidth] = useState(0);
  const [screen, setScreen] = useState('catalog');
  const [autoOpenImport, setAutoOpenImport] = useState(false);

  const movementProducts = useMemo(
    () => buildMonthlyProductMovement(products, transactions),
    [products, transactions]
  );
  const categoryNameByProductId = useMemo(() => {
    const categoryById = new Map(
      categories.map((category) => [String(category.id || category._id), category.name])
    );
    return new Map(
      products.map((product) => {
        const categoryValue = product.category;
        const categoryId = String(
          product.categoryId || getCategoryId(categoryValue) || ''
        );
        const directName =
          typeof categoryValue === 'string'
            ? categoryById.get(categoryId) || categoryValue
            : categoryValue?.name;
        return [
          product.id,
          directName || categoryById.get(categoryId) || 'Uncategorized',
        ];
      })
    );
  }, [categories, products]);

  const filteredProducts = useMemo(() => {
    const search = query.trim().toLowerCase();
    return movementProducts.filter((product) => {
      const categoryName = categoryNameByProductId.get(product.id) || 'Uncategorized';
      if (categoryFilter !== 'all' && categoryName !== categoryFilter) return false;
      if (movementFilter !== 'all' && product.movement !== movementFilter) return false;
      if (!search) return true;
      return [
        product.name,
        product.barcode,
        product.sku,
        product.brand,
        categoryName,
      ].some((value) => String(value || '').toLowerCase().includes(search));
    });
  }, [categoryFilter, categoryNameByProductId, movementFilter, movementProducts, query]);

  const categoryOptions = useMemo(
    () => [
      'all',
      ...Array.from(new Set(Array.from(categoryNameByProductId.values()))).sort((a, b) =>
        a.localeCompare(b)
      ),
    ],
    [categoryNameByProductId]
  );

  const groupedProducts = useMemo(() => {
    const groups = new Map();
    filteredProducts.forEach((product) => {
      const categoryName = categoryNameByProductId.get(product.id) || 'Uncategorized';
      if (!groups.has(categoryName)) groups.set(categoryName, []);
      groups.get(categoryName).push(product);
    });
    return Array.from(groups.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [categoryNameByProductId, filteredProducts]);

  const openProductEditor = useCallback(
    (product) => navigation.navigate('ProductForm', { item: product }),
    [navigation]
  );

  const clearImportPrompt = useCallback(() => setAutoOpenImport(false), []);

  if (screen === 'checklist') {
    return (
      <RestockChecklist
        products={products}
        movementProducts={movementProducts}
        categoryNameByProductId={categoryNameByProductId}
        currencySymbol={currencySymbol}
        supplierId={initialSupplierId}
        autoOpenImport={autoOpenImport}
        onImportPromptOpened={clearImportPrompt}
        onBack={() => setScreen('catalog')}
        onEditProduct={openProductEditor}
      />
    );
  }

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.header}>
        <View style={styles.headerCopy}>
          <Text style={styles.title}>Bulk Restock</Text>
          <Text style={styles.subtitle}>
            Search and edit products, then prepare a confirmed restock checklist.
          </Text>
        </View>
        <View style={styles.headerActions}>
          <TouchableOpacity
            style={styles.secondaryButton}
            onPress={() => setScreen('checklist')}
          >
            <Ionicons name="clipboard-outline" size={17} color="#0F766E" />
            <Text style={styles.secondaryButtonText}>Restock Checklist</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.primaryButton}
            onPress={() => {
              setAutoOpenImport(true);
              setScreen('checklist');
            }}
          >
            <Ionicons name="flash-outline" size={17} color="#FFFFFF" />
            <Text style={styles.primaryButtonText}>Fast Restock</Text>
          </TouchableOpacity>
        </View>
      </View>

      <GlassCard style={styles.catalogControls}>
        <View style={styles.searchWrap}>
          <Ionicons name="search-outline" size={18} color="#0F766E" />
          <TextInput
            style={styles.searchInput}
            value={query}
            onChangeText={setQuery}
            placeholder="Search products, barcode, or SKU"
            placeholderTextColor="#64748B"
            returnKeyType="search"
          />
          {!!query && (
            <TouchableOpacity
              style={styles.clearSearch}
              onPress={() => setQuery('')}
              accessibilityLabel="Clear product search"
            >
              <Ionicons name="close-circle" size={19} color="#64748B" />
            </TouchableOpacity>
          )}
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={styles.filterRow}>
            {categoryOptions.map((option) => {
              const active = categoryFilter === option;
              return (
                <TouchableOpacity
                  key={option}
                  style={[styles.filterChip, active && styles.filterChipActive]}
                  onPress={() => setCategoryFilter(option)}
                >
                  <Text style={[styles.filterText, active && styles.filterTextActive]}>
                    {option === 'all' ? 'All categories' : option}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </ScrollView>

        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={styles.filterRow}>
            {MOVEMENT_FILTERS.map((filter) => {
              const active = movementFilter === filter.id;
              return (
                <TouchableOpacity
                  key={filter.id}
                  style={[styles.movementChip, active && styles.movementChipActive]}
                  onPress={() => setMovementFilter(filter.id)}
                >
                  <Ionicons
                    name={filter.id === 'fast' ? 'trending-up-outline' : 'swap-vertical-outline'}
                    size={14}
                    color={active ? '#0F766E' : '#475569'}
                  />
                  <Text style={[styles.filterText, active && styles.movementTextActive]}>
                    {filter.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </ScrollView>

        <View style={styles.summaryRow}>
          <Text style={styles.resultCount}>{filteredProducts.length} products</Text>
          <Text style={styles.movementNote}>Movement based on the last 30 days</Text>
        </View>
      </GlassCard>

      <View
        style={styles.catalog}
        onLayout={(event) => {
          const nextWidth = Math.round(event.nativeEvent.layout.width);
          if (nextWidth !== catalogWidth) setCatalogWidth(nextWidth);
        }}
      >
        {groupedProducts.length === 0 ? (
          <GlassCard style={styles.emptyState}>
            <Ionicons name="search-outline" size={30} color="#64748B" />
            <Text style={styles.emptyTitle}>No products found</Text>
            <Text style={styles.emptyText}>Try another search or category.</Text>
          </GlassCard>
        ) : (
          groupedProducts.map(([categoryName, categoryProducts]) => (
            <View key={categoryName} style={styles.categorySection}>
              <View style={styles.categoryHeader}>
                <Text style={styles.categoryTitle}>{categoryName}</Text>
                <Text style={styles.categoryCount}>{categoryProducts.length}</Text>
              </View>
              <View style={styles.productGrid}>
                {categoryProducts.map((product, index) => {
                  const gap = 9;
                  const cardWidth = catalogWidth
                    ? (catalogWidth - gap * (productColumns - 1)) / productColumns
                    : `${100 / productColumns}%`;
                  return (
                    <ProductCatalogCard
                      key={product.id}
                      product={product}
                      currencySymbol={currencySymbol}
                      index={index}
                      onEdit={openProductEditor}
                      width={cardWidth}
                    />
                  );
                })}
              </View>
            </View>
          ))
        )}
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { padding: 14, gap: 12, paddingBottom: 32 },
  header: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 },
  headerCopy: { flex: 1, minWidth: 220 },
  title: { color: '#0F172A', fontSize: 21, fontWeight: '800' },
  subtitle: { marginTop: 4, color: '#64748B', fontSize: 12 },
  headerActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  primaryButton: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 13,
    borderRadius: 11,
    backgroundColor: '#0F766E',
  },
  primaryButtonText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  secondaryButton: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 12,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
  },
  secondaryButtonText: { color: '#0F766E', fontSize: 12, fontWeight: '800' },
  catalogControls: { gap: 10 },
  searchWrap: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 11,
    backgroundColor: '#FFFFFF',
  },
  searchInput: { flex: 1, minWidth: 0, color: '#0F172A', fontSize: 13 },
  clearSearch: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  filterRow: { flexDirection: 'row', gap: 7, paddingVertical: 2 },
  filterChip: {
    minHeight: 38,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
  },
  filterChipActive: { backgroundColor: '#0F766E', borderColor: '#0F766E' },
  filterText: { color: '#475569', fontSize: 11, fontWeight: '700' },
  filterTextActive: { color: '#FFFFFF' },
  movementChip: {
    minHeight: 38,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
  },
  movementChipActive: { backgroundColor: '#CCFBF1', borderColor: '#0F766E' },
  movementTextActive: { color: '#0F766E' },
  summaryRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 6 },
  resultCount: { color: '#0F172A', fontSize: 12, fontWeight: '800' },
  movementNote: { color: '#64748B', fontSize: 11 },
  catalog: { gap: 16 },
  categorySection: { gap: 9 },
  categoryHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  categoryTitle: { color: '#0F172A', fontSize: 15, fontWeight: '800' },
  categoryCount: {
    minWidth: 24,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 12,
    backgroundColor: '#E2E8F0',
    color: '#334155',
    textAlign: 'center',
    fontSize: 10,
    fontWeight: '800',
  },
  productGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
  productCard: {
    minWidth: 0,
    padding: 8,
    gap: 5,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
  },
  productImage: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
  },
  productName: { color: '#0F172A', fontSize: 11, fontWeight: '800', minHeight: 28 },
  productPrice: { color: '#0F766E', fontSize: 12, fontWeight: '800', fontVariant: ['tabular-nums'] },
  stockBadge: { alignSelf: 'flex-start', maxWidth: '100%', paddingHorizontal: 6, paddingVertical: 4, borderRadius: 6 },
  stockBadgeText: { fontSize: 9, fontWeight: '800' },
  cardFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 3, marginTop: 2 },
  salesLabel: { flex: 1, minWidth: 0, color: '#64748B', fontSize: 9 },
  movementBadge: { paddingHorizontal: 5, paddingVertical: 3, borderRadius: 6 },
  fastBadge: { backgroundColor: '#D1FAE5' },
  slowBadge: { backgroundColor: '#E2E8F0' },
  movementBadgeText: { fontSize: 9, fontWeight: '800' },
  fastText: { color: '#047857' },
  slowText: { color: '#475569' },
  editHint: { color: '#0F766E', fontSize: 9, fontWeight: '700' },
  emptyState: { alignItems: 'center', gap: 7, paddingVertical: 26 },
  emptyTitle: { color: '#334155', fontSize: 15, fontWeight: '800' },
  emptyText: { color: '#64748B', fontSize: 12, textAlign: 'center' },
});

export default BulkRestockView;
