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

import GlassCard from '../../Shared/GlassCard';
import { formatCurrency } from '../../utils/posCalculations';
import { toCsvString } from '../../utils/posAnalytics';
import { exportCsvFile } from '../../utils/printHelper';
import TactilePressable from '../../Shared/TactilePressable';

const TouchableOpacity = TactilePressable;
const TYPE_FILTERS = [
  { id: 'all', label: 'All Logs' },
  { id: 'sale', label: 'Sales' },
  { id: 'bulk_restock', label: 'Bulk Restock' },
  { id: 'restock', label: 'Restock' },
  { id: 'product', label: 'Products' },
  { id: 'supplier', label: 'Suppliers' },
];

const BADGE_STYLES = {
  sale: { label: 'SALE', bg: '#DCFCE7', color: '#15803D', icon: 'receipt-outline' },
  bulk_restock: { label: 'BULK PO', bg: '#EDE9FE', color: '#6D28D9', icon: 'layers-outline' },
  restock: { label: 'RESTOCK', bg: '#CCFBF1', color: '#0F766E', icon: 'add-circle-outline' },
  product_create: { label: 'NEW SKU', bg: '#E0F2FE', color: '#0369A1', icon: 'cube-outline' },
  product_update: { label: 'EDIT SKU', bg: '#FEF3C7', color: '#B45309', icon: 'create-outline' },
  product_delete: { label: 'DEL SKU', bg: '#FEE2E2', color: '#DC2626', icon: 'trash-outline' },
  supplier_save: { label: 'SUPPLIER', bg: '#E0E7FF', color: '#4338CA', icon: 'business-outline' },
  supplier_delete: { label: 'SUPPLIER', bg: '#FEE2E2', color: '#DC2626', icon: 'business-outline' },
};

const HistoryLogsView = () => {
  const { historyLogs, settings } = useSelector((state) => state.pos);
  const currencySymbol = settings?.currencySymbol || '₱';

  const [typeFilter, setTypeFilter] = useState('all');
  const [query, setQuery] = useState('');

  const filtered = historyLogs.filter((log) => {
    if (typeFilter !== 'all') {
      if (typeFilter === 'product' && !log.actionType?.startsWith('product')) return false;
      if (typeFilter === 'supplier' && !log.actionType?.startsWith('supplier')) return false;
      if (
        typeFilter !== 'product' &&
        typeFilter !== 'supplier' &&
        log.actionType !== typeFilter
      ) {
        return false;
      }
    }

    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      log.title?.toLowerCase().includes(q) ||
      log.details?.toLowerCase().includes(q) ||
      log.referenceId?.toLowerCase().includes(q) ||
      log.actor?.toLowerCase().includes(q)
    );
  });

  const handleExportCsv = async () => {
    const csv = toCsvString(
      ['Timestamp', 'Type', 'Reference', 'Actor', 'Title', 'Details', 'Units Delta', 'Amount'],
      filtered.map((l) => [
        l.createdAt,
        l.actionType,
        l.referenceId,
        l.actor,
        l.title,
        l.details,
        l.unitsDelta,
        l.amount,
      ])
    );
    await exportCsvFile({
      filename: 'pos-history-logs.csv',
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
            <Text style={styles.title}>History & Audit Logs</Text>
            <Text style={styles.sub}>
              Full activity timeline of sales, bulk restocks, product edits, and suppliers
            </Text>
          </View>
          <TouchableOpacity style={styles.csvBtn} onPress={handleExportCsv}>
            <Ionicons name="download-outline" size={16} color="#0F766E" />
            <Text style={styles.csvText}>Export CSV</Text>
          </TouchableOpacity>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 12 }}>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {TYPE_FILTERS.map((f) => {
              const active = typeFilter === f.id;
              return (
                <TouchableOpacity
                  key={f.id}
                  style={[styles.chip, active && styles.chipActive]}
                  onPress={() => setTypeFilter(f.id)}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>
                    {f.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </ScrollView>

        <View style={styles.searchWrap}>
          <Ionicons name="search-outline" size={18} color="#64748B" />
          <TextInput
            style={styles.searchInput}
            value={query}
            onChangeText={setQuery}
            placeholder="Search reference #, product, supplier, or actor..."
            placeholderTextColor="#94A3B8"
          />
        </View>
      </GlassCard>

      {filtered.length === 0 ? (
        <GlassCard>
          <View style={styles.emptyBox}>
            <Ionicons name="time-outline" size={40} color="#94A3B8" />
            <Text style={styles.emptyTitle}>No history logs recorded yet</Text>
            <Text style={styles.emptySub}>
              Sales, bulk restocks, product edits, and supplier changes will appear here automatically.
            </Text>
          </View>
        </GlassCard>
      ) : (
        filtered.map((log) => {
          const badge = BADGE_STYLES[log.actionType] || {
            label: 'EVENT',
            bg: '#F1F5F9',
            color: '#475569',
            icon: 'ellipse-outline',
          };
          return (
            <GlassCard key={log.id} style={styles.logCard}>
              <View style={styles.logTop}>
                <View style={[styles.typeBadge, { backgroundColor: badge.bg }]}>
                  <Ionicons name={badge.icon} size={13} color={badge.color} />
                  <Text style={[styles.typeText, { color: badge.color }]}>{badge.label}</Text>
                </View>
                <Text style={styles.timeText}>
                  {new Date(log.createdAt).toLocaleString()}
                </Text>
              </View>

              <Text style={styles.logTitle}>{log.title}</Text>
              {!!log.details && <Text style={styles.logDetails}>{log.details}</Text>}

              <View style={styles.logFooter}>
                <Text style={styles.metaText}>
                  By: {log.actor || 'Admin'}
                  {log.referenceId ? ` • Ref: ${log.referenceId}` : ''}
                </Text>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  {log.unitsDelta !== 0 && (
                    <Text
                      style={[
                        styles.deltaText,
                        { color: log.unitsDelta > 0 ? '#059669' : '#D97706' },
                      ]}
                    >
                      {log.unitsDelta > 0 ? `+${log.unitsDelta}` : log.unitsDelta} units
                    </Text>
                  )}
                  {log.amount > 0 && (
                    <Text style={styles.amountText}>
                      {formatCurrency(log.amount, currencySymbol)}
                    </Text>
                  )}
                </View>
              </View>
            </GlassCard>
          );
        })
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { padding: 14, gap: 10, paddingBottom: 32 },
  headerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  title: { fontSize: 20, fontWeight: '800', color: '#0F172A' },
  sub: { fontSize: 12, color: '#475569', marginTop: 2 },
  csvBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#0F766E',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 12,
  },
  csvText: { color: '#0F766E', fontWeight: '700', fontSize: 13 },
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
  emptyBox: { alignItems: 'center', paddingVertical: 30 },
  emptyTitle: { fontSize: 15, fontWeight: '700', color: '#334155', marginTop: 8 },
  emptySub: { fontSize: 12, color: '#64748B', textAlign: 'center', marginTop: 4 },
  logCard: { padding: 14 },
  logTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  typeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  typeText: { fontSize: 10, fontWeight: '800' },
  timeText: { fontSize: 11, color: '#64748B' },
  logTitle: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
  logDetails: { fontSize: 12, color: '#475569', marginTop: 3 },
  logFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(226, 232, 240, 0.7)',
  },
  metaText: { fontSize: 11, color: '#64748B', fontWeight: '600' },
  deltaText: { fontSize: 12, fontWeight: '800' },
  amountText: { fontSize: 12, fontWeight: '800', color: '#0F172A' },
});

export default HistoryLogsView;
