import React from 'react';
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

const ReceiptModal = ({ visible, transaction, currencySymbol = '₱', onClose }) => {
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
              <Ionicons name="checkmark-circle" size={28} color="#059669" />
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
                <Text style={[styles.summaryValue, { color: '#DC2626' }]}>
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
                  <Text style={[styles.summaryValue, { color: '#059669', fontWeight: '700' }]}>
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
              <Ionicons name="share-outline" size={18} color="#0F766E" />
              <Text style={styles.secondaryText}>
                {Platform.OS === 'web' ? 'Copy' : 'Share'}
              </Text>
            </TouchableOpacity>
            {Platform.OS === 'web' && (
              <TouchableOpacity style={styles.secondaryBtn} onPress={handlePrint}>
                <Ionicons name="print-outline" size={18} color="#0F766E" />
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

const styles = StyleSheet.create({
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
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 18,
  },
  badgeRow: { alignItems: 'center', marginBottom: 12 },
  successBadge: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#ECFDF5',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  heading: { fontSize: 18, fontWeight: '700', color: '#111827' },
  subHeading: { fontSize: 13, color: '#6B7280', fontWeight: '600', marginTop: 2 },
  receiptPaper: {
    backgroundColor: '#F9FAFB',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    padding: 14,
    marginBottom: 14,
  },
  storeTitle: {
    textAlign: 'center',
    fontWeight: '800',
    fontSize: 15,
    letterSpacing: 1,
    color: '#111827',
  },
  metaText: { textAlign: 'center', fontSize: 12, color: '#6B7280', marginTop: 2 },
  dashedDivider: {
    borderBottomWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#D1D5DB',
    marginVertical: 10,
  },
  lineRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  itemName: { fontSize: 14, fontWeight: '600', color: '#111827' },
  itemSub: { fontSize: 12, color: '#6B7280' },
  itemTotal: { fontSize: 14, fontWeight: '600', color: '#111827' },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  summaryLabel: { fontSize: 13, color: '#4B5563' },
  summaryValue: { fontSize: 13, color: '#111827' },
  grandRow: {
    marginTop: 6,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
  },
  grandLabel: { fontSize: 16, fontWeight: '800', color: '#111827' },
  grandValue: { fontSize: 16, fontWeight: '800', color: '#111827' },
  noteText: { marginTop: 8, fontSize: 12, color: '#6B7280', fontStyle: 'italic' },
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
    borderColor: '#0F766E',
  },
  secondaryText: { color: '#0F766E', fontWeight: '700' },
  primaryBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: '#0F766E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
});

export default ReceiptModal;
