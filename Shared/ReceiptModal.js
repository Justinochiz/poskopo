import React, { useMemo } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Share,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Toast from 'react-native-toast-message';
import {
  formatCurrency,
  formatReceiptText,
  getPaymentMethodLabel,
} from '../utils/posCalculations';
import { useAppTheme } from '../Context/Store/AppTheme';

const ReceiptModal = ({ visible, transaction, currencySymbol = '₱', onClose }) => {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  if (!transaction) return null;

  const handleShareReceipt = async () => {
    const text = formatReceiptText(transaction, currencySymbol);
    try {
      if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(text);
        Toast.show({
          topOffset: 60,
          type: 'success',
          text1: 'Receipt copied to clipboard',
        });
      } else {
        await Share.share({ message: text, title: `Receipt ${transaction.receiptNumber}` });
      }
    } catch {
      Toast.show({
        topOffset: 60,
        type: 'info',
        text1: 'Unable to share receipt',
      });
    }
  };

  const handlePrint = () => {
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.print) {
      window.print();
    } else {
      handleShareReceipt();
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.badgeRow}>
            <View style={styles.successBadge}>
              <Ionicons name="checkmark-circle" size={28} color={colors.success} />
            </View>
            <Text style={styles.heading}>Sale Completed</Text>
            <Text style={styles.subHeading}>{transaction.receiptNumber}</Text>
          </View>

          <ScrollView style={styles.receiptPaper} showsVerticalScrollIndicator={false}>
            <Text style={styles.storeTitle}>JAYs POS</Text>
            <Text style={styles.metaText}>
              {new Date(transaction.createdAt).toLocaleString()}
            </Text>
            <Text style={styles.metaText}>
              Cashier: {transaction.cashier || 'Cashier 1'} •{' '}
              {getPaymentMethodLabel(transaction.paymentMethod)}
            </Text>

            <View style={styles.dashedDivider} />

            {transaction.items.map((item, idx) => (
              <View key={`${item.productId}-${idx}`} style={styles.lineRow}>
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <Text style={styles.itemName}>{item.name}</Text>
                  <Text style={styles.itemSub}>
                    {item.quantity} x {formatCurrency(item.unitPrice, currencySymbol)}
                  </Text>
                </View>
                <Text style={styles.itemTotal}>
                  {formatCurrency(item.lineTotal, currencySymbol)}
                </Text>
              </View>
            ))}

            <View style={styles.dashedDivider} />

            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Subtotal</Text>
              <Text style={styles.summaryValue}>
                {formatCurrency(transaction.subtotal, currencySymbol)}
              </Text>
            </View>
            {transaction.discountAmount > 0 && (
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Discount</Text>
                <Text style={[styles.summaryValue, { color: colors.danger }]}>
                  -{formatCurrency(transaction.discountAmount, currencySymbol)}
                </Text>
              </View>
            )}
            {transaction.taxAmount > 0 && (
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Tax ({transaction.taxRate}%)</Text>
                <Text style={styles.summaryValue}>
                  {formatCurrency(transaction.taxAmount, currencySymbol)}
                </Text>
              </View>
            )}

            <View style={[styles.summaryRow, styles.grandRow]}>
              <Text style={styles.grandLabel}>TOTAL</Text>
              <Text style={styles.grandValue}>
                {formatCurrency(transaction.total, currencySymbol)}
              </Text>
            </View>

            {transaction.paymentMethod === 'Cash' && (
              <>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>Cash Tendered</Text>
                  <Text style={styles.summaryValue}>
                    {formatCurrency(transaction.amountTendered, currencySymbol)}
                  </Text>
                </View>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>Change</Text>
                  <Text style={[styles.summaryValue, { color: colors.success, fontWeight: '700' }]}>
                    {formatCurrency(transaction.changeDue, currencySymbol)}
                  </Text>
                </View>
              </>
            )}

            {!!transaction.note && (
              <Text style={styles.noteText}>Note: {transaction.note}</Text>
            )}
          </ScrollView>

          <View style={styles.actions}>
            <TouchableOpacity style={styles.secondaryBtn} onPress={handleShareReceipt}>
              <Ionicons name="share-outline" size={18} color={colors.primary} />
              <Text style={styles.secondaryText}>
                {Platform.OS === 'web' ? 'Copy' : 'Share'}
              </Text>
            </TouchableOpacity>
            {Platform.OS === 'web' && (
              <TouchableOpacity style={styles.secondaryBtn} onPress={handlePrint}>
                <Ionicons name="print-outline" size={18} color={colors.primary} />
                <Text style={styles.secondaryText}>Print</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity style={styles.primaryBtn} onPress={onClose}>
              <Text style={styles.primaryText}>Done</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const createStyles = (colors) => StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '90%',
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 18,
  },
  badgeRow: { alignItems: 'center', marginBottom: 12 },
  successBadge: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.successSurface,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  heading: { fontSize: 18, fontWeight: '700', color: colors.text },
  subHeading: { fontSize: 13, color: colors.secondaryText, fontWeight: '600', marginTop: 2 },
  receiptPaper: {
    backgroundColor: colors.mutedSurface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    marginBottom: 14,
  },
  storeTitle: {
    textAlign: 'center',
    fontWeight: '800',
    fontSize: 15,
    letterSpacing: 1,
    color: colors.text,
  },
  metaText: { textAlign: 'center', fontSize: 12, color: colors.secondaryText, marginTop: 2 },
  dashedDivider: {
    borderBottomWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.border,
    marginVertical: 10,
  },
  lineRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  itemName: { fontSize: 14, fontWeight: '600', color: colors.text },
  itemSub: { fontSize: 12, color: colors.secondaryText },
  itemTotal: { fontSize: 14, fontWeight: '600', color: colors.text },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  summaryLabel: { fontSize: 13, color: colors.secondaryText },
  summaryValue: { fontSize: 13, color: colors.text },
  grandRow: {
    marginTop: 6,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  grandLabel: { fontSize: 16, fontWeight: '800', color: colors.text },
  grandValue: { fontSize: 16, fontWeight: '800', color: colors.text },
  noteText: { marginTop: 8, fontSize: 12, color: colors.secondaryText, fontStyle: 'italic' },
  actions: { flexDirection: 'row', gap: 8 },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.primary,
  },
  secondaryText: { color: colors.primary, fontWeight: '700' },
  primaryBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryText: { color: colors.primaryText, fontWeight: '700', fontSize: 15 },
});

export default ReceiptModal;
