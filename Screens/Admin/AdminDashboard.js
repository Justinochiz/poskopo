import React, { useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSelector } from 'react-redux';
import { useNavigation } from '@react-navigation/native';
import Animated, {
  useAnimatedScrollHandler,
  useSharedValue,
} from 'react-native-reanimated';

import GlassCard from '../../Shared/GlassCard';
import ScrollReveal from '../../Shared/ScrollReveal';
import {
  formatCurrency,
  getPaymentMethodLabel,
  getStockStatus,
} from '../../utils/posCalculations';
import {
  buildInventoryReport,
  buildSalesReport,
  buildSoldProductPrintHtml,
} from '../../utils/posAnalytics';
import { printReportHtml } from '../../utils/printHelper';
import AnimatedChartFill from '../../Shared/AnimatedChartFill';
import TactilePressable from '../../Shared/TactilePressable';
import { useAppTheme } from '../../Context/Store/AppTheme';

const AdminDashboard = ({ onNavigateSection }) => {
  const navigation = useNavigation();
  const { colors, mode } = useAppTheme();
  const { width } = useWindowDimensions();
  const isTablet = width >= 680;
  const compactChart = width < 400;

  const { products, categories, transactions, suppliers, settings, storageMode } = useSelector(
    (state) => state.pos
  );
  const currencySymbol = settings?.currencySymbol || '₱';
  const storeName = settings?.storeName || 'JAYs POS';
  const [activeChartKey, setActiveChartKey] = useState(null);
  const scrollY = useSharedValue(0);
  const handleScroll = useAnimatedScrollHandler((event) => {
    scrollY.set(event.contentOffset.y);
  });

  const todayReport = buildSalesReport(transactions, products, { datePreset: 'today' });
  const allSalesReport = buildSalesReport(transactions, products, { datePreset: 'all' });
  const invReport = buildInventoryReport(products, categories, transactions);

  const urgentLowStock = products
    .filter((p) => {
      const tone = getStockStatus(p).tone;
      return tone === 'low' || tone === 'out';
    })
    .slice(0, 6);

  const maxDailyTotal = Math.max(
    1,
    ...allSalesReport.dailySeries.map((d) => d.total)
  );

  const paymentRows = Object.entries(allSalesReport.paymentBreakdown).map(([method, info]) => ({
    method,
    ...info,
  }));
  const paymentTotal = paymentRows.reduce((sum, item) => sum + item.total, 0);
  paymentRows.forEach((item) => {
    item.pct = paymentTotal > 0 ? Math.round((item.total / paymentTotal) * 100) : 0;
  });

  const handlePrintTopProduct = async (item) => {
    const html = buildSoldProductPrintHtml(item, {
      storeName,
      currencySymbol,
      dateLabel: 'All Time',
    });
    await printReportHtml({
      title: `${item.name} - Sold Product Report`,
      bodyHtml: html,
      fallbackText: `${item.name}: ${item.qtySold} sold • ${formatCurrency(
        item.grossRevenue,
        currencySymbol
      )}`,
    });
  };

  return (
    <Animated.ScrollView
      style={[styles.scroll, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      onScroll={handleScroll}
      scrollEventThrottle={16}
    >
      {/* Hero Glass Banner */}
      <GlassCard dark style={styles.heroCard}>
        <View style={[styles.heroTop, !isTablet && styles.heroTopCompact]}>
          <View style={styles.heroIntro}>
            <View style={styles.heroBadgeRow}>
              <View
                style={[
                  styles.modePill,
                  storageMode === 'supabase' ? styles.modeCloud : styles.modeLocal,
                ]}
              >
                <View
                  style={[
                    styles.dot,
                    { backgroundColor: storageMode === 'supabase' ? '#34D399' : '#FBBF24' },
                  ]}
                />
                <Text style={styles.modeText} numberOfLines={1}>
                  {storageMode === 'supabase' ? 'Cloud Synced' : 'Offline Mode'}
                </Text>
              </View>
            </View>
            <Text style={styles.heroTitle}>{storeName} Command Center</Text>
            <Text style={styles.heroSub}>
              Live overview of sales, margins, inventory health, and supplier restocks
            </Text>
          </View>

          <View style={[styles.heroActions, !isTablet && styles.heroActionsCompact]}>
            <View style={!isTablet && styles.heroActionCellCompact}>
              <TactilePressable
                style={[styles.heroBtnPrimary, !isTablet && styles.heroBtnCompact]}
                onPress={() => onNavigateSection('bulk_restock')}
              >
                <Ionicons name="layers-outline" size={16} color="#0F172A" />
                <Text style={styles.heroBtnPrimaryText} numberOfLines={1}>
                  Bulk Restock
                </Text>
              </TactilePressable>
            </View>
            <View style={!isTablet && styles.heroActionCellCompact}>
              <TactilePressable
                style={[styles.heroBtnGhost, !isTablet && styles.heroBtnCompact]}
                onPress={() => navigation.navigate('ProductForm')}
              >
                <Ionicons name="add-circle-outline" size={16} color="#FFFFFF" />
                <Text style={styles.heroBtnGhostText} numberOfLines={1}>
                  Add Product
                </Text>
              </TactilePressable>
            </View>
          </View>
        </View>
      </GlassCard>

      {/* KPI Glass Grid */}
      <View style={[styles.kpiGrid, isTablet && styles.kpiGridWide]}>
        <GlassCard style={[styles.kpiCard, isTablet && styles.kpiCardWide]}>
          <View style={styles.kpiHeader}>
            <Text style={[styles.kpiLabel, { color: colors.secondaryText }]}>Today's Revenue</Text>
            <View style={[styles.kpiIcon, { backgroundColor: '#CCFBF1' }]}>
              <Ionicons name="cash-outline" size={18} color="#0F766E" />
            </View>
          </View>
          <Text style={[styles.kpiValue, { color: colors.text }]}>
            {formatCurrency(todayReport.kpis.revenue, currencySymbol)}
          </Text>
          <Text style={[styles.kpiSub, { color: colors.secondaryText }]}>
            All-time: {formatCurrency(allSalesReport.kpis.revenue, currencySymbol)} (
            {allSalesReport.kpis.receiptsCount} receipts)
          </Text>
        </GlassCard>

        <GlassCard style={[styles.kpiCard, isTablet && styles.kpiCardWide]}>
          <View style={styles.kpiHeader}>
            <Text style={[styles.kpiLabel, { color: colors.secondaryText }]}>Est. Gross Profit</Text>
            <View style={[styles.kpiIcon, { backgroundColor: '#DCFCE7' }]}>
              <Ionicons name="trending-up-outline" size={18} color="#15803D" />
            </View>
          </View>
          <Text style={[styles.kpiValue, { color: mode === 'dark' ? '#4ADE80' : '#15803D' }]}>
            {formatCurrency(allSalesReport.kpis.estimatedProfit, currencySymbol)}
          </Text>
          <Text style={[styles.kpiSub, { color: colors.secondaryText }]}>
            Margin: {allSalesReport.kpis.profitMarginPct}% • Avg basket{' '}
            {formatCurrency(allSalesReport.kpis.avgOrderValue, currencySymbol)}
          </Text>
        </GlassCard>

        <GlassCard style={[styles.kpiCard, isTablet && styles.kpiCardWide]}>
          <View style={styles.kpiHeader}>
            <Text style={[styles.kpiLabel, { color: colors.secondaryText }]}>Inventory Retail Value</Text>
            <View style={[styles.kpiIcon, { backgroundColor: '#E0F2FE' }]}>
              <Ionicons name="cube-outline" size={18} color="#0369A1" />
            </View>
          </View>
          <Text style={[styles.kpiValue, { color: colors.text }]}>
            {formatCurrency(invReport.summary.totalRetailValue, currencySymbol)}
          </Text>
          <Text style={[styles.kpiSub, { color: colors.secondaryText }]}>
            Cost: {formatCurrency(invReport.summary.totalCostValue, currencySymbol)} •{' '}
            {invReport.summary.totalUnits} units
          </Text>
        </GlassCard>

        <GlassCard style={[styles.kpiCard, isTablet && styles.kpiCardWide]}>
          <View style={styles.kpiHeader}>
            <Text style={[styles.kpiLabel, { color: colors.secondaryText }]}>Stock Alerts & Suppliers</Text>
            <View style={[styles.kpiIcon, { backgroundColor: '#FEF3C7' }]}>
              <Ionicons name="warning-outline" size={18} color="#B45309" />
            </View>
          </View>
          <Text style={[styles.kpiValue, { color: mode === 'dark' ? '#FBBF24' : '#B45309' }]}>
            {invReport.summary.lowStockCount + invReport.summary.outOfStockCount} Alerts
          </Text>
          <Text style={[styles.kpiSub, { color: colors.secondaryText }]}>
            {invReport.summary.outOfStockCount} out • {invReport.summary.lowStockCount} low •{' '}
            {suppliers.length} suppliers
          </Text>
        </GlassCard>
      </View>

      {/* Middle Analytics Row */}
      <ScrollReveal scrollY={scrollY}>
      <View style={[styles.twoColRow, isTablet && styles.twoColRowWide]}>
        <GlassCard style={isTablet ? { flex: 1.4 } : undefined}>
          <View style={styles.sectionHeader}>
            <View style={styles.sectionHeaderCopy}>
              <Text style={[styles.sectionTitle, { color: colors.text }]} numberOfLines={2}>
                7-Day Sales Revenue
              </Text>
              <Text style={[styles.sectionSub, { color: colors.secondaryText }]} numberOfLines={2}>
                Daily gross sales trend
              </Text>
            </View>
            <TactilePressable style={styles.sectionLink} onPress={() => onNavigateSection('sales_report')}>
              <Text style={[styles.linkText, { color: colors.primary }]} numberOfLines={1}>
                Full Report →
              </Text>
            </TactilePressable>
          </View>

          <View style={styles.chartWrap}>
            {allSalesReport.dailySeries.map((day) => {
              const barPct = Math.max(8, Math.round((day.total / maxDailyTotal) * 100));
              const chartKey = `sales-${day.dateKey}`;
              const active = activeChartKey === chartKey;
              return (
                <Pressable
                  key={day.dateKey}
                  style={[styles.barCol, active && styles.barColActive]}
                  onHoverIn={() => setActiveChartKey(chartKey)}
                  onHoverOut={() => setActiveChartKey(null)}
                  onFocus={() => setActiveChartKey(chartKey)}
                  onBlur={() => setActiveChartKey(null)}
                  onPress={() => setActiveChartKey(active ? null : chartKey)}
                  accessibilityLabel={`${day.label} sales: ${formatCurrency(
                    day.total,
                    currencySymbol
                  )}`}
                  accessibilityHint="Show chart details."
                >
                  {active && (
                    <View pointerEvents="none" style={styles.chartTooltip}>
                      <Text style={styles.chartTooltipTitle}>{day.label}</Text>
                      <Text style={styles.chartTooltipValue}>
                        {formatCurrency(day.total, currencySymbol)}
                      </Text>
                    </View>
                  )}
                  <Text
                    style={[
                      styles.barAmount,
                      { color: colors.secondaryText },
                      compactChart && styles.barAmountCompact,
                    ]}
                    numberOfLines={1}
                    accessibilityLabel={formatCurrency(day.total, currencySymbol)}
                  >
                    {day.total > 0
                      ? formatChartCurrency(day.total, currencySymbol, compactChart)
                      : '—'}
                  </Text>
                  <View style={styles.barTrack}>
                    <AnimatedChartFill
                      orientation="vertical"
                      progress={day.total > 0 ? barPct / 100 : 0.06}
                      style={[
                        styles.barFill,
                        {
                          backgroundColor: day.total > 0 ? (active ? '#14B8A6' : '#0F766E') : '#CBD5E1',
                          opacity: active ? 1 : 0.9,
                        },
                      ]}
                    />
                  </View>
                  <Text style={[styles.barLabel, { color: colors.secondaryText }]}>{day.label}</Text>
                </Pressable>
              );
            })}
          </View>
        </GlassCard>

        <GlassCard style={isTablet ? { flex: 1 } : undefined}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Payment Mix</Text>
          <Text style={[styles.sectionSub, { color: colors.secondaryText }]}>Breakdown across completed receipts</Text>

          <View style={{ marginTop: 14, gap: 12 }}>
            {paymentRows.map((p) => {
              const chartKey = `payment-${p.method}`;
              const active = activeChartKey === chartKey;
              return (
                <Pressable
                  key={p.method}
                  style={[
                    styles.payChartRow,
                    active && { backgroundColor: colors.mutedSurface },
                  ]}
                  onHoverIn={() => setActiveChartKey(chartKey)}
                  onHoverOut={() => setActiveChartKey(null)}
                  onFocus={() => setActiveChartKey(chartKey)}
                  onBlur={() => setActiveChartKey(null)}
                  onPress={() => setActiveChartKey(active ? null : chartKey)}
                  accessibilityLabel={`${getPaymentMethodLabel(p.method)}: ${formatCurrency(
                    p.total,
                    currencySymbol
                  )}, ${p.pct}%`}
                  accessibilityHint="Show payment chart details."
                >
                  {active && (
                    <View pointerEvents="none" style={styles.paymentTooltip}>
                      <Text style={styles.chartTooltipTitle}>
                        {getPaymentMethodLabel(p.method)}
                      </Text>
                      <Text style={styles.chartTooltipValue}>
                        {formatCurrency(p.total, currencySymbol)} · {p.pct}%
                      </Text>
                    </View>
                  )}
                  <View style={styles.payRowTop}>
                    <Text style={[styles.payMethod, { color: colors.text }]}>
                      {getPaymentMethodLabel(p.method)} ({p.count})
                    </Text>
                    <Text style={[styles.payTotal, { color: colors.secondaryText }]}>
                      {formatCurrency(p.total, currencySymbol)} ({p.pct}%)
                    </Text>
                  </View>
                  <View style={styles.progressTrack}>
                    <AnimatedChartFill
                      style={[
                        styles.progressFill,
                        { backgroundColor: paymentColor(p.method) },
                        { opacity: active ? 1 : 0.9 },
                      ]}
                      progress={p.pct / 100}
                    />
                  </View>
                </Pressable>
              );
            })}
          </View>
        </GlassCard>
      </View>
      </ScrollReveal>

      {/* Bottom Row: Top Sold Products + Low Stock Alerts */}
      <ScrollReveal scrollY={scrollY}>
      <View style={[styles.twoColRow, isTablet && styles.twoColRowWide]}>
        <GlassCard style={isTablet ? { flex: 1 } : undefined}>
          <View style={styles.sectionHeader}>
            <View style={styles.sectionHeaderCopy}>
              <Text style={[styles.sectionTitle, { color: colors.text }]} numberOfLines={2}>
                Top Sold Products
              </Text>
              <Text style={[styles.sectionSub, { color: colors.secondaryText }]} numberOfLines={2}>
                Tap print to export individual product sheet
              </Text>
            </View>
            <TactilePressable style={styles.sectionLink} onPress={() => onNavigateSection('sales_report')}>
              <Text style={[styles.linkText, { color: colors.primary }]} numberOfLines={1}>
                All Sold →
              </Text>
            </TactilePressable>
          </View>

          {allSalesReport.soldProducts.length === 0 ? (
            <Text style={[styles.emptyNote, { color: colors.secondaryText }]}>No sales recorded yet. Complete a sale in POS.</Text>
          ) : (
            allSalesReport.soldProducts.slice(0, 5).map((item) => (
              <View key={item.productId} style={styles.listRow}>
                <View style={styles.listCopy}>
                  <Text style={[styles.rowTitle, { color: colors.text }]} numberOfLines={1}>
                    {item.name}
                  </Text>
                  <Text style={[styles.rowSub, { color: colors.secondaryText }]} numberOfLines={2}>
                    {item.qtySold} sold • Profit{' '}
                    {formatCurrency(item.estProfit, currencySymbol)}
                  </Text>
                </View>
                <Text style={[styles.rowAmount, { color: colors.primary }]} numberOfLines={1}>
                  {formatCurrency(item.grossRevenue, currencySymbol)}
                </Text>
                <TactilePressable
                  style={styles.printMiniBtn}
                  onPress={() => handlePrintTopProduct(item)}
                >
                  <Ionicons name="print-outline" size={16} color="#0F766E" />
                </TactilePressable>
              </View>
            ))
          )}
        </GlassCard>

        <GlassCard style={isTablet ? { flex: 1 } : undefined}>
          <View style={styles.sectionHeader}>
            <View style={styles.sectionHeaderCopy}>
              <Text style={[styles.sectionTitle, { color: colors.text }]} numberOfLines={2}>
                Low-Stock Restock Queue
              </Text>
              <Text style={[styles.sectionSub, { color: colors.secondaryText }]} numberOfLines={2}>
                Items at or below reorder threshold
              </Text>
            </View>
            <TactilePressable style={styles.sectionLink} onPress={() => onNavigateSection('bulk_restock')}>
              <Text style={[styles.linkText, { color: colors.primary }]} numberOfLines={1}>
                Bulk Restock →
              </Text>
            </TactilePressable>
          </View>

          {urgentLowStock.length === 0 ? (
            <Text style={[styles.emptyNote, { color: colors.secondaryText }]}>All inventory items are well stocked.</Text>
          ) : (
            urgentLowStock.map((p) => {
              const st = getStockStatus(p);
              return (
                <View key={p.id} style={styles.listRow}>
                  <View style={styles.listCopy}>
                    <Text style={[styles.rowTitle, { color: colors.text }]} numberOfLines={1}>
                      {p.name}
                    </Text>
                    <Text style={[styles.rowSub, { color: colors.secondaryText }]} numberOfLines={2}>
                      SKU: {p.sku} • Threshold: {p.lowStockThreshold}
                    </Text>
                  </View>
                  <View style={[styles.statusPill, { backgroundColor: st.bg }]}>
                    <Text style={[styles.statusText, { color: st.color }]}>
                      {p.countInStock} left
                    </Text>
                  </View>
                </View>
              );
            })
          )}
        </GlassCard>
      </View>
      </ScrollReveal>
    </Animated.ScrollView>
  );
};

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { padding: 14, gap: 14, paddingBottom: 32 },
  heroCard: { padding: 18 },
  heroTop: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 14,
  },
  heroTopCompact: { flexDirection: 'column', alignItems: 'stretch' },
  heroIntro: { flex: 1, minWidth: 0 },
  heroBadgeRow: { width: '100%', flexDirection: 'row', marginBottom: 8 },
  modePill: {
    width: '100%',
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
  },
  modeCloud: { backgroundColor: 'rgba(16, 185, 129, 0.18)' },
  modeLocal: { backgroundColor: 'rgba(251, 191, 36, 0.18)' },
  dot: { width: 8, height: 8, borderRadius: 4 },
  modeText: { flex: 1, minWidth: 0, color: '#F8FAFC', fontSize: 11, fontWeight: '700' },
  heroTitle: { fontSize: 22, fontWeight: '800', color: '#FFFFFF' },
  heroSub: { fontSize: 13, color: '#CBD5E1', marginTop: 4 },
  heroActions: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  heroActionsCompact: { width: '100%' },
  heroActionCellCompact: { flexGrow: 1, flexBasis: 140, minWidth: 140 },
  heroBtnPrimary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#5EEAD4',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
  },
  heroBtnCompact: {
    width: '100%',
    minHeight: 48,
    justifyContent: 'center',
  },
  heroBtnPrimaryText: { fontWeight: '800', color: '#0F172A', fontSize: 13 },
  heroBtnGhost: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
  },
  heroBtnGhostText: { fontWeight: '700', color: '#FFFFFF', fontSize: 13 },
  kpiGrid: { gap: 12 },
  kpiGridWide: { flexDirection: 'row', flexWrap: 'wrap' },
  kpiCard: { minWidth: 210 },
  kpiCardWide: { flex: 1 },
  kpiHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  kpiLabel: { fontSize: 12, fontWeight: '700', color: '#475569' },
  kpiIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kpiValue: { fontSize: 24, fontWeight: '800', color: '#0F172A', marginTop: 8 },
  kpiSub: { fontSize: 12, color: '#64748B', marginTop: 4 },
  twoColRow: { gap: 14 },
  twoColRowWide: { flexDirection: 'row' },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
    marginBottom: 10,
  },
  sectionHeaderCopy: { flex: 1, minWidth: 0 },
  sectionLink: { flexShrink: 0, minHeight: 40, justifyContent: 'center' },
  sectionTitle: { flexShrink: 1, fontSize: 16, fontWeight: '800', color: '#0F172A' },
  sectionSub: { fontSize: 12, color: '#64748B', marginTop: 2 },
  linkText: { fontSize: 12, fontWeight: '700', color: '#0F766E' },
  chartWrap: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: 156,
    paddingTop: 12,
    gap: 8,
  },
  barCol: {
    position: 'relative',
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    height: '100%',
  },
  barColActive: { zIndex: 2 },
  chartTooltip: {
    position: 'absolute',
    top: 0,
    zIndex: 3,
    minWidth: 96,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#0F172A',
    alignItems: 'center',
  },
  chartTooltipTitle: { color: '#CBD5E1', fontSize: 10, fontWeight: '700' },
  chartTooltipValue: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  barAmount: { fontSize: 10, color: '#475569', fontWeight: '700', marginBottom: 4 },
  barAmountCompact: { fontSize: 8 },
  barTrack: {
    flex: 1,
    width: '68%',
    maxWidth: 34,
    backgroundColor: 'rgba(203, 213, 225, 0.45)',
    borderRadius: 10,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  barFill: { width: '100%', height: '100%', borderRadius: 10 },
  barLabel: { fontSize: 11, color: '#475569', fontWeight: '600', marginTop: 6 },
  payRowTop: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 5 },
  payChartRow: { position: 'relative', borderRadius: 8, padding: 3 },
  payChartRowActive: { backgroundColor: '#F1F5F9' },
  paymentTooltip: {
    position: 'absolute',
    top: -34,
    right: 4,
    zIndex: 3,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#0F172A',
    alignItems: 'flex-end',
  },
  payMethod: { flex: 1, minWidth: 0, fontSize: 13, fontWeight: '700', color: '#1E293B' },
  payTotal: { flexShrink: 0, marginLeft: 8, fontSize: 12, fontWeight: '700', color: '#475569', textAlign: 'right' },
  progressTrack: {
    height: 8,
    borderRadius: 6,
    backgroundColor: 'rgba(203, 213, 225, 0.5)',
    overflow: 'hidden',
  },
  progressFill: { height: '100%', width: '100%', borderRadius: 6 },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 9,
    borderTopWidth: 1,
    borderTopColor: 'rgba(226, 232, 240, 0.7)',
  },
  listCopy: { flex: 1, minWidth: 0 },
  rowTitle: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
  rowSub: { fontSize: 12, color: '#64748B', marginTop: 2 },
  rowAmount: { flexShrink: 0, minWidth: 70, textAlign: 'right', fontSize: 14, fontWeight: '800', color: '#0F766E' },
  printMiniBtn: {
    width: 40,
    height: 40,
    borderRadius: 8,
    backgroundColor: '#CCFBF1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  statusText: { fontSize: 11, fontWeight: '700' },
  emptyNote: { color: '#64748B', fontSize: 13, paddingVertical: 16 },
});

const formatChartCurrency = (value, currencySymbol, compact) => {
  if (!compact) return formatCurrency(value, currencySymbol);
  if (value >= 1000) return `${currencySymbol}${(value / 1000).toFixed(1)}k`;
  return `${currencySymbol}${Math.round(value)}`;
};

const paymentColor = (method) =>
  method === 'Cash' ? '#0F766E' : method === 'Card' ? '#2563EB' : '#7C3AED';

export default AdminDashboard;
