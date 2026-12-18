import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  TextInput,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useDispatch, useSelector } from 'react-redux';
import Toast from 'react-native-toast-message';
import {
  clearCart,
  decrementCartItem,
  incrementCartItem,
  removeFromCart,
  setCartDiscount,
  setCartItemOptions,
  setCartTax,
} from '../Redux/Actions/cartActions';
import { parkCurrentCart } from '../Redux/Actions/posActions';
import { computeCartTotals, formatCurrency } from '../utils/posCalculations';
import ProductImage from './ProductImage';

const CartPanel = ({ onCheckoutPress, compact = false }) => {
  const dispatch = useDispatch();
  const cartState = useSelector((state) => state.cartItems);
  const currencySymbol = useSelector((state) => state.pos.settings?.currencySymbol || '₱');
  const [showAdjustments, setShowAdjustments] = useState(false);

  const totals = computeCartTotals(cartState.items, {
    discountType: cartState.discountType,
    discountValue: cartState.discountValue,
    taxRate: cartState.taxRate,
    taxInclusive: cartState.taxInclusive,
  });

  const handleParkCart = async () => {
    try {
      await dispatch(parkCurrentCart(''));
      Toast.show({
        topOffset: 55,
        type: 'info',
        text1: 'Cart Parked (Hold)',
        text2: 'Tap Hold to resume this cart.',
      });
    } catch (err) {
      Toast.show({
        topOffset: 55,
        type: 'error',
        text1: err?.message || 'Unable to hold cart',
      });
    }
  };

  const renderLineItem = ({ item }) => {
    const unitsPerSale = item.sellMode === 'bulk' ? Math.max(1, item.unitsPerBulk || 1) : 1;
    const maxModeQty = Math.floor((Number(item.maxStock) || 0) / unitsPerSale);
    const atStockCap = item.quantity >= maxModeQty;
    const hasBulk = (Number(item.unitsPerBulk) || 1) > 1;

    return (
      <View style={styles.lineCard}>
        <View style={styles.lineMainRow}>
          {!compact && (
            <ProductImage uri={item.image} style={styles.thumb} resizeMode="contain" />
          )}
          <View style={{ flex: 1 }}>
            <Text style={styles.itemName} numberOfLines={1}>
              {item.name}
            </Text>
            <Text style={styles.itemMeta}>
              {formatCurrency(item.unitPrice, currencySymbol)} /{' '}
              {item.sellMode === 'bulk'
                ? item.bulkUnitLabel || `pack (${unitsPerSale})`
                : item.unitLabel || 'pc'}{' '}
              • Stock: {item.maxStock}
            </Text>
          </View>

          <View style={styles.qtyWrap}>
            <TouchableOpacity
              style={styles.qtyBtn}
              onPress={() => dispatch(decrementCartItem(item.productId))}
            >
              <Ionicons name="remove" size={18} color="#111827" />
            </TouchableOpacity>
            <Text style={styles.qtyText}>{item.quantity}</Text>
            <TouchableOpacity
              style={[styles.qtyBtn, atStockCap && styles.qtyBtnDisabled]}
              disabled={atStockCap}
              onPress={() => dispatch(incrementCartItem(item.productId))}
            >
              <Ionicons name="add" size={18} color={atStockCap ? '#9CA3AF' : '#111827'} />
            </TouchableOpacity>
          </View>

          <View style={styles.lineRight}>
            <Text style={styles.lineTotal}>
              {formatCurrency(item.lineTotal, currencySymbol)}
            </Text>
            <TouchableOpacity
              onPress={() => dispatch(removeFromCart(item.productId))}
              style={styles.removeBtn}
            >
              <Ionicons name="trash-outline" size={16} color="#DC2626" />
            </TouchableOpacity>
          </View>
        </View>

        {(hasBulk || item.tierSavings > 0) && (
          <View style={styles.lineExtrasRow}>
            {item.tierSavings > 0 && (
              <View style={styles.tierBadge}>
                <Text style={styles.tierBadgeText}>
                  Bundle -{formatCurrency(item.tierSavings, currencySymbol)}
                </Text>
              </View>
            )}

            {hasBulk && (
              <TouchableOpacity
                style={[
                  styles.optionPill,
                  item.sellMode === 'bulk' && styles.optionPillActive,
                ]}
                onPress={() =>
                  dispatch(
                    setCartItemOptions(item.productId, {
                      sellMode: item.sellMode === 'bulk' ? 'piece' : 'bulk',
                    })
                  )
                }
              >
                <Text
                  style={[
                    styles.optionPillText,
                    item.sellMode === 'bulk' && styles.optionPillTextActive,
                  ]}
                >
                  {item.sellMode === 'bulk'
                    ? `${item.bulkUnitLabel || 'Pack'} (${unitsPerSale})`
                    : `Switch to ${item.bulkUnitLabel || 'Pack'}`}
                </Text>
              </TouchableOpacity>
            )}

          </View>
        )}
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.topHeader}>
        <View>
          <Text style={styles.headerTitle}>Current Cart</Text>
          <Text style={styles.headerSub}>
            {totals.itemCount} {totals.itemCount === 1 ? 'unit' : 'units'} •{' '}
            {totals.items.length} {totals.items.length === 1 ? 'item' : 'items'}
          </Text>
        </View>
        {totals.items.length > 0 && (
          <View style={styles.headerActions}>
            <TouchableOpacity style={styles.holdBtn} onPress={handleParkCart}>
              <Ionicons name="pause-circle-outline" size={16} color="#B45309" />
              <Text style={styles.holdText}>Hold</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.adjustToggle}
              onPress={() => setShowAdjustments((prev) => !prev)}
            >
              <Ionicons name="options-outline" size={16} color="#0F766E" />
              <Text style={styles.adjustText}>Disc/Tax</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.clearBtn} onPress={() => dispatch(clearCart())}>
              <Text style={styles.clearText}>Clear</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {showAdjustments && totals.items.length > 0 && (
        <View style={styles.adjustBox}>
          <View style={styles.adjustRow}>
            <Text style={styles.adjustLabel}>Discount:</Text>
            <TouchableOpacity
              style={[
                styles.modeChip,
                cartState.discountType === 'fixed' && styles.modeChipActive,
              ]}
              onPress={() => dispatch(setCartDiscount('fixed', cartState.discountValue))}
            >
              <Text
                style={[
                  styles.modeChipText,
                  cartState.discountType === 'fixed' && styles.modeChipTextActive,
                ]}
              >
                {currencySymbol}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.modeChip,
                cartState.discountType === 'percent' && styles.modeChipActive,
              ]}
              onPress={() => dispatch(setCartDiscount('percent', cartState.discountValue))}
            >
              <Text
                style={[
                  styles.modeChipText,
                  cartState.discountType === 'percent' && styles.modeChipTextActive,
                ]}
              >
                %
              </Text>
            </TouchableOpacity>
            <TextInput
              style={styles.smallInput}
              value={cartState.discountValue ? String(cartState.discountValue) : ''}
              onChangeText={(txt) =>
                dispatch(setCartDiscount(cartState.discountType, Number(txt) || 0))
              }
              keyboardType="decimal-pad"
              placeholder="0"
            />
          </View>

          <View style={styles.adjustRow}>
            <Text style={styles.adjustLabel}>Tax %:</Text>
            {[0, 5, 12].map((rate) => (
              <TouchableOpacity
                key={rate}
                style={[
                  styles.modeChip,
                  cartState.taxRate === rate && styles.modeChipActive,
                ]}
                onPress={() => dispatch(setCartTax(rate, cartState.taxInclusive))}
              >
                <Text
                  style={[
                    styles.modeChipText,
                    cartState.taxRate === rate && styles.modeChipTextActive,
                  ]}
                >
                  {rate}%
                </Text>
              </TouchableOpacity>
            ))}
            <TextInput
              style={styles.smallInput}
              value={cartState.taxRate ? String(cartState.taxRate) : ''}
              onChangeText={(txt) =>
                dispatch(setCartTax(Number(txt) || 0, cartState.taxInclusive))
              }
              keyboardType="decimal-pad"
              placeholder="0"
            />
          </View>
        </View>
      )}

      {totals.items.length === 0 ? (
        <View style={styles.emptyBox}>
          <Ionicons name="barcode-outline" size={46} color="#9CA3AF" />
          <Text style={styles.emptyTitle}>Your cart is empty</Text>
          <Text style={styles.emptySub}>
            Scan a barcode or select a product.
          </Text>
        </View>
      ) : (
        <FlatList
          data={totals.items}
          keyExtractor={(item) => item.productId}
          renderItem={renderLineItem}
          contentContainerStyle={{ paddingVertical: 6 }}
          showsVerticalScrollIndicator={false}
        />
      )}

      <View style={styles.summaryBox}>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Subtotal</Text>
          <Text style={styles.summaryValue}>
            {formatCurrency(totals.subtotal, currencySymbol)}
          </Text>
        </View>
        {totals.tierSavingsTotal > 0 && (
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Bundle Savings</Text>
            <Text style={[styles.summaryValue, { color: '#059669' }]}>
              -{formatCurrency(totals.tierSavingsTotal, currencySymbol)}
            </Text>
          </View>
        )}
        {totals.discountAmount > 0 && (
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>
              Discount{' '}
              {cartState.discountType === 'percent' ? `(${cartState.discountValue}%)` : ''}
            </Text>
            <Text style={[styles.summaryValue, { color: '#DC2626' }]}>
              -{formatCurrency(totals.discountAmount, currencySymbol)}
            </Text>
          </View>
        )}
        {totals.taxAmount > 0 && (
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Tax ({cartState.taxRate}%)</Text>
            <Text style={styles.summaryValue}>
              {formatCurrency(totals.taxAmount, currencySymbol)}
            </Text>
          </View>
        )}
        <View style={styles.totalRow}>
          <Text style={styles.totalLabel}>TOTAL</Text>
          <Text style={styles.totalValue}>{formatCurrency(totals.total, currencySymbol)}</Text>
        </View>

        <TouchableOpacity
          style={[
            styles.payBtn,
            totals.items.length === 0 && styles.payBtnDisabled,
          ]}
          disabled={totals.items.length === 0}
          onPress={() => onCheckoutPress(totals)}
        >
          <Ionicons name="wallet-outline" size={22} color="#FFFFFF" />
          <Text style={styles.payText}>
            Checkout • {formatCurrency(totals.total, currencySymbol)}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    overflow: 'hidden',
  },
  topHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
  },
  headerTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
  headerSub: { fontSize: 12, color: '#64748B', marginTop: 1, fontWeight: '600' },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  holdBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#FEF3C7',
  },
  holdText: { fontSize: 12, fontWeight: '800', color: '#B45309' },
  adjustToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#CCFBF1',
  },
  adjustText: { fontSize: 12, fontWeight: '700', color: '#0F766E' },
  clearBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#FEE2E2',
  },
  clearText: { fontSize: 12, fontWeight: '700', color: '#DC2626' },
  adjustBox: {
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    gap: 8,
  },
  adjustRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  adjustLabel: { fontSize: 12, fontWeight: '600', color: '#374151', width: 64 },
  modeChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    backgroundColor: '#FFFFFF',
  },
  modeChipActive: { backgroundColor: '#0F766E', borderColor: '#0F766E' },
  modeChipText: { fontSize: 12, fontWeight: '700', color: '#374151' },
  modeChipTextActive: { color: '#FFFFFF' },
  smallInput: {
    flex: 1,
    minWidth: 54,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    backgroundColor: '#FFFFFF',
    fontSize: 13,
    textAlign: 'right',
  },
  lineCard: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    gap: 6,
  },
  lineMainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  lineExtrasRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    paddingLeft: 4,
  },
  tierBadge: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  tierBadgeText: { fontSize: 11, fontWeight: '700', color: '#15803D' },
  optionPill: {
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  optionPillActive: { backgroundColor: '#0F766E', borderColor: '#0F766E' },
  optionPillWarn: { backgroundColor: '#FEF3C7', borderColor: '#F59E0B' },
  optionPillText: { fontSize: 11, fontWeight: '700', color: '#334155' },
  optionPillTextActive: { color: '#FFFFFF' },
  optionPillWarnText: { color: '#B45309' },
  thumb: { width: 40, height: 40, borderRadius: 8, backgroundColor: '#F8FAFC' },
  itemName: { fontSize: 15, fontWeight: '700', color: '#0F172A' },
  itemMeta: { fontSize: 11, color: '#64748B', marginTop: 2 },
  qtyWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    borderRadius: 10,
    padding: 3,
  },
  qtyBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyBtnDisabled: { opacity: 0.45 },
  qtyText: {
    minWidth: 28,
    textAlign: 'center',
    fontWeight: '800',
    fontSize: 14,
    color: '#0F172A',
  },
  lineRight: { alignItems: 'flex-end', minWidth: 74 },
  lineTotal: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
  removeBtn: { paddingTop: 4 },
  emptyBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    minHeight: 180,
  },
  emptyTitle: { fontSize: 16, fontWeight: '700', color: '#334155', marginTop: 10 },
  emptySub: { fontSize: 12, color: '#64748B', textAlign: 'center', marginTop: 4 },
  summaryBox: {
    padding: 14,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  summaryLabel: { fontSize: 13, color: '#475569' },
  summaryValue: { fontSize: 13, fontWeight: '700', color: '#0F172A' },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 6,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#CBD5E1',
    marginBottom: 12,
  },
  totalLabel: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  totalValue: { fontSize: 24, fontWeight: '900', color: '#0F766E' },
  payBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#0F766E',
    paddingVertical: 15,
    borderRadius: 14,
  },
  payBtnDisabled: { backgroundColor: '#94A3B8' },
  payText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
});

export default CartPanel;
