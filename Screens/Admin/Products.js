import React, { useState } from 'react';
import {
  View,
  Text,
  FlatList,
  ActivityIndicator,
  StyleSheet,
  TextInput,
  Modal,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useDispatch, useSelector } from 'react-redux';
import Toast from 'react-native-toast-message';

import ListItem from './ListItem';
import BarcodeScannerModal from '../../Shared/BarcodeScannerModal';
import { removeProduct, restockProduct } from '../../Redux/Actions/posActions';
import { getStockStatus } from '../../utils/posCalculations';
import TactilePressable from '../../Shared/TactilePressable';

const TouchableOpacity = TactilePressable;
const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'low', label: 'Low Stock' },
  { id: 'out', label: 'Out of Stock' },
];

const Products = () => {
  const navigation = useNavigation();
  const dispatch = useDispatch();
  const { products, loading, settings } = useSelector((state) => state.pos);
  const currencySymbol = settings?.currencySymbol || '₱';

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [scannerOpen, setScannerOpen] = useState(false);

  const [restockTarget, setRestockTarget] = useState(null);
  const [restockQty, setRestockQty] = useState('10');

  const lowCount = products.filter((p) => getStockStatus(p).tone === 'low').length;
  const outCount = products.filter((p) => getStockStatus(p).tone === 'out').length;
  const totalUnits = products.reduce((sum, p) => sum + (Number(p.countInStock) || 0), 0);

  const filteredProducts = products.filter((item) => {
    const tone = getStockStatus(item).tone;
    if (filter === 'low' && tone !== 'low' && tone !== 'out') return false;
    if (filter === 'out' && tone !== 'out') return false;

    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      item.name?.toLowerCase().includes(q) ||
      item.brand?.toLowerCase().includes(q) ||
      item.barcode?.toLowerCase().includes(q) ||
      item.sku?.toLowerCase().includes(q)
    );
  });

  const handleDelete = async (id) => {
    await dispatch(removeProduct(id));
    Toast.show({
      topOffset: 55,
      type: 'info',
      text1: 'Product removed from inventory',
    });
  };

  const openRestock = (item) => {
    setRestockTarget(item);
    setRestockQty('10');
  };

  const confirmRestock = async (deltaOverride) => {
    if (!restockTarget) return;
    const delta = Math.trunc(Number(deltaOverride ?? restockQty) || 0);
    if (!delta) return;
    const updated = await dispatch(restockProduct(restockTarget.id, delta));
    Toast.show({
      topOffset: 55,
      type: 'success',
      text1: `${updated.name} stock updated`,
      text2: `Current stock: ${updated.countInStock} units`,
    });
    setRestockTarget(null);
  };

  return (
    <View style={styles.screen}>
      {/* KPI Summary Row */}
      <View style={styles.kpiRow}>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiVal}>{products.length}</Text>
          <Text style={styles.kpiLbl}>SKUs</Text>
        </View>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiVal}>{totalUnits}</Text>
          <Text style={styles.kpiLbl}>Total Units</Text>
        </View>
        <View style={[styles.kpiCard, { backgroundColor: '#FEF3C7' }]}>
          <Text style={[styles.kpiVal, { color: '#B45309' }]}>{lowCount}</Text>
          <Text style={[styles.kpiLbl, { color: '#B45309' }]}>Low Stock</Text>
        </View>
        <View style={[styles.kpiCard, { backgroundColor: '#FEE2E2' }]}>
          <Text style={[styles.kpiVal, { color: '#DC2626' }]}>{outCount}</Text>
          <Text style={[styles.kpiLbl, { color: '#DC2626' }]}>Out</Text>
        </View>
      </View>

      {/* Action Buttons */}
      <View style={styles.actionRow}>
        <TouchableOpacity
          style={styles.primaryBtn}
          onPress={() => navigation.navigate('ProductForm')}
        >
          <Ionicons name="add-circle-outline" size={18} color="#FFFFFF" />
          <Text style={styles.primaryBtnText}>Add Product</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.secondaryBtn}
          onPress={() => navigation.navigate('Categories')}
        >
          <Ionicons name="pricetags-outline" size={16} color="#0F766E" />
          <Text style={styles.secondaryBtnText}>Categories</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.secondaryBtn}
          onPress={() => navigation.navigate('Orders')}
        >
          <Ionicons name="receipt-outline" size={16} color="#0F766E" />
          <Text style={styles.secondaryBtnText}>Sales</Text>
        </TouchableOpacity>
      </View>

      {/* Search + Camera Scan */}
      <View style={styles.searchRow}>
        <View style={styles.searchWrap}>
          <Ionicons name="search-outline" size={18} color="#64748B" />
          <TextInput
            style={styles.searchInput}
            value={search}
            onChangeText={setSearch}
            placeholder="Search name, barcode, SKU..."
            placeholderTextColor="#94A3B8"
          />
          {!!search && (
            <TouchableOpacity onPress={() => setSearch('')}>
              <Ionicons name="close-circle" size={18} color="#94A3B8" />
            </TouchableOpacity>
          )}
        </View>
        <TouchableOpacity
          style={styles.scanBtn}
          onPress={() => setScannerOpen(true)}
        >
          <Ionicons name="barcode-outline" size={20} color="#FFFFFF" />
        </TouchableOpacity>
      </View>

      {/* Stock Filter Pills */}
      <View style={styles.filterRow}>
        {FILTERS.map((f) => {
          const active = filter === f.id;
          return (
            <TouchableOpacity
              key={f.id}
              style={[styles.filterChip, active && styles.filterChipActive]}
              onPress={() => setFilter(f.id)}
            >
              <Text style={[styles.filterText, active && styles.filterTextActive]}>
                {f.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {loading ? (
        <View style={styles.spinner}>
          <ActivityIndicator size="large" color="#0F766E" />
        </View>
      ) : (
        <FlatList
          data={filteredProducts}
          keyExtractor={(item) => item.id}
          renderItem={({ item, index }) => (
            <ListItem
              item={item}
              index={index}
              currencySymbol={currencySymbol}
              deleteProduct={handleDelete}
              onRestock={openRestock}
            />
          )}
          contentContainerStyle={{ paddingBottom: 24, gap: 8 }}
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Text style={styles.emptyText}>No products match this filter.</Text>
            </View>
          }
        />
      )}

      <BarcodeScannerModal
        visible={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onScanned={(code) => setSearch(code)}
        title="Find Product by Barcode"
      />

      {/* Quick Restock Modal */}
      <Modal
        visible={Boolean(restockTarget)}
        transparent
        animationType="fade"
        onRequestClose={() => setRestockTarget(null)}
      >
        <View style={styles.backdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Restock Inventory</Text>
            <Text style={styles.modalSub}>
              {restockTarget?.name} (Current: {restockTarget?.countInStock} units)
            </Text>

            <View style={styles.quickRestockRow}>
              {[5, 10, 25, 50].map((qty) => (
                <TouchableOpacity
                  key={qty}
                  style={styles.quickChip}
                  onPress={() => confirmRestock(qty)}
                >
                  <Text style={styles.quickChipText}>+{qty}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.inputLabel}>Or custom quantity to add:</Text>
            <TextInput
              style={styles.modalInput}
              value={restockQty}
              onChangeText={setRestockQty}
              keyboardType="number-pad"
              placeholder="10"
            />

            <View style={styles.modalFooter}>
              <TouchableOpacity
                style={styles.modalCancel}
                onPress={() => setRestockTarget(null)}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.modalConfirm}
                onPress={() => confirmRestock()}
              >
                <Text style={styles.modalConfirmText}>Add Stock</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F1F5F9', padding: 12 },
  kpiRow: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  kpiCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  kpiVal: { fontSize: 18, fontWeight: '800', color: '#0F172A' },
  kpiLbl: { fontSize: 11, fontWeight: '600', color: '#64748B', marginTop: 2 },
  actionRow: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  primaryBtn: {
    flex: 1.4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#0F766E',
    paddingVertical: 10,
    borderRadius: 10,
  },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  secondaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#0F766E',
    paddingVertical: 10,
    borderRadius: 10,
  },
  secondaryBtnText: { color: '#0F766E', fontWeight: '700', fontSize: 13 },
  searchRow: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  searchWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingHorizontal: 10,
    height: 42,
  },
  searchInput: { flex: 1, fontSize: 14, color: '#0F172A' },
  scanBtn: {
    width: 44,
    height: 42,
    borderRadius: 10,
    backgroundColor: '#0F766E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterRow: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  filterChipActive: { backgroundColor: '#0F172A', borderColor: '#0F172A' },
  filterText: { fontSize: 12, fontWeight: '600', color: '#334155' },
  filterTextActive: { color: '#FFFFFF' },
  spinner: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  emptyBox: { paddingVertical: 40, alignItems: 'center' },
  emptyText: { color: '#64748B', fontWeight: '600' },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalCard: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 18,
  },
  modalTitle: { fontSize: 18, fontWeight: '700', color: '#111827' },
  modalSub: { fontSize: 13, color: '#6B7280', marginTop: 4, marginBottom: 12 },
  quickRestockRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  quickChip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#CCFBF1',
    alignItems: 'center',
  },
  quickChipText: { color: '#0F766E', fontWeight: '800', fontSize: 14 },
  inputLabel: { fontSize: 12, fontWeight: '600', color: '#4B5563', marginBottom: 4 },
  modalInput: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 16,
    fontWeight: '700',
  },
  modalFooter: { flexDirection: 'row', gap: 10, marginTop: 14 },
  modalCancel: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    alignItems: 'center',
  },
  modalCancelText: { fontWeight: '600', color: '#374151' },
  modalConfirm: {
    flex: 1.5,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: '#0F766E',
    alignItems: 'center',
  },
  modalConfirmText: { fontWeight: '700', color: '#FFFFFF' },
});

export default Products;
