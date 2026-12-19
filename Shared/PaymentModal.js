import React, { useState, useEffect, useMemo } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useDispatch, useSelector } from 'react-redux';
import Toast from 'react-native-toast-message';
import { saveUtangCustomer } from '../Redux/Actions/posActions';
import { formatCurrency, roundMoney } from '../utils/posCalculations';
import { useAppTheme } from '../Context/Store/AppTheme';

const PAYMENT_METHODS = [
  { id: 'Cash', label: 'Cash', icon: 'cash-outline' },
  { id: 'Utang', label: 'Credit', icon: 'book-outline' },
  { id: 'Card', label: 'Card', icon: 'card-outline' },
];

const PH_CASH_DENOMINATIONS = [20, 50, 100, 200, 500, 1000];

const PaymentModal = ({ visible, total, currencySymbol = '₱', onClose, onConfirm }) => {
  const dispatch = useDispatch();
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const utangCustomers = useSelector((state) => state.pos.utangCustomers || []);

  const [method, setMethod] = useState('Cash');
  const [tenderedText, setTenderedText] = useState('');
  const [selectedSukiId, setSelectedSukiId] = useState('');
  const [quickSukiOpen, setQuickSukiOpen] = useState(false);
  const [newSukiName, setNewSukiName] = useState('');
  const [newSukiLimit, setNewSukiLimit] = useState('1000');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (visible) {
      setMethod('Cash');
      setTenderedText(total > 0 ? String(roundMoney(total)) : '0');
      setSelectedSukiId(utangCustomers[0]?.id || '');
      setQuickSukiOpen(false);
      setNewSukiName('');
      setNewSukiLimit('1000');
      setNote('');
      setSubmitting(false);
    }
  }, [visible, total]);

  const numericTendered = Number(tenderedText) || 0;
  const changeDue = method === 'Cash' ? roundMoney(numericTendered - total) : 0;

  const selectedSuki = utangCustomers.find((c) => c.id === selectedSukiId);
  const projectedUtang = selectedSuki ? roundMoney(selectedSuki.balance + total) : total;
  const exceedsLimit = Boolean(
    method === 'Utang' && selectedSuki && projectedUtang > selectedSuki.creditLimit
  );

  const canSubmit =
    !submitting &&
    total >= 0 &&
    ((method === 'Cash' && numericTendered >= total) ||
    (method === 'Utang' && Boolean(selectedSukiId) && !exceedsLimit) ||
      method === 'Card');

  const handleQuickCreateSuki = async () => {
    if (!newSukiName.trim()) {
      Toast.show({ topOffset: 55, type: 'error', text1: 'Enter customer name.' });
      return;
    }
    const created = await dispatch(
      saveUtangCustomer({
        name: newSukiName.trim(),
        creditLimit: Number(newSukiLimit) || 1000,
      })
    );
    setSelectedSukiId(created.id);
    setQuickSukiOpen(false);
    setNewSukiName('');
    Toast.show({ topOffset: 55, type: 'success', text1: `Added customer: ${created.name}` });
  };

  const handleConfirm = async () => {
    if (!canSubmit) return;
    setSubmitting(true);
    try {
      await onConfirm({
        paymentMethod: method,
        utangCustomerId: method === 'Utang' ? selectedSukiId : '',
        amountTendered: method === 'Cash' ? numericTendered : method === 'Utang' ? 0 : total,
        note: note.trim(),
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.header}>
            <Text style={styles.title}>Complete Payment</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={22} color={colors.text} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false}>
            <View style={styles.totalBox}>
              <Text style={styles.totalLabel}>Total Due</Text>
              <Text style={styles.totalValue}>{formatCurrency(total, currencySymbol)}</Text>
            </View>

            <Text style={styles.sectionLabel}>Payment Method</Text>
            <View style={styles.methodRow}>
              {PAYMENT_METHODS.map((m) => {
                const active = method === m.id;
                return (
                  <TouchableOpacity
                    key={m.id}
                    style={[
                      styles.methodBtn,
                      active && (m.id === 'Utang' ? styles.methodBtnWarn : styles.methodBtnActive),
                    ]}
                    onPress={() => setMethod(m.id)}
                  >
                    <Ionicons
                      name={m.icon}
                      size={20}
                      color={
                        active
                          ? m.id === 'Utang' ? colors.warningActionText : colors.primaryText
                          : colors.text
                      }
                    />
                    <Text
                      style={[
                        styles.methodText,
                        active && styles.methodTextActive,
                        active && m.id === 'Utang' && { color: colors.warningActionText },
                      ]}
                    >
                      {m.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {method === 'Cash' && (
              <View style={styles.cashSection}>
                <Text style={styles.sectionLabel}>Cash Received</Text>
                <TextInput
                  style={styles.tenderInput}
                  value={tenderedText}
                  onChangeText={setTenderedText}
                  keyboardType="decimal-pad"
                  selectTextOnFocus
                  placeholder="0.00"
                  placeholderTextColor={colors.secondaryText}
                />

                <View style={styles.presetRow}>
                  <TouchableOpacity
                    style={[styles.presetChip, styles.exactChip]}
                    onPress={() => setTenderedText(String(roundMoney(total)))}
                  >
                    <Text style={styles.exactChipText}>Exact</Text>
                  </TouchableOpacity>
                  {PH_CASH_DENOMINATIONS.map((amt) => (
                    <TouchableOpacity
                      key={amt}
                      style={styles.presetChip}
                      onPress={() => setTenderedText(String(amt))}
                    >
                      <Text style={styles.presetText}>
                        {formatCurrency(amt, currencySymbol).replace('.00', '')}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <View
                  style={[
                    styles.changeBox,
                    changeDue < 0 ? styles.changeBoxWarn : styles.changeBoxOk,
                  ]}
                >
                  <Text style={styles.changeLabel}>
                    {changeDue < 0 ? 'Amount Due' : 'Change Due'}
                  </Text>
                  <Text
                    style={[
                      styles.changeValue,
                      changeDue < 0 ? styles.changeWarnText : styles.changeOkText,
                    ]}
                  >
                    {formatCurrency(Math.abs(changeDue), currencySymbol)}
                  </Text>
                </View>
              </View>
            )}

            {method === 'Utang' && (
              <View style={styles.utangSection}>
                <View style={styles.utangHeader}>
                  <Text style={styles.sectionLabel}>Select Customer *</Text>
                  <TouchableOpacity onPress={() => setQuickSukiOpen((p) => !p)}>
                    <Text style={styles.addSukiLink}>
                      {quickSukiOpen ? 'Close' : '+ New Customer'}
                    </Text>
                  </TouchableOpacity>
                </View>

                {quickSukiOpen && (
                  <View style={styles.quickSukiBox}>
                    <TextInput
                      style={styles.noteInput}
                      value={newSukiName}
                      onChangeText={setNewSukiName}
                      placeholder="Customer name"
                      placeholderTextColor={colors.secondaryText}
                    />
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <TextInput
                        style={[styles.noteInput, { flex: 1 }]}
                        value={newSukiLimit}
                        onChangeText={setNewSukiLimit}
                        keyboardType="numeric"
                        placeholder="Credit limit (1000)"
                        placeholderTextColor={colors.secondaryText}
                      />
                      <TouchableOpacity
                        style={styles.saveSukiBtn}
                        onPress={handleQuickCreateSuki}
                      >
                        <Text style={styles.saveSukiText}>Save Customer</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                )}

                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  <View style={{ flexDirection: 'row', gap: 8, paddingVertical: 4 }}>
                    {utangCustomers.map((suki) => {
                      const active = selectedSukiId === suki.id;
                      return (
                        <TouchableOpacity
                          key={suki.id}
                          style={[styles.sukiChip, active && styles.sukiChipActive]}
                          onPress={() => setSelectedSukiId(suki.id)}
                        >
                          <Text
                            style={[
                              styles.sukiName,
                              active && { color: colors.warningActionText },
                            ]}
                          >
                            {suki.name}
                          </Text>
                          <Text
                            style={[
                              styles.sukiBal,
                              active && { color: colors.warningActionText },
                            ]}
                          >
                            Balance: {formatCurrency(suki.balance, currencySymbol)} /{' '}
                            {formatCurrency(suki.creditLimit, currencySymbol)}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </ScrollView>

                {selectedSuki && (
                  <View
                    style={[
                      styles.changeBox,
                      exceedsLimit ? styles.changeBoxWarn : styles.utangPreviewOk,
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.changeLabel}>
                        {exceedsLimit
                          ? 'Credit limit exceeded'
                          : 'New Credit Balance'}
                      </Text>
                      <Text style={styles.utangLimitSub}>
                        Limit: {formatCurrency(selectedSuki.creditLimit, currencySymbol)}
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.changeValue,
                        exceedsLimit ? styles.changeWarnText : styles.utangPreviewText,
                      ]}
                    >
                      {formatCurrency(projectedUtang, currencySymbol)}
                    </Text>
                  </View>
                )}
              </View>
            )}

            <Text style={styles.sectionLabel}>Note (Optional)</Text>
            <TextInput
              style={styles.noteInput}
              value={note}
              onChangeText={setNote}
              placeholder="Optional payment note"
              placeholderTextColor={colors.secondaryText}
            />
          </ScrollView>

          <View style={styles.footer}>
            <TouchableOpacity style={styles.cancelBtn} onPress={onClose}>
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.confirmBtn,
                method === 'Utang' && { backgroundColor: colors.warningAction },
                !canSubmit && styles.confirmBtnDisabled,
              ]}
              disabled={!canSubmit}
              onPress={handleConfirm}
            >
              <Ionicons
                name="checkmark-circle-outline"
                size={20}
                color={method === 'Utang' ? colors.warningActionText : colors.primaryText}
              />
              <Text
                style={[
                  styles.confirmText,
                  method === 'Utang' && { color: colors.warningActionText },
                ]}
              >
                {submitting
                  ? 'Processing...'
                  : method === 'Utang'
                    ? 'Record Credit'
                    : 'Complete Sale'}
              </Text>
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
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  card: {
    width: '100%',
    maxWidth: 480,
    maxHeight: '92%',
    backgroundColor: colors.surface,
    borderRadius: 18,
    padding: 20,
    elevation: 10,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  title: { fontSize: 19, fontWeight: '800', color: colors.text },
  closeBtn: { padding: 4 },
  totalBox: {
    backgroundColor: colors.mutedSurface,
    borderRadius: 12,
    padding: 14,
    alignItems: 'center',
    marginBottom: 14,
  },
  totalLabel: { fontSize: 12, color: colors.secondaryText, fontWeight: '700' },
  totalValue: { fontSize: 30, fontWeight: '900', color: colors.text, marginTop: 2 },
  sectionLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.text,
    marginBottom: 6,
    marginTop: 8,
  },
  methodRow: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  methodBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  methodBtnActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  methodBtnWarn: { backgroundColor: colors.warningAction, borderColor: colors.warningAction },
  methodText: { fontWeight: '700', color: colors.text, fontSize: 12 },
  methodTextActive: { color: colors.primaryText },
  cashSection: { marginBottom: 8 },
  tenderInput: {
    borderWidth: 1.5,
    borderColor: colors.primary,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 24,
    fontWeight: '800',
    color: colors.text,
    backgroundColor: colors.mutedSurface,
  },
  presetRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  presetChip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: colors.infoSurface,
    borderWidth: 1,
    borderColor: colors.info,
  },
  exactChip: { backgroundColor: colors.primarySurface, borderColor: colors.primary },
  exactChipText: { color: colors.primary, fontWeight: '800', fontSize: 13 },
  presetText: { color: colors.info, fontWeight: '800', fontSize: 13 },
  changeBox: {
    marginTop: 12,
    borderRadius: 12,
    padding: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  changeBoxOk: { backgroundColor: colors.successSurface },
  changeBoxWarn: { backgroundColor: colors.dangerSurface },
  utangPreviewOk: { backgroundColor: colors.warningSurface },
  changeLabel: { fontSize: 14, fontWeight: '700', color: colors.text },
  utangLimitSub: { fontSize: 11, color: colors.secondaryText, marginTop: 2 },
  changeValue: { fontSize: 22, fontWeight: '900' },
  changeOkText: { color: colors.success },
  changeWarnText: { color: colors.danger },
  utangPreviewText: { color: colors.warning },
  utangSection: { marginBottom: 8 },
  utangHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  addSukiLink: { fontSize: 13, fontWeight: '800', color: colors.primary },
  quickSukiBox: {
    backgroundColor: colors.mutedSurface,
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 8,
  },
  saveSukiBtn: {
    backgroundColor: colors.primary,
    paddingHorizontal: 14,
    borderRadius: 10,
    justifyContent: 'center',
    marginBottom: 8,
  },
  saveSukiText: { color: colors.primaryText, fontWeight: '700', fontSize: 13 },
  sukiChip: {
    backgroundColor: colors.mutedSurface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  sukiChipActive: { backgroundColor: colors.warningAction, borderColor: colors.warningAction },
  sukiName: { fontSize: 13, fontWeight: '800', color: colors.text },
  sukiBal: { fontSize: 11, color: colors.secondaryText, marginTop: 2 },
  noteInput: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: colors.text,
    marginBottom: 8,
  },
  footer: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  cancelText: { fontWeight: '700', color: colors.text },
  confirmBtn: {
    flex: 2,
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmBtnDisabled: { backgroundColor: colors.secondaryText },
  confirmText: { fontWeight: '800', color: colors.primaryText, fontSize: 15 },
});

export default PaymentModal;
