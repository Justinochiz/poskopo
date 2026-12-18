import React, { useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSelector } from 'react-redux';

import GlassCard from '../../Shared/GlassCard';
import { formatCurrency, getExpirationStatus } from '../../utils/posCalculations';
import {
  buildInventoryReport,
  buildInventoryReportPrintHtml,
  toCsvString,
} from '../../utils/posAnalytics';
import { exportCsvFile, printReportHtml } from '../../utils/printHelper';
import AnimatedChartFill from '../../Shared/AnimatedChartFill';
import TactilePressable from '../../Shared/TactilePressable';

const TouchableOpacity = TactilePressable;
const FILTERS = [
  { id: 'all', label: 'All SKUs' },
  { id: 'low', label: 'Low Stock' },
  { id: 'out', label: 'Out of Stock' },
  { id: 'fast', label: 'Fast Moving' },
];

const InventoryReportView = ({ onNavigateBulkRestock }) => {
  const { products, categories, transactions, settings } = useSelector((state) => state.pos);
  const currencySymbol = settings?.currencySymbol || '₱';
  const storeName = settings?.storeName || 'JAYs POS';

  const [filter, setFilter] = useState('all');

  const invReport = buildInventoryReport(products, categories, transactions);
  const expiryWatch = products
    .map((product) => ({
      product,
      status: getExpirationStatus(product.expirationDate),
    }))
    .filter(({ status }) => status && status.tone !== 'ok')
    .sort((a, b) => a.status.daysLeft - b.status.daysLeft);

  const visibleRows = invReport.rows
    .filter((r) => {
      if (filter === 'low') return r.status.tone === 'low';
      if (filter === 'out') return r.status.tone === 'out';
      if (filter === 'fast') return r.unitsSold > 0;
      return true;
    })
    .sort((a, b) => (filter === 'fast' ? b.unitsSold - a.unitsSold : b.retailValue - a.retailValue));

  const maxCatRetail = Math.max(1, ...invReport.categoryBreakdown.map((c) => c.retailValue));

  const handlePrint = async () => {
    const html = buildInventoryReportPrintHtml(invReport, { storeName, currencySymbol });
    await printReportHtml({
      title: `${storeName} - Inventory Valuation Report`,
      bodyHtml: html,
      fallbackText: `Inventory Valuation: Retail ${formatCurrency(
        invReport.summary.totalRetailValue,
        currencySymbol
      )} (${invReport.summary.totalUnits} units)`,
    });
  };

  const handleExportCsv = async () => {
    const csv = toCsvString(
      ['Name', 'Barcode', 'SKU', 'Category', 'Stock', 'Units Sold', 'Cost Value', 'Retail Value', 'Status'],
      invReport.rows.map((p) => [
        p.name,
        p.barcode,
        p.sku,
        p.category?.name || 'Uncategorized',
        p.countInStock,
        p.unitsSold,
        p.costValue,
        p.retailValue,
        p.status.label,
      ])
    );
    await exportCsvFile({
      filename: 'inventory-valuation-report.csv',
      csvContent: csv,
    });
  };

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <GlassCard>
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.title}>Inventory Valuation & Reports</Text>
            <Text style={styles.sub}>
              Stock health, cost vs retail valuation, category breakdown, and movement velocity
            </Text>
          </View>
          <View style={styles.actionRow}>
            <TouchableOpacity style={styles.printBtn} onPress={handlePrint}>
              <Ionicons name="print-outline" size={16} color="#FFFFFF" />
              <Text style={styles.printText}>Print</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.csvBtn} onPress={handleExportCsv}>
              <Ionicons name="download-outline" size={16} color="#0F766E" />
              <Text style={styles.csvText}>CSV</Text>
            </TouchableOpacity>
          </View>
        </View>
      </GlassCard>

      <View style={styles.kpiRow}>
        <GlassCard style={styles.kpiCard}>
          <Text style={styles.kpiLbl}>Cost Valuation</Text>
          <Text style={styles.kpiVal}>
            {formatCurrency(invReport.summary.totalCostValue, currencySymbol)}
          </Text>
        </GlassCard>
        <GlassCard style={styles.kpiCard}>
          <Text style={styles.kpiLbl}>Retail Valuation</Text>
          <Text style={[styles.kpiVal, { color: '#0F766E' }]}>
            {formatCurrency(invReport.summary.totalRetailValue, currencySymbol)}
          </Text>
        </GlassCard>
        <GlassCard style={styles.kpiCard}>
          <Text style={styles.kpiLbl}>Potential Profit</Text>
          <Text style={[styles.kpiVal, { color: '#15803D' }]}>
            {formatCurrency(invReport.summary.potentialProfit, currencySymbol)}
          </Text>
        </GlassCard>
        <GlassCard style={styles.kpiCard}>
          <Text style={styles.kpiLbl}>Healthy / Low / Out</Text>
          <Text style={styles.kpiVal}>
            {invReport.summary.healthyCount} / {invReport.summary.lowStockCount} /{' '}
            {invReport.summary.outOfStockCount}
          </Text>
        </GlassCard>
      </View>

      <GlassCard>
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.sectionTitle}>Expiration Watch · FEFO</Text>
            <Text style={styles.sectionSub}>
              Earliest expiry first. Current records track one expiry date per product, not separate lots.
            </Text>
          </View>
          <TouchableOpacity onPress={onNavigateBulkRestock}>
            <Text style={styles.linkText}>Restock list →</Text>
          </TouchableOpacity>
        </View>
        {expiryWatch.length === 0 ? (
          <Text style={styles.emptyExpiry}>No expired or soon-to-expire items.</Text>
        ) : (
          <View style={{ gap: 8, marginTop: 10 }}>
            {expiryWatch.map(({ product, status }) => (
              <View key={product.id} style={styles.expiryRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>{product.name}</Text>
                  <Text style={styles.rowMeta}>
                    Expiry: {product.expirationDate} · Stock: {product.countInStock}
                  </Text>
                </View>
                <View style={[styles.pill, { backgroundColor: status.bg }]}>
                  <Text style={[styles.pillText, { color: status.color }]}>
                    {status.label}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        )}
      </GlassCard>

      {/* Category Breakdown */}
      <GlassCard>
        <Text style={styles.sectionTitle}>Category Valuation Breakdown</Text>
        <View style={{ gap: 10, marginTop: 10 }}>
          {invReport.categoryBreakdown.map((cat) => {
            const pct = Math.max(4, Math.round((cat.retailValue / maxCatRetail) * 100));
            return (
              <View key={cat.id}>
                <View style={styles.catTop}>
                  <Text style={styles.catName}>
                    {cat.name} ({cat.skus} SKUs • {cat.units} units)
                  </Text>
                  <Text style={styles.catVal}>
                    {formatCurrency(cat.retailValue, currencySymbol)}
                  </Text>
                </View>
                <View style={styles.track}>
                  <AnimatedChartFill
                    progress={pct / 100}
                    style={styles.fill}
                  />
                </View>
              </View>
            );
          })}
        </View>
      </GlassCard>

      {/* Filterable Stock Table */}
      <GlassCard>
        <View style={styles.headerRow}>
          <View style={styles.filterRow}>
            {FILTERS.map((f) => {
              const active = filter === f.id;
              return (
                <TouchableOpacity
                  key={f.id}
                  style={[styles.chip, active && styles.chipActive]}
                  onPress={() => setFilter(f.id)}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>
                    {f.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <TouchableOpacity onPress={onNavigateBulkRestock}>
            <Text style={styles.linkText}>Open Bulk Restock →</Text>
          </TouchableOpacity>
        </View>

        <View style={{ gap: 8, marginTop: 12 }}>
          {visibleRows.map((p) => (
            <View key={p.id} style={styles.rowCard}>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle}>{p.name}</Text>
                <Text style={styles.rowMeta}>
                  {p.sku} • {p.category?.name || 'Uncategorized'} • Sold: {p.unitsSold}
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end', marginRight: 8 }}>
                <Text style={styles.rowVal}>
                  {formatCurrency(p.retailValue, currencySymbol)}
                </Text>
                <Text style={styles.rowMeta}>
                  Cost: {formatCurrency(p.costValue, currencySymbol)}
                </Text>
              </View>
              <View style={[styles.pill, { backgroundColor: p.status.bg }]}>
                <Text style={[styles.pillText, { color: p.status.color }]}>
                  {p.countInStock} ({p.status.label})
                </Text>
              </View>
            </View>
          ))}
        </View>
      </GlassCard>
    </ScrollView>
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
  printText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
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
  csvText: { color: '#0F766E', fontWeight: '700', fontSize: 13 },
  kpiRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpiCard: { flex: 1, minWidth: 145, padding: 12 },
  kpiLbl: { fontSize: 11, fontWeight: '700', color: '#64748B' },
  kpiVal: { fontSize: 18, fontWeight: '800', color: '#0F172A', marginTop: 4 },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  sectionSub: { fontSize: 12, color: '#475569', marginTop: 3 },
  emptyExpiry: { color: '#334155', fontSize: 13, paddingTop: 12 },
  expiryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
  },
  catTop: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 4,
    marginBottom: 4,
  },
  catName: { fontSize: 13, fontWeight: '700', color: '#1E293B' },
  catVal: { fontSize: 13, fontWeight: '800', color: '#0F766E' },
  track: {
    height: 8,
    borderRadius: 6,
    backgroundColor: 'rgba(203, 213, 225, 0.5)',
    overflow: 'hidden',
  },
  fill: { width: '100%', height: '100%', backgroundColor: '#0F766E', borderRadius: 6 },
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  chipActive: { backgroundColor: '#0F172A', borderColor: '#0F172A' },
  chipText: { fontSize: 12, fontWeight: '700', color: '#334155' },
  chipTextActive: { color: '#FFFFFF' },
  linkText: { fontSize: 12, fontWeight: '700', color: '#0F766E' },
  rowCard: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(255,255,255,0.88)',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 12,
  },
  rowTitle: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
  rowMeta: { fontSize: 11, color: '#64748B', marginTop: 2 },
  rowVal: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
  pill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  pillText: { fontSize: 11, fontWeight: '700' },
});

export default InventoryReportView;
