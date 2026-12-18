import React, { useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSelector } from 'react-redux';
import Animated, {
  useAnimatedScrollHandler,
  useSharedValue,
} from 'react-native-reanimated';

import GlassCard from '../../Shared/GlassCard';
import ReceiptModal from '../../Shared/ReceiptModal';
import ScrollReveal from '../../Shared/ScrollReveal';
import {
  formatCurrency,
  formatReceiptText,
  getPaymentMethodLabel,
} from '../../utils/posCalculations';
import {
  buildSalesReport,
  buildSalesReportPrintHtml,
  buildSoldProductPrintHtml,
  toCsvString,
} from '../../utils/posAnalytics';
import { exportCsvFile, printReportHtml } from '../../utils/printHelper';
import TactilePressable from '../../Shared/TactilePressable';

const TouchableOpacity = TactilePressable;
const DATE_PRESETS = [
  { id: 'today', label: 'Today' },
  { id: '7d', label: '7 Days' },
  { id: '30d', label: '30 Days' },
  { id: 'all', label: 'All Time' },
];

const PAYMENT_FILTERS = [
  { id: 'All', label: 'All' },
  { id: 'Cash', label: 'Cash' },
  { id: 'Utang', label: 'Credit' },
  { id: 'Hulog', label: 'Partial Payment' },
  { id: 'Card', label: 'Card' },
  { id: 'E-Wallet', label: 'E-Wallet' },
];
const PAPER_FORMATS = [
  { id: 'a4', label: 'A4 Summary' },
  { id: 'letter', label: 'Letter Summary' },
  { id: 'thermal80', label: '80mm Receipt' },
  { id: 'thermal58', label: '58mm Receipt' },
];

const SalesReportView = () => {
  const { transactions, products, settings, utangEntries, utangCustomers } = useSelector((state) => state.pos);
  const currencySymbol = settings?.currencySymbol || '₱';
  const storeName = settings?.storeName || 'JAYs POS';

  const [datePreset, setDatePreset] = useState('all');
  const [paymentMethod, setPaymentMethod] = useState('All');
  const [query, setQuery] = useState('');
  const [activeTab, setActiveTab] = useState('sold_products'); // 'sold_products' | 'receipts'
  const [selectedReceipt, setSelectedReceipt] = useState(null);
  const [paperFormat, setPaperFormat] = useState('a4');
  const scrollY = useSharedValue(0);
  const handleScroll = useAnimatedScrollHandler((event) => {
    scrollY.set(event.contentOffset.y);
  });

  const report = buildSalesReport(transactions, products, {
    datePreset,
    paymentMethod,
    query,
    utangEntries,
    utangCustomers,
  });

  const dateLabel =
    DATE_PRESETS.find((d) => d.id === datePreset)?.label || 'All Time';

  const handlePrintProductSold = async (soldProduct) => {
    const html = buildSoldProductPrintHtml(soldProduct, {
      storeName,
      currencySymbol,
      dateLabel,
    });
    const fallbackLines = [
      `${storeName} - Sold Product Sheet`,
      `Product: ${soldProduct.name} (${soldProduct.barcode || soldProduct.sku})`,
      `Qty Sold: ${soldProduct.qtySold}`,
      `Gross Revenue: ${formatCurrency(soldProduct.grossRevenue, currencySymbol)}`,
      `Est. Profit: ${formatCurrency(soldProduct.estProfit, currencySymbol)}`,
      ...(soldProduct.salesLines || []).map(
        (l) =>
          `${l.receiptNumber} | ${l.quantity}x ${formatCurrency(
            l.unitPrice,
            currencySymbol
          )} = ${formatCurrency(l.lineTotal, currencySymbol)}`
      ),
    ];
    await printReportHtml({
      title: `${soldProduct.name} - Sold Product`,
      bodyHtml: html,
      fallbackText: fallbackLines.join('\n'),
      paperFormat,
    });
  };

  const handlePrintFullReport = async () => {
    const html = buildSalesReportPrintHtml(report, {
      storeName,
      currencySymbol,
      dateLabel,
      paperFormat,
    });
    await printReportHtml({
      title: `${storeName} - Sales Report (${dateLabel})`,
      bodyHtml: html,
      paperFormat,
      fallbackText: `Sales Report (${dateLabel}): Revenue ${formatCurrency(
        report.kpis.revenue,
        currencySymbol
      )}, Units ${report.kpis.unitsSold}`,
    });
  };

  const handleExportCsv = async () => {
    const csv = toCsvString(
      ['Product', 'Barcode', 'SKU', 'Category', 'Qty Sold', 'Revenue', 'Est Cost', 'Est Profit'],
      report.soldProducts.map((p) => [
        p.name,
        p.barcode,
        p.sku,
        p.categoryName,
        p.qtySold,
        p.grossRevenue,
        p.estCost,
        p.estProfit,
      ])
    );
    await exportCsvFile({
      filename: `sales-report-${datePreset}.csv`,
      csvContent: csv,
    });
  };

  return (
    <Animated.ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      onScroll={handleScroll}
      scrollEventThrottle={16}
    >
      {/* Filters & Report Actions */}
      <GlassCard>
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.title}>Sales Report & Sold Products</Text>
            <Text style={styles.sub}>
              Print individual sold products, full reports, or export CSV
            </Text>
          </View>
          <View style={styles.actionRow}>
            <TouchableOpacity style={styles.printBtn} onPress={handlePrintFullReport}>
              <Ionicons name="print-outline" size={16} color="#FFFFFF" />
              <Text style={styles.printBtnText}>Print Report</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.csvBtn} onPress={handleExportCsv}>
              <Ionicons name="download-outline" size={16} color="#0F766E" />
              <Text style={styles.csvBtnText}>CSV</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.filterGroup}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {DATE_PRESETS.map((d) => {
                const active = datePreset === d.id;
                return (
                  <TouchableOpacity
                    key={d.id}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() => setDatePreset(d.id)}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {d.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
              {PAYMENT_FILTERS.map((pm) => {
                const active = paymentMethod === pm.id;
                return (
                  <TouchableOpacity
                    key={pm.id}
                    style={[styles.chip, active && styles.chipActiveBlue]}
                    onPress={() => setPaymentMethod(pm.id)}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {pm.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </ScrollView>
        </View>

        <View style={styles.searchWrap}>
          <Ionicons name="search-outline" size={18} color="#64748B" />
          <TextInput
            style={styles.searchInput}
            value={query}
            onChangeText={setQuery}
            placeholder="Filter by product name, barcode, SKU, or receipt #..."
            placeholderTextColor="#94A3B8"
          />
        </View>
        <Text style={styles.formatLabel}>Print format</Text>
        <View style={styles.formatRow}>
          {PAPER_FORMATS.map((format) => (
            <TouchableOpacity
              key={format.id}
              style={[styles.chip, paperFormat === format.id && styles.chipActive]}
              onPress={() => setPaperFormat(format.id)}
            >
              <Text style={[styles.chipText, paperFormat === format.id && styles.chipTextActive]}>
                {format.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </GlassCard>

      {/* KPI Row */}
      <ScrollReveal scrollY={scrollY}>
      <View style={styles.kpiRow}>
        <GlassCard style={styles.kpiCard}>
          <Text style={styles.kpiLbl}>Revenue</Text>
          <Text style={styles.kpiVal}>
            {formatCurrency(report.kpis.revenue, currencySymbol)}
          </Text>
        </GlassCard>
        <GlassCard style={styles.kpiCard}>
          <Text style={styles.kpiLbl}>
            {report.kpis.hasEstimatedProfit ? 'Est. Profit' : 'Profit'} ({report.kpis.profitMarginPct}%)
          </Text>
          <Text style={[styles.kpiVal, { color: '#15803D' }]}>
            {formatCurrency(report.kpis.estimatedProfit, currencySymbol)}
          </Text>
        </GlassCard>
        <GlassCard style={styles.kpiCard}>
          <Text style={styles.kpiLbl}>Units Sold</Text>
          <Text style={styles.kpiVal}>{report.kpis.unitsSold}</Text>
        </GlassCard>
        <GlassCard style={styles.kpiCard}>
          <Text style={styles.kpiLbl}>Receipts</Text>
          <Text style={styles.kpiVal}>{report.kpis.receiptsCount}</Text>
        </GlassCard>
      </View>
      </ScrollReveal>

      {/* View Switcher */}
      <View style={styles.tabSwitch}>
        <TouchableOpacity
          style={[styles.tabBtn, activeTab === 'sold_products' && styles.tabBtnActive]}
          onPress={() => setActiveTab('sold_products')}
        >
          <Text
            style={[styles.tabText, activeTab === 'sold_products' && styles.tabTextActive]}
          >
            Sold Products ({report.soldProducts.length})
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tabBtn, activeTab === 'receipts' && styles.tabBtnActive]}
          onPress={() => setActiveTab('receipts')}
        >
          <Text style={[styles.tabText, activeTab === 'receipts' && styles.tabTextActive]}>
            Receipts ({report.transactions.length})
          </Text>
        </TouchableOpacity>
      </View>

      <ScrollReveal scrollY={scrollY}>
      {activeTab === 'sold_products' ? (
        <GlassCard>
          <Text style={styles.sectionTitle}>Sold Products Breakdown</Text>
          <Text style={styles.sectionSub}>
            Each sold item has its own Print button for itemized product sales slips
          </Text>

          {report.soldProducts.length === 0 ? (
            <View style={styles.emptyBox}>
              <Ionicons name="bar-chart-outline" size={38} color="#94A3B8" />
              <Text style={styles.emptyText}>No sold products found for this filter.</Text>
            </View>
          ) : (
            <View style={{ gap: 10, marginTop: 12 }}>
              {report.soldProducts.map((item) => (
                <View key={item.productId} style={styles.soldRow}>
                  <View style={{ flex: 1, minWidth: 160 }}>
                    <Text style={styles.soldName}>{item.name}</Text>
                    <Text style={styles.soldMeta}>
                      {item.barcode || item.sku || 'No code'} • {item.categoryName} • Last sold:{' '}
                      {new Date(item.lastSoldAt).toLocaleDateString()}
                    </Text>
                  </View>

                  <View style={styles.soldStats}>
                    <View style={styles.statCol}>
                      <Text style={styles.statLbl}>Qty Sold</Text>
                      <Text style={styles.statVal}>{item.qtySold}</Text>
                    </View>
                    <View style={styles.statCol}>
                      <Text style={styles.statLbl}>Revenue</Text>
                      <Text style={[styles.statVal, { color: '#0F766E' }]}>
                        {formatCurrency(item.grossRevenue, currencySymbol)}
                      </Text>
                    </View>
                    <View style={styles.statCol}>
                      <Text style={styles.statLbl}>
                        {item.profitIsEstimated ? 'Est. Profit' : 'Profit'}
                      </Text>
                      <Text style={[styles.statVal, { color: '#15803D' }]}>
                        {formatCurrency(item.estProfit, currencySymbol)}
                      </Text>
                    </View>
                  </View>

                  <TouchableOpacity
                    style={styles.rowPrintBtn}
                    onPress={() => handlePrintProductSold(item)}
                  >
                    <Ionicons name="print-outline" size={16} color="#FFFFFF" />
                    <Text style={styles.rowPrintText}>Print</Text>
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          )}
        </GlassCard>
      ) : (
        <GlassCard>
          <Text style={styles.sectionTitle}>Completed Receipts</Text>
          {report.transactions.length === 0 ? (
            <View style={styles.emptyBox}>
              <Text style={styles.emptyText}>No receipts match this filter.</Text>
            </View>
          ) : (
            <View style={{ gap: 10, marginTop: 10 }}>
              {report.transactions.map((tx) => (
                <TouchableOpacity
                  key={tx.id}
                  style={styles.receiptRow}
                  onPress={() => setSelectedReceipt(tx)}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.soldName}>{tx.receiptNumber}</Text>
                    <Text style={styles.soldMeta}>
                      {new Date(tx.createdAt).toLocaleString()} •{' '}
                      {getPaymentMethodLabel(tx.paymentMethod)} •{' '}
                      {tx.cashier || 'Cashier 1'}
                    </Text>
                  </View>
                  <Text style={[styles.statVal, { color: '#0F766E' }]}>
                    {formatCurrency(tx.total, currencySymbol)}
                  </Text>
                  <TouchableOpacity
                    style={styles.miniPrint}
                    onPress={() =>
                      printReportHtml({
                        title: tx.receiptNumber,
                        bodyHtml: `<pre style="font-family:monospace;font-size:13px">${formatReceiptText(
                          tx,
                          currencySymbol
                        )}</pre>`,
                        fallbackText: formatReceiptText(tx, currencySymbol),
                      })
                    }
                  >
                    <Ionicons name="print-outline" size={16} color="#0F766E" />
                  </TouchableOpacity>
                </TouchableOpacity>
              ))}
            </View>
          )}
        </GlassCard>
      )}
      </ScrollReveal>

      <ReceiptModal
        visible={Boolean(selectedReceipt)}
        transaction={selectedReceipt}
        currencySymbol={currencySymbol}
        onClose={() => setSelectedReceipt(null)}
      />
    </Animated.ScrollView>
  );
};

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { padding: 14, gap: 12, paddingBottom: 32 },
  headerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  title: { fontSize: 20, fontWeight: '800', color: '#0F172A' },
  sub: { fontSize: 12, color: '#475569', marginTop: 2 },
  actionRow: { flexDirection: 'row', gap: 8 },
  printBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#0F766E',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
  },
  printBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  csvBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#0F766E',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
  },
  csvBtnText: { color: '#0F766E', fontWeight: '700', fontSize: 13 },
  filterGroup: { marginTop: 12 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  chipActive: { backgroundColor: '#0F766E', borderColor: '#0F766E' },
  chipActiveBlue: { backgroundColor: '#2563EB', borderColor: '#2563EB' },
  chipText: { fontSize: 12, fontWeight: '700', color: '#334155' },
  chipTextActive: { color: '#FFFFFF' },
  searchWrap: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 10,
    height: 42,
  },
  searchInput: { flex: 1, fontSize: 13, color: '#0F172A' },
  formatLabel: { fontSize: 11, fontWeight: '700', color: '#334155', marginTop: 10 },
  formatRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  kpiRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpiCard: { flex: 1, minWidth: 140, padding: 12 },
  kpiLbl: { fontSize: 11, fontWeight: '700', color: '#64748B' },
  kpiVal: { fontSize: 19, fontWeight: '800', color: '#0F172A', marginTop: 4 },
  tabSwitch: { flexDirection: 'row', gap: 8 },
  tabBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.65)',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
  },
  tabBtnActive: { backgroundColor: '#0F172A', borderColor: '#0F172A' },
  tabText: { fontSize: 13, fontWeight: '700', color: '#334155' },
  tabTextActive: { color: '#FFFFFF' },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  sectionSub: { fontSize: 12, color: '#64748B', marginTop: 2 },
  emptyBox: { alignItems: 'center', paddingVertical: 30 },
  emptyText: { color: '#64748B', fontWeight: '600', marginTop: 8 },
  soldRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 12,
    backgroundColor: 'rgba(255,255,255,0.88)',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 12,
  },
  soldName: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
  soldMeta: { fontSize: 11, color: '#64748B', marginTop: 2 },
  soldStats: { flexDirection: 'row', gap: 14 },
  statCol: { alignItems: 'flex-end', minWidth: 64 },
  statLbl: { fontSize: 10, color: '#64748B', fontWeight: '700' },
  statVal: { fontSize: 14, fontWeight: '800', color: '#0F172A', marginTop: 1 },
  rowPrintBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#0F766E',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  rowPrintText: { color: '#FFFFFF', fontWeight: '700', fontSize: 12 },
  receiptRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(255,255,255,0.88)',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 12,
  },
  miniPrint: {
    padding: 8,
    borderRadius: 8,
    backgroundColor: '#CCFBF1',
  },
});

export default SalesReportView;
