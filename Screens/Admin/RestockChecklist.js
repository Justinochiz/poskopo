import React, { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { FadeInDown, useReducedMotion } from 'react-native-reanimated';
import Toast from 'react-native-toast-message';
import { useDispatch } from 'react-redux';

import GlassCard from '../../Shared/GlassCard';
import ProductImage from '../../Shared/ProductImage';
import TactilePressable from '../../Shared/TactilePressable';
import { MOTION_TOKENS } from '../../Shared/motionTokens';
import { submitBulkRestock } from '../../Redux/Actions/posActions';
import { formatCurrency, getStockStatus } from '../../utils/posCalculations';
import { buildRestockCsvTemplate, parseRestockCsv } from '../../utils/restockCsv';
import { exportCsvFile } from '../../utils/printHelper';

const CRITERIA = [
  { id: 'critical', label: 'Critical only' },
  { id: 'low_critical', label: 'Low + critical' },
  { id: 'all', label: 'All products' },
];

const TouchableOpacity = TactilePressable;

const getEligibleProducts = (products, criteria) =>
  products.filter((product) => {
    const status = getStockStatus(product);
    if (criteria === 'critical') return status.tone === 'out';
    if (criteria === 'low_critical') return status.tone === 'out' || status.tone === 'low';
    return true;
  });

const initialCost = (product) =>
  Number(product.costPrice ?? Number(product.price || 0) * 0.7).toFixed(2);

const getEnteringAnimation = (index, reducedMotion) => {
  if (reducedMotion || index >= 6) return undefined;
  const delay = Math.min(index * MOTION_TOKENS.staggerStep, MOTION_TOKENS.maxStaggerDelay);
  return FadeInDown.duration(MOTION_TOKENS.entranceDuration).delay(delay);
};

const RestockChecklist = ({
  products,
  movementProducts,
  categoryNameByProductId,
  currencySymbol,
  supplierId,
  autoOpenImport = false,
  onImportPromptOpened,
  onBack,
  onEditProduct,
}) => {
  const dispatch = useDispatch();
  const reducedMotion = useReducedMotion();
  const movementById = useMemo(
    () => new Map(movementProducts.map((product) => [product.id, product])),
    [movementProducts]
  );
  const [checklist, setChecklist] = useState([]);
  const [criteria, setCriteria] = useState('low_critical');
  const [importOpen, setImportOpen] = useState(autoOpenImport);
  const [candidateSearch, setCandidateSearch] = useState('');
  const [candidateIds, setCandidateIds] = useState(
    () =>
      new Set(
        autoOpenImport
          ? getEligibleProducts(movementProducts, 'low_critical').map((product) => product.id)
          : []
      )
  );
  const [pendingConfirmation, setPendingConfirmation] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!autoOpenImport || movementProducts.length === 0) return;
    setCandidateIds(
      new Set(getEligibleProducts(movementProducts, 'low_critical').map((product) => product.id))
    );
    onImportPromptOpened?.();
  }, [autoOpenImport, movementProducts, onImportPromptOpened]);

  const candidates = useMemo(() => {
    const query = candidateSearch.trim().toLowerCase();
    return getEligibleProducts(movementProducts, criteria).filter((product) => {
      if (!query) return true;
      return [product.name, product.barcode, product.sku].some((value) =>
        String(value || '').toLowerCase().includes(query)
      );
    });
  }, [candidateSearch, criteria, movementProducts]);

  const totalUnits = checklist.reduce((total, row) => {
    const addQty = Number(row.addQty);
    return total + (Number.isInteger(addQty) && addQty > 0 ? addQty : 0);
  }, 0);

  const openImport = (nextCriteria = 'low_critical') => {
    const eligible = getEligibleProducts(movementProducts, nextCriteria);
    setCriteria(nextCriteria);
    setCandidateSearch('');
    setCandidateIds(new Set(eligible.map((product) => product.id)));
    setImportOpen(true);
  };

  const changeCriteria = (nextCriteria) => {
    const eligible = getEligibleProducts(movementProducts, nextCriteria);
    setCriteria(nextCriteria);
    setCandidateIds(new Set(eligible.map((product) => product.id)));
  };

  const toggleCandidate = (productId) => {
    setCandidateIds((current) => {
      const next = new Set(current);
      if (next.has(productId)) next.delete(productId);
      else next.add(productId);
      return next;
    });
  };

  const toggleVisibleCandidates = () => {
    const visibleIds = candidates.map((product) => product.id);
    const allSelected = visibleIds.every((id) => candidateIds.has(id));
    setCandidateIds((current) => {
      const next = new Set(current);
      visibleIds.forEach((id) => {
        if (allSelected) next.delete(id);
        else next.add(id);
      });
      return next;
    });
  };

  const addSelectedCandidates = () => {
    const selected = movementProducts.filter((product) => candidateIds.has(product.id));
    if (selected.length === 0) {
      Toast.show({
        topOffset: 55,
        type: 'info',
        text1: 'Select at least one product',
      });
      return;
    }

    const existingIds = new Set(checklist.map((row) => row.productId));
    setChecklist((current) => {
      const rows = new Map(current.map((row) => [row.productId, row]));
      selected.forEach((product) => {
        if (!rows.has(product.id)) {
          rows.set(product.id, {
            productId: product.id,
            addQty: '',
            newCostPrice: initialCost(product),
          });
        }
      });
      return Array.from(rows.values());
    });
    const addedCount = selected.filter((product) => !existingIds.has(product.id)).length;
    setImportOpen(false);
    Toast.show({
      topOffset: 55,
      type: 'success',
      text1: `${addedCount} new product${addedCount === 1 ? '' : 's'} added to checklist`,
      text2: selected.length > addedCount ? 'Existing checklist values were kept.' : undefined,
    });
  };

  const updateChecklistRow = (productId, field, value) => {
    setChecklist((current) =>
      current.map((row) =>
        row.productId === productId ? { ...row, [field]: value } : row
      )
    );
  };

  const requestRemove = (product) => {
    setPendingConfirmation({ type: 'remove', product });
  };

  const requestStockUpdate = () => {
    const items = [];
    for (const row of checklist) {
      const addQtyText = String(row.addQty ?? '').trim();
      if (!addQtyText) continue;

      const addQty = Number(addQtyText);
      if (!Number.isInteger(addQty) || addQty < 0) {
        Toast.show({
          topOffset: 55,
          type: 'error',
          text1: 'Check the quantity to add',
          text2: 'Enter a whole number of zero or more.',
        });
        return;
      }
      if (addQty === 0) continue;

      const newCostText = String(row.newCostPrice ?? '').trim();
      const newCostPrice = Number(newCostText);
      if (!newCostText) {
        Toast.show({
          topOffset: 55,
          type: 'error',
          text1: 'Enter the new cost',
          text2: 'Use zero if the product is free.',
        });
        return;
      }
      if (!Number.isFinite(newCostPrice) || newCostPrice < 0) {
        Toast.show({
          topOffset: 55,
          type: 'error',
          text1: 'Check the new cost',
          text2: 'Enter a valid amount of zero or more.',
        });
        return;
      }
      items.push({ productId: row.productId, addQty, newCostPrice });
    }

    if (items.length === 0) {
      Toast.show({
        topOffset: 55,
        type: 'info',
        text1: 'Enter a quantity to add',
        text2: 'Only products with a quantity above zero will be updated.',
      });
      return;
    }

    const units = items.reduce((total, item) => total + item.addQty, 0);
    const cost = items.reduce(
      (total, item) => total + item.addQty * item.newCostPrice,
      0
    );
    setPendingConfirmation({ type: 'update', items, units, cost });
  };

  const confirmPendingAction = async () => {
    if (!pendingConfirmation) return;
    if (pendingConfirmation.type === 'remove') {
      setChecklist((current) =>
        current.filter((row) => row.productId !== pendingConfirmation.product.id)
      );
      setPendingConfirmation(null);
      return;
    }

    setSubmitting(true);
    try {
      const result = await dispatch(
        submitBulkRestock({
          supplierId,
          referenceNo: `PO-${Date.now().toString().slice(-6)}`,
          items: pendingConfirmation.items,
          actor: 'Admin',
        })
      );
      const updatedIds = new Set(pendingConfirmation.items.map((item) => item.productId));
      setChecklist((current) => current.filter((row) => !updatedIds.has(row.productId)));
      Toast.show({
        topOffset: 55,
        type: 'success',
        text1: `Updated ${pendingConfirmation.items.length} products`,
        text2: `Added ${result.totalUnitsAdded} units · ${formatCurrency(
          result.totalBatchCost,
          currencySymbol
        )}`,
      });
      setPendingConfirmation(null);
    } catch (error) {
      Toast.show({
        topOffset: 55,
        type: 'error',
        text1: 'Stock update failed',
        text2: error?.message || 'Please try again.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const downloadTemplate = async () => {
    await exportCsvFile({
      filename: 'restock-checklist-template.csv',
      csvContent: buildRestockCsvTemplate(
        movementProducts.map((product) => ({
          ...product,
          category: { name: categoryNameByProductId.get(product.id) || 'Uncategorized' },
        }))
      ),
    });
  };

  const importCsv = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: 'text/csv',
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (result.canceled) return;

      const asset = result.assets?.[0];
      if (!asset?.uri) throw new Error('The selected CSV file could not be opened.');
      const contents =
        Platform.OS === 'web' && typeof asset.file?.text === 'function'
          ? await asset.file.text()
          : await FileSystem.readAsStringAsync(asset.uri, {
              encoding: FileSystem.EncodingType.UTF8,
            });
      const importedItems = parseRestockCsv(contents, products);
      const productById = new Map(products.map((product) => [product.id, product]));

      setChecklist((current) => {
        const rows = new Map(current.map((row) => [row.productId, row]));
        importedItems.forEach((item) => {
          const product = productById.get(item.productId);
          const existing = rows.get(item.productId);
          rows.set(item.productId, {
            productId: item.productId,
            addQty: String(item.addQty),
            newCostPrice: String(
              item.newCostPrice ?? existing?.newCostPrice ?? initialCost(product)
            ),
          });
        });
        return Array.from(rows.values());
      });
      Toast.show({
        topOffset: 55,
        type: 'success',
        text1: `Imported ${importedItems.length} checked products`,
        text2: 'Review quantities and confirm the stock update in the app.',
      });
    } catch (error) {
      Toast.show({
        topOffset: 55,
        type: 'error',
        text1: 'CSV import failed',
        text2: error?.message || 'Check the template and try again.',
      });
    }
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.headerRow}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel="Back to restock products"
        >
          <Ionicons name="arrow-back" size={18} color="#0F172A" />
        </TouchableOpacity>
        <View style={styles.headerCopy}>
          <Text style={styles.title}>Restock Checklist</Text>
          <Text style={styles.subtitle}>Review quantities and costs before updating stock.</Text>
        </View>
      </View>

      <View style={styles.actions}>
        <TouchableOpacity style={styles.primaryButton} onPress={() => openImport()}>
          <Ionicons name="add-circle-outline" size={18} color="#FFFFFF" />
          <Text style={styles.primaryButtonText}>Import Products to Checklist</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.secondaryButton} onPress={downloadTemplate}>
          <Ionicons name="download-outline" size={18} color="#0F766E" />
          <Text style={styles.secondaryButtonText}>Download CSV Template</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.secondaryButton} onPress={importCsv}>
          <Ionicons name="document-attach-outline" size={18} color="#0F766E" />
          <Text style={styles.secondaryButtonText}>Import CSV</Text>
        </TouchableOpacity>
      </View>

      {importOpen && (
        <GlassCard style={styles.importPanel}>
          <View style={styles.panelHeader}>
            <View style={styles.headerCopy}>
              <Text style={styles.sectionTitle}>Choose products to import</Text>
              <Text style={styles.subtitle}>
                Only checked products will be added to this checklist.
              </Text>
            </View>
            <TouchableOpacity
              style={styles.closeButton}
              onPress={() => setImportOpen(false)}
              accessibilityLabel="Close product import"
            >
              <Ionicons name="close" size={20} color="#334155" />
            </TouchableOpacity>
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={styles.criteriaRow}>
              {CRITERIA.map((option) => (
                <TouchableOpacity
                  key={option.id}
                  style={[styles.chip, criteria === option.id && styles.chipActive]}
                  onPress={() => changeCriteria(option.id)}
                >
                  <Text style={[styles.chipText, criteria === option.id && styles.chipTextActive]}>
                    {option.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </ScrollView>

          <View style={styles.searchRow}>
            <Ionicons name="search-outline" size={18} color="#64748B" />
            <TextInput
              style={styles.searchInput}
              value={candidateSearch}
              onChangeText={setCandidateSearch}
              placeholder="Search name, barcode, or SKU"
              placeholderTextColor="#94A3B8"
            />
            <TouchableOpacity onPress={toggleVisibleCandidates} style={styles.selectAllButton}>
              <Text style={styles.selectAllText}>
                {candidates.length > 0 && candidates.every((product) => candidateIds.has(product.id))
                  ? 'Unselect visible'
                  : 'Select visible'}
              </Text>
            </TouchableOpacity>
          </View>

          {candidates.length === 0 ? (
            <View style={styles.emptyState}>
              <Ionicons name="cube-outline" size={28} color="#64748B" />
              <Text style={styles.emptyText}>No products match this selection.</Text>
            </View>
          ) : (
            <View style={styles.candidateList}>
              {candidates.map((product, index) => {
                const checked = candidateIds.has(product.id);
                const movement = movementById.get(product.id) || product;
                const status = getStockStatus(product);
                return (
                  <TactilePressable
                    key={product.id}
                    entering={getEnteringAnimation(index, reducedMotion)}
                    style={styles.candidateRow}
                    onPress={() => toggleCandidate(product.id)}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked }}
                    accessibilityLabel={`Import ${product.name}`}
                  >
                    <View style={[styles.checkbox, checked && styles.checkboxChecked]}>
                      {checked && <Ionicons name="checkmark" size={15} color="#FFFFFF" />}
                    </View>
                    <ProductImage uri={product.image} style={styles.candidateImage} />
                    <View style={styles.candidateCopy}>
                      <Text style={styles.productName} numberOfLines={1}>{product.name}</Text>
                      <Text style={styles.productMeta} numberOfLines={1}>
                        {movement.monthlySold} sold in 30 days · {product.countInStock} in stock
                      </Text>
                    </View>
                    <Text style={[styles.stockBadge, { color: status.color }]} numberOfLines={1}>
                      {status.label}
                    </Text>
                  </TactilePressable>
                );
              })}
            </View>
          )}

          <TouchableOpacity style={styles.addSelectedButton} onPress={addSelectedCandidates}>
            <Ionicons name="checkmark-circle-outline" size={18} color="#FFFFFF" />
            <Text style={styles.primaryButtonText}>
              Add {candidateIds.size} Checked Product{candidateIds.size === 1 ? '' : 's'}
            </Text>
          </TouchableOpacity>
        </GlassCard>
      )}

      {checklist.length === 0 ? (
        <GlassCard style={styles.emptyState}>
          <Ionicons name="clipboard-outline" size={34} color="#64748B" />
          <Text style={styles.emptyTitle}>Your checklist is empty</Text>
          <Text style={styles.emptyText}>
            Import products or a CSV template to prepare a restock.
          </Text>
        </GlassCard>
      ) : (
        <>
          <View style={styles.checklistSummary}>
            <Text style={styles.summaryTitle}>{checklist.length} products</Text>
            <Text style={styles.summaryMeta}>{totalUnits} units to add</Text>
          </View>

          {checklist.map((row, index) => {
            const product = products.find((item) => item.id === row.productId);
            if (!product) return null;
            const movement = movementById.get(product.id) || product;
            const currentStock = Number(product.countInStock) || 0;
            const addQty = Number(row.addQty) || 0;
            const afterStockStatus = getStockStatus({
              ...product,
              countInStock: currentStock + addQty,
            });
            return (
              <GlassCard
                key={row.productId}
                style={styles.itemCard}
              >
                <View style={styles.itemTop}>
                  <ProductImage uri={product.image} style={styles.itemImage} />
                  <View style={styles.itemCopy}>
                    <Text style={styles.productName}>{product.name}</Text>
                    <Text style={styles.productMeta} numberOfLines={1}>
                      {product.barcode || product.sku || 'No barcode or SKU'}
                    </Text>
                    <Text style={styles.productMeta}>
                      {movement.monthlySold} sold in 30 days · {currentStock} current stock
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={styles.deleteButton}
                    onPress={() => requestRemove(product)}
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${product.name} from checklist`}
                  >
                    <Ionicons name="trash-outline" size={18} color="#B91C1C" />
                  </TouchableOpacity>
                </View>

                <View style={styles.costRow}>
                  <View style={styles.costInfo}>
                    <Text style={styles.fieldLabel}>Previous cost</Text>
                    <Text style={styles.previousCost}>
                      {product.costPrice == null
                        ? 'Not set'
                        : formatCurrency(product.costPrice, currencySymbol)}
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={styles.editProductButton}
                    onPress={() => onEditProduct(product)}
                    accessibilityRole="button"
                    accessibilityLabel={`Edit ${product.name} details`}
                  >
                    <Ionicons name="create-outline" size={16} color="#0F766E" />
                    <Text style={styles.editProductText}>Edit details</Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.inputRow}>
                  <View style={styles.inputColumn}>
                    <Text style={styles.fieldLabel}>New cost</Text>
                    <TextInput
                      style={styles.input}
                      value={row.newCostPrice}
                      onChangeText={(value) =>
                        updateChecklistRow(product.id, 'newCostPrice', value)
                      }
                      keyboardType="decimal-pad"
                      selectTextOnFocus
                      accessibilityLabel={`New cost for ${product.name}`}
                    />
                  </View>
                  <View style={styles.inputColumn}>
                    <Text style={styles.fieldLabel}>Qty to add</Text>
                    <TextInput
                      style={styles.input}
                      value={row.addQty}
                      onChangeText={(value) => updateChecklistRow(product.id, 'addQty', value)}
                      keyboardType="number-pad"
                      selectTextOnFocus
                      placeholder="0"
                      accessibilityLabel={`Quantity to add for ${product.name}`}
                    />
                  </View>
                  <View style={styles.inputColumn}>
                    <Text style={styles.fieldLabel}>After restock</Text>
                    <Text style={styles.afterStock}>{currentStock + addQty}</Text>
                    <Text style={[styles.stockCaption, { color: afterStockStatus.color }]}>
                      {afterStockStatus.label}
                    </Text>
                  </View>
                </View>
              </GlassCard>
            );
          })}

          <TouchableOpacity
            style={[styles.updateButton, (totalUnits <= 0 || submitting) && styles.disabledButton]}
            onPress={requestStockUpdate}
            disabled={totalUnits <= 0 || submitting}
          >
            <Ionicons name="checkmark-done-outline" size={19} color="#FFFFFF" />
            <Text style={styles.updateButtonText}>
              {submitting ? 'Updating stock...' : 'Review and Update Stock'}
            </Text>
          </TouchableOpacity>
        </>
      )}

      <Modal
        visible={Boolean(pendingConfirmation)}
        transparent
        animationType="fade"
        onRequestClose={() => !submitting && setPendingConfirmation(null)}
      >
        <View style={styles.confirmBackdrop}>
          <View style={styles.confirmCard}>
            <Text style={styles.confirmTitle}>
              {pendingConfirmation?.type === 'remove' ? 'Remove from checklist?' : 'Update stock?'}
            </Text>
            {pendingConfirmation?.type === 'remove' ? (
              <Text style={styles.confirmText}>
                {pendingConfirmation.product.name} will be removed from this checklist. Inventory
                will not be deleted.
              </Text>
            ) : (
              <Text style={styles.confirmText}>
                Add {pendingConfirmation?.units || 0} units to{' '}
                {pendingConfirmation?.items.length || 0} products. Estimated cost:{' '}
                {formatCurrency(pendingConfirmation?.cost || 0, currencySymbol)}.
              </Text>
            )}
            <View style={styles.confirmActions}>
              <TouchableOpacity
                style={styles.cancelButton}
                disabled={submitting}
                onPress={() => setPendingConfirmation(null)}
              >
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.confirmButton,
                  pendingConfirmation?.type === 'remove' && styles.deleteConfirmButton,
                  submitting && styles.disabledButton,
                ]}
                disabled={submitting}
                onPress={confirmPendingAction}
              >
                <Text style={styles.confirmButtonText}>
                  {pendingConfirmation?.type === 'remove' ? 'Remove' : 'Confirm update'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 14, gap: 12, paddingBottom: 32 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  backButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  headerCopy: { flex: 1, minWidth: 0 },
  title: { color: '#0F172A', fontSize: 20, fontWeight: '800' },
  subtitle: { color: '#64748B', fontSize: 12, marginTop: 3 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  primaryButton: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 12,
    borderRadius: 11,
    backgroundColor: '#0F766E',
  },
  primaryButtonText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  secondaryButton: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 11,
    borderRadius: 11,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  secondaryButtonText: { color: '#0F766E', fontSize: 12, fontWeight: '700' },
  importPanel: { gap: 12 },
  panelHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  sectionTitle: { color: '#0F172A', fontSize: 15, fontWeight: '800' },
  closeButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  criteriaRow: { flexDirection: 'row', gap: 8, paddingVertical: 2 },
  chip: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
  },
  chipActive: { backgroundColor: '#0F766E', borderColor: '#0F766E' },
  chipText: { color: '#334155', fontSize: 12, fontWeight: '700' },
  chipTextActive: { color: '#FFFFFF' },
  searchRow: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 11,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
  },
  searchInput: { flex: 1, minWidth: 0, color: '#0F172A', fontSize: 13 },
  selectAllButton: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 4 },
  selectAllText: { color: '#0F766E', fontSize: 11, fontWeight: '800' },
  candidateList: { gap: 7 },
  candidateRow: {
    minHeight: 66,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    padding: 8,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  checkbox: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#94A3B8',
    borderRadius: 6,
  },
  checkboxChecked: { backgroundColor: '#0F766E', borderColor: '#0F766E' },
  candidateImage: { width: 48, height: 48, borderRadius: 8, backgroundColor: '#F1F5F9' },
  candidateCopy: { flex: 1, minWidth: 0, gap: 3 },
  productName: { color: '#0F172A', fontSize: 13, fontWeight: '800' },
  productMeta: { color: '#64748B', fontSize: 11 },
  stockBadge: { maxWidth: 90, fontSize: 10, fontWeight: '800', textAlign: 'right' },
  addSelectedButton: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    marginTop: 4,
    paddingHorizontal: 12,
    borderRadius: 11,
    backgroundColor: '#0F766E',
  },
  emptyState: { alignItems: 'center', gap: 7, paddingVertical: 24 },
  emptyTitle: { color: '#334155', fontSize: 15, fontWeight: '800' },
  emptyText: { color: '#64748B', fontSize: 12, textAlign: 'center' },
  checklistSummary: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  summaryTitle: { color: '#0F172A', fontSize: 15, fontWeight: '800' },
  summaryMeta: { color: '#475569', fontSize: 12, fontWeight: '700' },
  itemCard: { gap: 12 },
  itemTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  itemImage: { width: 68, height: 68, borderRadius: 10, backgroundColor: '#F1F5F9' },
  itemCopy: { flex: 1, minWidth: 0, gap: 4 },
  deleteButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: '#FEF2F2',
  },
  costRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  costInfo: { gap: 3 },
  fieldLabel: { color: '#64748B', fontSize: 10, fontWeight: '800' },
  previousCost: { color: '#334155', fontSize: 13, fontWeight: '700' },
  editProductButton: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    borderRadius: 9,
    backgroundColor: '#CCFBF1',
  },
  editProductText: { color: '#0F766E', fontSize: 11, fontWeight: '800' },
  inputRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  inputColumn: { flex: 1, minWidth: 90, gap: 5 },
  input: {
    minHeight: 44,
    paddingHorizontal: 10,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    color: '#0F172A',
    fontSize: 14,
    fontVariant: ['tabular-nums'],
  },
  afterStock: { color: '#0F172A', fontSize: 15, fontWeight: '800', paddingVertical: 7 },
  stockCaption: { fontSize: 10, fontWeight: '700' },
  updateButton: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: '#059669',
  },
  updateButtonText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  disabledButton: { opacity: 0.5 },
  confirmBackdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
  },
  confirmCard: {
    width: '100%',
    maxWidth: 400,
    padding: 18,
    gap: 12,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
  },
  confirmTitle: { color: '#0F172A', fontSize: 17, fontWeight: '800' },
  confirmText: { color: '#475569', fontSize: 13, lineHeight: 19 },
  confirmActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 4 },
  cancelButton: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
  },
  cancelButtonText: { color: '#334155', fontSize: 13, fontWeight: '700' },
  confirmButton: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: '#059669',
  },
  deleteConfirmButton: { backgroundColor: '#B91C1C' },
  confirmButtonText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
});

export default RestockChecklist;
