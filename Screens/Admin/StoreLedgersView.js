import React, { useContext, useMemo, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { useDispatch, useSelector } from 'react-redux';
import Toast from 'react-native-toast-message';

import AuthGlobal from '../../Context/Store/AuthGlobal';
import {
  saveUtangCustomer,
  submitKahaReconciliation,
  submitUtangHulog,
} from '../../Redux/Actions/posActions';
import {
  buildUtangReminderText,
  computeKahaSummary,
  formatCurrency,
  roundMoney,
} from '../../utils/posCalculations';
import TactilePressable from '../../Shared/TactilePressable';

const TouchableOpacity = TactilePressable;
const TABS = [
  { id: 'utang', label: 'Credit / Payments' },
  { id: 'kaha', label: 'Cash Drawer' },
];
const DENOMINATIONS = [1000, 500, 200, 100, 50, 20, 10, 5, 1];

const StoreLedgersView = () => {
  const dispatch = useDispatch();
  const auth = useContext(AuthGlobal);
  const { utangCustomers, utangEntries, reconciliations, transactions, settings } =
    useSelector((state) => state.pos);
  const currencySymbol = settings?.currencySymbol || '₱';
  const cashier =
    auth?.user?.user_metadata?.name || auth?.user?.email || 'Cashier 1';

  const [activeTab, setActiveTab] = useState('utang');
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newLimit, setNewLimit] = useState('1000');
  const [hulogAmounts, setHulogAmounts] = useState({});
  const [saving, setSaving] = useState(false);
  const [openingCash, setOpeningCash] = useState('');
  const [denominationCounts, setDenominationCounts] = useState({});
  const [kahaNotes, setKahaNotes] = useState('');

  const openingAmount = Math.max(0, Number(openingCash) || 0);
  const kahaSummary = useMemo(
    () =>
      computeKahaSummary({
        transactions,
        utangEntries,
        openingCash: openingAmount,
      }),
    [transactions, utangEntries, openingAmount]
  );
  const { cashSales, utangSales, utangCollections: todayHulog } = kahaSummary;
  const countedCash = roundMoney(
    DENOMINATIONS.reduce(
      (sum, denomination) =>
      sum +
      denomination *
        Math.max(0, Math.floor(Number(denominationCounts[denomination]) || 0)),
      0
    )
  );
  const expectedCash = kahaSummary.expectedCash;
  const variance = roundMoney(countedCash - expectedCash);

  const handleSaveCustomer = async () => {
    if (!newName.trim()) {
      Toast.show({ type: 'error', text1: 'Enter a customer name.' });
      return;
    }

    setSaving(true);
    try {
      await dispatch(
        saveUtangCustomer({
          name: newName.trim(),
          phone: newPhone.trim(),
          creditLimit: Number(newLimit) || 0,
        })
      );
      setNewName('');
      setNewPhone('');
      setNewLimit('1000');
      Toast.show({ type: 'success', text1: 'Customer saved.' });
    } catch (error) {
      Toast.show({
        type: 'error',
        text1: 'Could not save customer.',
        text2: error?.message || 'Please try again.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleHulog = async (customer) => {
    const amount = Number(hulogAmounts[customer.id]) || 0;
    if (amount <= 0 || amount > customer.balance) {
      Toast.show({
        type: 'error',
        text1: 'Enter a payment greater than zero and no more than the balance.',
      });
      return;
    }

    setSaving(true);
    try {
      await dispatch(
        submitUtangHulog({ customerId: customer.id, amount, actor: cashier })
      );
      setHulogAmounts((values) => ({ ...values, [customer.id]: '' }));
      Toast.show({ type: 'success', text1: `Partial payment recorded for ${customer.name}.` });
    } catch (error) {
      Toast.show({
        type: 'error',
        text1: 'Could not record the partial payment.',
        text2: error?.message || 'Please try again.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleCopyReminder = async (customer) => {
    const message = buildUtangReminderText(
      customer,
      settings?.storeName || 'JAYs POS',
      currencySymbol
    );

    try {
      await Clipboard.setStringAsync(message);
      Toast.show({ type: 'success', text1: 'Customer reminder copied.' });
    } catch (error) {
      Toast.show({
        type: 'error',
        text1: 'Could not copy the reminder.',
        text2: error?.message || 'Please try again.',
      });
    }
  };

  const handleSaveKaha = async () => {
    if (!openingCash.trim()) {
      Toast.show({ type: 'error', text1: 'Enter the opening cash amount.' });
      return;
    }

    setSaving(true);
    try {
      await dispatch(
        submitKahaReconciliation({
          openingCash: openingAmount,
          cashSales,
          utangCollections: todayHulog,
          expectedCash,
          countedCash,
          variance,
          denominations: Object.fromEntries(
            DENOMINATIONS.map((denomination) => [
              denomination,
              Math.max(0, Math.floor(Number(denominationCounts[denomination]) || 0)),
            ])
          ),
          notes: kahaNotes,
          cashier,
        })
      );
      setOpeningCash('');
      setDenominationCounts({});
      setKahaNotes('');
      Toast.show({ type: 'success', text1: 'Cash drawer count saved.' });
    } catch (error) {
      Toast.show({
        type: 'error',
        text1: 'Could not save the cash reconciliation.',
        text2: error?.message || 'Please try again.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.tabs}>
        {TABS.map((tab) => (
          <TouchableOpacity
            key={tab.id}
            style={[styles.tab, activeTab === tab.id && styles.tabActive]}
            onPress={() => setActiveTab(tab.id)}
          >
            <Text style={[styles.tabText, activeTab === tab.id && styles.tabTextActive]}>
              {tab.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {activeTab === 'utang' && (
        <View style={styles.section}>
          <Text style={styles.title}>Customer Credit Ledger</Text>
          <Text style={styles.subtitle}>
            View balances, record partial payments, and copy reminders.
          </Text>
          <View style={styles.form}>
            <TextInput
              style={styles.input}
              value={newName}
              onChangeText={setNewName}
              placeholder="Customer name"
              accessibilityLabel="Customer name"
            />
            <TextInput
              style={styles.input}
              value={newPhone}
              onChangeText={setNewPhone}
              placeholder="Mobile number (optional)"
              keyboardType="phone-pad"
              accessibilityLabel="Customer phone number"
            />
            <View style={styles.inlineForm}>
              <TextInput
                style={[styles.input, styles.flexInput]}
                value={newLimit}
                onChangeText={setNewLimit}
                placeholder="Credit limit"
                keyboardType="decimal-pad"
                accessibilityLabel="Credit limit"
              />
              <TouchableOpacity
                style={styles.primaryButton}
                disabled={saving}
                onPress={handleSaveCustomer}
              >
                <Text style={styles.buttonText}>{saving ? 'Saving…' : 'Add Customer'}</Text>
              </TouchableOpacity>
            </View>
          </View>

          {utangCustomers.length === 0 ? (
            <Text style={styles.emptyText}>No credit customers yet.</Text>
          ) : (
            <View style={styles.list}>
              {utangCustomers.map((customer) => {
                const customerEntries = utangEntries
                  .filter((entry) => entry.customerId === customer.id)
                  .slice(0, 3);
                return (
                  <View key={customer.id} style={styles.record}>
                    <View style={styles.recordHeader}>
                      <View style={styles.flexInput}>
                        <Text style={styles.recordTitle}>{customer.name}</Text>
                        <Text style={styles.muted}>
                          {customer.phone || 'No phone number'}
                        </Text>
                      </View>
                      <View style={styles.balanceBadge}>
                        <Text style={styles.balanceLabel}>Credit Balance</Text>
                        <Text style={styles.balanceAmount}>
                          {formatCurrency(customer.balance, currencySymbol)}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.limitLine}>
                      Credit limit {formatCurrency(customer.creditLimit, currencySymbol)} ·
                      Available credit{' '}
                      {formatCurrency(
                        Math.max(0, customer.creditLimit - customer.balance),
                        currencySymbol
                      )}
                    </Text>
                    <View style={styles.inlineForm}>
                      <TextInput
                        style={[styles.input, styles.flexInput]}
                        value={hulogAmounts[customer.id] || ''}
                        onChangeText={(value) =>
                          setHulogAmounts((values) => ({ ...values, [customer.id]: value }))
                        }
                        placeholder="Partial payment amount"
                        keyboardType="decimal-pad"
                        accessibilityLabel={`Partial payment amount for ${customer.name}`}
                      />
                      <TouchableOpacity
                        style={styles.primaryButton}
                        disabled={saving || customer.balance <= 0}
                        onPress={() => handleHulog(customer)}
                      >
                        <Text style={styles.buttonText}>Record Payment</Text>
                      </TouchableOpacity>
                    </View>
                    <TouchableOpacity
                      style={styles.secondaryButton}
                      onPress={() => handleCopyReminder(customer)}
                    >
                      <Ionicons name="copy-outline" size={16} color="#0F766E" />
                      <Text style={styles.secondaryButtonText}>Copy English Reminder</Text>
                    </TouchableOpacity>
                    {customerEntries.map((entry) => (
                      <Text key={entry.id} style={styles.entryLine}>
                        {entry.entryType === 'hulog' ? 'Partial Payment' : 'Credit Sale'} ·{' '}
                        {formatCurrency(entry.amount, currencySymbol)} ·{' '}
                        {new Date(entry.createdAt).toLocaleDateString()}
                      </Text>
                    ))}
                  </View>
                );
              })}
            </View>
          )}
        </View>
      )}

      {activeTab === 'kaha' && (
        <View style={styles.section}>
          <Text style={styles.title}>Cash Drawer Reconciliation</Text>
          <Text style={styles.subtitle}>
            Expected cash = opening cash + cash sales + partial payments.
          </Text>
          <Text style={styles.label}>Opening Cash</Text>
          <TextInput
            style={styles.input}
            value={openingCash}
            onChangeText={setOpeningCash}
            placeholder="₱0.00"
            keyboardType="decimal-pad"
          />
          <View style={styles.cashSummary}>
            <SummaryLine label="Cash sales today" value={cashSales} symbol={currencySymbol} />
            <SummaryLine label="Credit sales (non-cash)" value={utangSales} symbol={currencySymbol} />
            <SummaryLine label="Partial payments collected" value={todayHulog} symbol={currencySymbol} />
            <SummaryLine label="Expected Cash" value={expectedCash} symbol={currencySymbol} strong />
          </View>
          <Text style={styles.label}>Count by Denomination</Text>
          <View style={styles.denominationGrid}>
            {DENOMINATIONS.map((denomination) => (
              <View key={denomination} style={styles.denominationItem}>
                <Text style={styles.denominationLabel}>₱{denomination}</Text>
                <TextInput
                  style={styles.denominationInput}
                  value={String(denominationCounts[denomination] ?? '')}
                  onChangeText={(value) =>
                    setDenominationCounts((counts) => ({ ...counts, [denomination]: value }))
                  }
                  placeholder="0"
                  keyboardType="number-pad"
                  accessibilityLabel={`Count of ${denomination} peso notes or coins`}
                />
              </View>
            ))}
          </View>
          <Text style={styles.countedTotal}>
            Counted Cash: {formatCurrency(countedCash, currencySymbol)}
          </Text>
          <View style={[styles.variance, variance < 0 && styles.varianceShort]}>
            <Text style={styles.varianceLabel}>Variance</Text>
            <Text style={styles.varianceValue}>
              {variance >= 0 ? '+' : '−'}
              {formatCurrency(Math.abs(variance), currencySymbol)}
            </Text>
          </View>
          <TextInput
            style={[styles.input, styles.notesInput]}
            value={kahaNotes}
            onChangeText={setKahaNotes}
            placeholder="Notes (optional)"
            multiline
          />
          <TouchableOpacity
            style={styles.primaryButton}
            disabled={saving || !openingCash.trim()}
            onPress={handleSaveKaha}
          >
            <Text style={styles.buttonText}>{saving ? 'Saving…' : 'Save Cash Count'}</Text>
          </TouchableOpacity>
          {reconciliations.slice(0, 5).map((record) => (
            <Text key={record.id} style={styles.entryLine}>
              {new Date(record.createdAt).toLocaleString()} · Counted{' '}
              {formatCurrency(record.countedCash, currencySymbol)} · Variance{' '}
              {formatCurrency(record.variance, currencySymbol)}
            </Text>
          ))}
        </View>
      )}
    </ScrollView>
  );
};

const SummaryLine = ({ label, value, symbol, strong = false }) => (
  <View style={styles.summaryLine}>
    <Text style={[styles.summaryLabel, strong && styles.summaryStrong]}>{label}</Text>
    <Text style={[styles.summaryValue, strong && styles.summaryStrong]}>
      {formatCurrency(value, symbol)}
    </Text>
  </View>
);

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F1F5F9' },
  content: { padding: 14, gap: 12, paddingBottom: 32 },
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tab: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
  },
  tabActive: { backgroundColor: '#0F766E', borderColor: '#0F766E' },
  tabText: { color: '#334155', fontSize: 13, fontWeight: '700' },
  tabTextActive: { color: '#FFFFFF' },
  section: {
    gap: 10,
    padding: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
  },
  title: { color: '#0F172A', fontSize: 20, fontWeight: '800' },
  subtitle: { color: '#475569', fontSize: 13, lineHeight: 19 },
  form: { gap: 8, paddingVertical: 8 },
  input: {
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderWidth: 1,
    borderColor: '#94A3B8',
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    color: '#0F172A',
    fontSize: 14,
  },
  inlineForm: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flexInput: { flex: 1, minWidth: 0 },
  primaryButton: {
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 14,
    borderRadius: 8,
    backgroundColor: '#0F766E',
  },
  buttonText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
  secondaryButton: {
    minHeight: 42,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: '#0F766E',
    borderRadius: 8,
  },
  secondaryButtonText: { color: '#0F766E', fontSize: 12, fontWeight: '700' },
  list: { gap: 10 },
  record: { gap: 8, paddingVertical: 12, borderTopWidth: 1, borderTopColor: '#CBD5E1' },
  recordHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  recordTitle: { color: '#0F172A', fontSize: 15, fontWeight: '800' },
  muted: { color: '#475569', fontSize: 12, marginTop: 2 },
  balanceBadge: {
    alignItems: 'flex-end',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#FEF3C7',
  },
  balanceLabel: { color: '#78350F', fontSize: 10, fontWeight: '700' },
  balanceAmount: { color: '#78350F', fontSize: 15, fontWeight: '900' },
  limitLine: { color: '#334155', fontSize: 12 },
  entryLine: { color: '#334155', fontSize: 11, paddingTop: 4 },
  emptyText: { color: '#475569', fontSize: 13, paddingVertical: 20 },
  label: { color: '#334155', fontSize: 12, fontWeight: '800', marginTop: 4 },
  cashSummary: { paddingVertical: 8, borderTopWidth: 1, borderBottomWidth: 1, borderColor: '#CBD5E1' },
  summaryLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
    paddingVertical: 5,
  },
  summaryLabel: { color: '#334155', fontSize: 13 },
  summaryValue: { color: '#0F172A', fontSize: 13, fontWeight: '700' },
  summaryStrong: { fontWeight: '900', fontSize: 15 },
  denominationGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  denominationItem: { width: '31%', minWidth: 82, gap: 3 },
  denominationLabel: { color: '#334155', fontSize: 12, fontWeight: '800' },
  denominationInput: {
    minHeight: 42,
    borderWidth: 1,
    borderColor: '#94A3B8',
    borderRadius: 8,
    paddingHorizontal: 10,
    textAlign: 'center',
    color: '#0F172A',
  },
  countedTotal: { color: '#0F172A', fontSize: 16, fontWeight: '900', textAlign: 'right' },
  variance: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: 8,
    backgroundColor: '#DCFCE7',
  },
  varianceShort: { backgroundColor: '#FEE2E2' },
  varianceLabel: { color: '#0F172A', fontWeight: '800' },
  varianceValue: { color: '#0F172A', fontSize: 16, fontWeight: '900' },
  notesInput: { minHeight: 72, textAlignVertical: 'top' },
});

export default StoreLedgersView;
