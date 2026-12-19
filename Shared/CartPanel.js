import React, { useState, useMemo } from 'react';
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
import { useAppTheme } from '../Context/Store/AppTheme';

const CartPanel = ({ onCheckoutPress, compact = false }) => {
  const dispatch = useDispatch();
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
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
              <Ionicons name="remove" size={18} color={colors.text} />
            </TouchableOpacity>
            <Text style={styles.qtyText}>{item.quantity}</Text>
            <TouchableOpacity
              style={[styles.qtyBtn, atStockCap && styles.qtyBtnDisabled]}
              disabled={atStockCap}
              onPress={() => dispatch(incrementCartItem(item.productId))}
            >
              <Ionicons
                name="add"
                size={18}
                color={atStockCap ? colors.secondaryText : colors.text}
              />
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
              <Ionicons name="trash-outline" size={16} color={colors.danger} />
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
              <Ionicons name="pause-circle-outline" size={16} color={colors.warning} />
              <Text style={styles.holdText}>Hold</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.adjustToggle}
              onPress={() => setShowAdjustments((prev) => !prev)}
            >
              <Ionicons name="options-outline" size={16} color={colors.primary} />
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
              placeholderTextColor={colors.secondaryText}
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
              placeholderTextColor={colors.secondaryText}
            />
          </View>
        </View>
      )}

      {totals.items.length === 0 ? (
        <View style={styles.emptyBox}>
          <Ionicons name="barcode-outline" size={46} color={colors.secondaryText} />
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
            <Text style={[styles.summaryValue, { color: colors.success }]}>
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
            <Text style={[styles.summaryValue, { color: colors.danger }]}>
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
          <Ionicons
            name="wallet-outline"
            size={22}
            color={totals.items.length === 0 ? colors.secondaryText : colors.primaryText}
          />
          <Text style={[styles.payText, totals.items.length === 0 && { color: colors.secondaryText }]}>
            Checkout • {formatCurrency(totals.total, currencySymbol)}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const createStyles = (colors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  topHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.mutedSurface,
  },
  headerTitle: { fontSize: 17, fontWeight: '800', color: colors.text },
  headerSub: { fontSize: 12, color: colors.secondaryText, marginTop: 1, fontWeight: '600' },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  holdBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: colors.warningSurface,
  },
  holdText: { fontSize: 12, fontWeight: '800', color: colors.warning },
  adjustToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: colors.primarySurface,
  },
  adjustText: { fontSize: 12, fontWeight: '700', color: colors.primary },
  clearBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: colors.dangerSurface,
  },
  clearText: { fontSize: 12, fontWeight: '700', color: colors.danger },
  adjustBox: {
    backgroundColor: colors.mutedSurface,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: 8,
  },
  adjustRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  adjustLabel: { fontSize: 12, fontWeight: '600', color: colors.text, width: 64 },
  modeChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  modeChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  modeChipText: { fontSize: 12, fontWeight: '700', color: colors.text },
  modeChipTextActive: { color: colors.primaryText },
  smallInput: {
    flex: 1,
    minWidth: 54,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    backgroundColor: colors.surface,
    fontSize: 13,
    textAlign: 'right',
  },
  lineCard: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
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
    backgroundColor: colors.successSurface,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  tierBadgeText: { fontSize: 11, fontWeight: '700', color: colors.success },
  optionPill: {
    backgroundColor: colors.mutedSurface,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  optionPillActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  optionPillWarn: { backgroundColor: colors.warningSurface, borderColor: colors.warning },
  optionPillText: { fontSize: 11, fontWeight: '700', color: colors.text },
  optionPillTextActive: { color: colors.primaryText },
  optionPillWarnText: { color: colors.warning },
  thumb: { width: 40, height: 40, borderRadius: 8, backgroundColor: colors.mutedSurface },
  itemName: { fontSize: 15, fontWeight: '700', color: colors.text },
  itemMeta: { fontSize: 11, color: colors.secondaryText, marginTop: 2 },
  qtyWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.mutedSurface,
    borderRadius: 10,
    padding: 3,
  },
  qtyBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyBtnDisabled: { opacity: 0.45 },
  qtyText: {
    minWidth: 28,
    textAlign: 'center',
    fontWeight: '800',
    fontSize: 14,
    color: colors.text,
  },
  lineRight: { alignItems: 'flex-end', minWidth: 74 },
  lineTotal: { fontSize: 15, fontWeight: '800', color: colors.text },
  removeBtn: { paddingTop: 4 },
  emptyBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    minHeight: 180,
  },
  emptyTitle: { fontSize: 16, fontWeight: '700', color: colors.text, marginTop: 10 },
  emptySub: { fontSize: 12, color: colors.secondaryText, textAlign: 'center', marginTop: 4 },
  summaryBox: {
    padding: 14,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.mutedSurface,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  summaryLabel: { fontSize: 13, color: colors.secondaryText },
  summaryValue: { fontSize: 13, fontWeight: '700', color: colors.text },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 6,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    marginBottom: 12,
  },
  totalLabel: { fontSize: 16, fontWeight: '800', color: colors.text },
  totalValue: { fontSize: 24, fontWeight: '900', color: colors.primary },
  payBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.primary,
    paddingVertical: 15,
    borderRadius: 14,
  },
  payBtnDisabled: { backgroundColor: colors.mutedSurface },
  payText: { color: colors.primaryText, fontSize: 16, fontWeight: '800' },
});

export default CartPanel;
