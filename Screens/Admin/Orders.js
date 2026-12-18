import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Platform,
  Share,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSelector } from 'react-redux';
import Toast from 'react-native-toast-message';
import ReceiptModal from '../../Shared/ReceiptModal';
import {
  formatCurrency,
  getPaymentMethodLabel,
  getLocalDayRange,
  getSalesSummary,
  getTransactionsForDay,
} from '../../utils/posCalculations';
import { fetchTransactionsForDay } from '../../services/posStorage';

const escapeHtml = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (character) => {
    const escaped = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    };
    return escaped[character];
  });

const makeDailyReportHtml = ({ date, transactions, summary, currencySymbol, storeName }) => {
  const rows = transactions
    .map((transaction) => {
      const items = (transaction.items || [])
        .map((item) => `${item.quantity} × ${item.name}`)
        .join(', ');
      return `<tr>
        <td>${escapeHtml(transaction.receiptNumber)}</td>
        <td>${escapeHtml(new Date(transaction.createdAt).toLocaleTimeString())}</td>
        <td>${escapeHtml(transaction.paymentMethod)}</td>
        <td>${escapeHtml(items)}</td>
        <td class="amount">${escapeHtml(formatCurrency(transaction.total, currencySymbol))}</td>
      </tr>`;
    })
    .join('');

  return `<!doctype html>
    <html>
      <head>
        <meta charset="utf-8">
        <title>Sales Report - ${escapeHtml(date.toLocaleDateString())}</title>
        <style>
          body { font-family: Arial, sans-serif; color: #0f172a; margin: 32px; }
          h1 { margin-bottom: 4px; }
          .summary { margin: 20px 0; font-size: 16px; }
          table { width: 100%; border-collapse: collapse; }
          th, td { padding: 9px 7px; border-bottom: 1px solid #cbd5e1; text-align: left; }
          th { background: #f1f5f9; }
          .amount { text-align: right; white-space: nowrap; }
          @media print { body { margin: 12mm; } }
        </style>
      </head>
      <body>
        <h1>${escapeHtml(storeName)} — Sales Report</h1>
        <div>${escapeHtml(date.toLocaleDateString())}</div>
        <div class="summary">
          Total sales: <strong>${escapeHtml(formatCurrency(summary.total, currencySymbol))}</strong>
          &nbsp; | &nbsp; Receipts: ${summary.receipts}
          &nbsp; | &nbsp; Units sold: ${summary.units}
        </div>
        <table>
          <thead><tr><th>Receipt</th><th>Time</th><th>Payment</th><th>Items</th><th class="amount">Total</th></tr></thead>
          <tbody>${rows || '<tr><td colspan="5">No sales recorded for this date.</td></tr>'}</tbody>
        </table>
      </body>
    </html>`;
};

const Orders = () => {
  const { transactions, settings, storageMode } = useSelector((state) => state.pos);
  const currencySymbol = settings?.currencySymbol || '₱';

  const [query, setQuery] = useState('');
  const [selectedTx, setSelectedTx] = useState(null);
  const [selectedDate, setSelectedDate] = useState(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return today;
  });
  const [dailyTransactions, setDailyTransactions] = useState([]);
  const [dailyLoading, setDailyLoading] = useState(false);
  const [dailyError, setDailyError] = useState('');

  useEffect(() => {
    let active = true;
    setDailyLoading(true);
    setDailyError('');
    setDailyTransactions([]);

    const loadDay = storageMode === 'supabase'
      ? fetchTransactionsForDay(selectedDate)
      : Promise.resolve(getTransactionsForDay(transactions, selectedDate));

    loadDay
      .then((dayTransactions) => {
        if (active) setDailyTransactions(dayTransactions);
      })
      .catch((error) => {
        if (!active) return;
        setDailyTransactions([]);
        setDailyError(error?.message || 'Unable to load sales for this date.');
        Toast.show({
          topOffset: 60,
          type: 'error',
          text1: 'Unable to load sales report',
          text2: error?.message || 'Please try again.',
        });
      })
      .finally(() => {
        if (active) setDailyLoading(false);
      });

    return () => {
      active = false;
    };
  }, [selectedDate, storageMode, transactions]);

  const summary = getSalesSummary(dailyTransactions);
  const isToday = selectedDate.toDateString() === new Date().toDateString();
  const dateLabel = selectedDate.toLocaleDateString(undefined, {
    weekday: 'short',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const filtered = dailyTransactions.filter((tx) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      tx.receiptNumber?.toLowerCase().includes(q) ||
      tx.paymentMethod?.toLowerCase().includes(q) ||
      tx.items?.some((i) => i.name?.toLowerCase().includes(q))
    );
  });

  const changeSelectedDate = (offset) => {
    setSelectedDate((current) => {
      const next = new Date(current);
      next.setDate(next.getDate() + offset);
      if (next > new Date()) return current;
      return next;
    });
  };

  const handlePrintReport = async () => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const printWindow = window.open('', '_blank');
      if (!printWindow) {
        Toast.show({
          topOffset: 60,
          type: 'error',
          text1: 'Print window blocked',
          text2: 'Allow pop-ups for this site, then try printing again.',
        });
        return;
      }

      printWindow.document.open();
      printWindow.document.write(
        makeDailyReportHtml({
          date: selectedDate,
          transactions: dailyTransactions,
          summary,
          currencySymbol,
          storeName: settings?.storeName || 'JAYs POS',
        })
      );
      printWindow.document.close();
      printWindow.focus();
      setTimeout(() => printWindow.print(), 250);
      return;
    }

    const report = [
      `${settings?.storeName || 'JAYs POS'} — Sales Report`,
      dateLabel,
      `Total sales: ${formatCurrency(summary.total, currencySymbol)}`,
      `Receipts: ${summary.receipts} | Units sold: ${summary.units}`,
      '',
      ...dailyTransactions.map(
        (transaction) =>
          `${transaction.receiptNumber} | ${new Date(transaction.createdAt).toLocaleTimeString()} | ` +
          `${getPaymentMethodLabel(transaction.paymentMethod)} | ${formatCurrency(
            transaction.total,
            currencySymbol
          )}`
      ),
    ].join('\n');

    try {
      await Share.share({ message: report, title: `Sales Report ${dateLabel}` });
    } catch (error) {
      Toast.show({
        topOffset: 60,
        type: 'error',
        text1: 'Unable to share sales report',
        text2: error?.message || 'Please try again.',
      });
    }
  };

  return (
    <View style={styles.screen}>
      <View style={styles.reportHeader}>
        <View style={styles.reportTitle}>
          <Text style={styles.reportHeading}>{isToday ? "Today's Sales" : 'Sales Report'}</Text>
          <Text style={styles.reportDate}>{dateLabel}</Text>
        </View>
        <View style={styles.dateControls}>
          <TouchableOpacity
            accessibilityLabel="Previous day"
            style={styles.dateButton}
            onPress={() => changeSelectedDate(-1)}
          >
            <Ionicons name="chevron-back" size={20} color="#0F766E" />
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityLabel="Next day"
            disabled={isToday}
            style={[styles.dateButton, isToday && styles.disabledDateButton]}
            onPress={() => changeSelectedDate(1)}
          >
            <Ionicons name="chevron-forward" size={20} color={isToday ? '#94A3B8' : '#0F766E'} />
          </TouchableOpacity>
        </View>
        <TouchableOpacity
          disabled={dailyLoading || Boolean(dailyError)}
          style={[
            styles.printButton,
            (dailyLoading || dailyError) && styles.disabledPrintButton,
          ]}
          onPress={handlePrintReport}
        >
          <Ionicons
            name={Platform.OS === 'web' ? 'print-outline' : 'share-outline'}
            size={18}
            color="#FFFFFF"
          />
          <Text style={styles.printButtonText}>
            {Platform.OS === 'web' ? 'Print report' : 'Share report'}
          </Text>
        </TouchableOpacity>
      </View>

      <View style={styles.kpiRow}>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiVal}>{formatCurrency(summary.total, currencySymbol)}</Text>
          <Text style={styles.kpiLbl}>Daily Sales</Text>
        </View>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiVal}>{summary.receipts}</Text>
          <Text style={styles.kpiLbl}>Receipts</Text>
        </View>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiVal}>{summary.units}</Text>
          <Text style={styles.kpiLbl}>Units Sold</Text>
        </View>
      </View>

      {dailyError ? <Text style={styles.errorText}>{dailyError}</Text> : null}

      <View style={styles.searchWrap}>
        <Ionicons name="search-outline" size={18} color="#64748B" />
        <TextInput
          style={styles.searchInput}
          value={query}
          onChangeText={setQuery}
          placeholder="Search receipt #, item, or payment method..."
          placeholderTextColor="#94A3B8"
        />
      </View>

      <FlatList
        data={filtered}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ gap: 10, paddingBottom: 24 }}
        ListHeaderComponent={
          dailyLoading ? <Text style={styles.statusText}>Loading sales...</Text> : null
        }
        renderItem={({ item }) => {
          const units = (item.items || []).reduce((s, i) => s + i.quantity, 0);
          return (
            <TouchableOpacity
              style={styles.txCard}
              onPress={() => setSelectedTx(item)}
            >
              <View style={styles.txTop}>
                <Text style={styles.receiptNo}>{item.receiptNumber}</Text>
                <Text style={styles.txTotal}>
                  {formatCurrency(item.total, currencySymbol)}
                </Text>
              </View>
              <Text style={styles.txMeta}>
                {new Date(item.createdAt).toLocaleString()} •{' '}
                {getPaymentMethodLabel(item.paymentMethod)} •{' '}
                {units} {units === 1 ? 'unit' : 'units'}
              </Text>
              <Text style={styles.txItems} numberOfLines={1}>
                {(item.items || []).map((i) => `${i.quantity}x ${i.name}`).join(', ')}
              </Text>
            </TouchableOpacity>
          );
        }}
        ListEmptyComponent={
          dailyLoading || dailyError ? null : (
            <View style={styles.emptyBox}>
              <Ionicons name="receipt-outline" size={44} color="#94A3B8" />
              <Text style={styles.emptyTitle}>No sales for this date</Text>
              <Text style={styles.emptySub}>
                Use the date arrows to review another day.
              </Text>
            </View>
          )
        }
      />

      <ReceiptModal
        visible={Boolean(selectedTx)}
        transaction={selectedTx}
        currencySymbol={currencySymbol}
        onClose={() => setSelectedTx(null)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F1F5F9', padding: 12 },
  reportHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  reportTitle: { flex: 1 },
  reportHeading: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
  reportDate: { fontSize: 12, color: '#64748B', marginTop: 2 },
  dateControls: { flexDirection: 'row', gap: 4 },
  dateButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 9,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  disabledDateButton: { backgroundColor: '#F1F5F9' },
  printButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#0F766E',
    borderRadius: 9,
    paddingHorizontal: 10,
    height: 36,
  },
  disabledPrintButton: { backgroundColor: '#94A3B8' },
  printButtonText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  kpiRow: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  kpiCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  kpiVal: { fontSize: 17, fontWeight: '800', color: '#0F766E' },
  kpiLbl: { fontSize: 11, fontWeight: '600', color: '#64748B', marginTop: 2 },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingHorizontal: 10,
    height: 42,
    marginBottom: 10,
  },
  searchInput: { flex: 1, fontSize: 14, color: '#0F172A' },
  txCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  txTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  receiptNo: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
  txTotal: { fontSize: 16, fontWeight: '800', color: '#059669' },
  txMeta: { fontSize: 12, color: '#64748B', marginTop: 4 },
  txItems: { fontSize: 13, color: '#334155', marginTop: 6 },
  statusText: { textAlign: 'center', color: '#64748B', paddingVertical: 12 },
  errorText: { color: '#B91C1C', fontSize: 12, marginBottom: 8 },
  emptyBox: { alignItems: 'center', paddingVertical: 60 },
  emptyTitle: { fontSize: 16, fontWeight: '700', color: '#334155', marginTop: 10 },
  emptySub: { fontSize: 12, color: '#64748B', marginTop: 4, textAlign: 'center' },
});

export default Orders;
