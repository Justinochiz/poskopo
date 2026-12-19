import React, { useCallback, useState } from 'react';
import {
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useDispatch, useSelector } from 'react-redux';
import { useFocusEffect } from '@react-navigation/native';

import AdminDashboard from './AdminDashboard';
import Products from './Products';
import BulkRestockView from './BulkRestockView';
import SuppliersView from './SuppliersView';
import SalesReportView from './SalesReportView';
import InventoryReportView from './InventoryReportView';
import HistoryLogsView from './HistoryLogsView';
import StoreLedgersView from './StoreLedgersView';
import ProductContainer from '../Product/ProductContainer';
import { getStockStatus } from '../../utils/posCalculations';
import { bootstrapPOS } from '../../Redux/Actions/posActions';
import TactilePressable from '../../Shared/TactilePressable';
import { useAppTheme } from '../../Context/Store/AppTheme';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: 'speedometer-outline' },
  { id: 'inventory', label: 'Inventory', icon: 'cube-outline' },
  { id: 'bulk_restock', label: 'Bulk Restock', icon: 'layers-outline' },
  { id: 'suppliers', label: 'Suppliers', icon: 'business-outline' },
  { id: 'sales_report', label: 'Sales Report', icon: 'bar-chart-outline' },
  { id: 'inventory_reports', label: 'Inventory Reports', icon: 'clipboard-outline' },
  { id: 'history_logs', label: 'History Logs', icon: 'time-outline' },
  { id: 'store_ledgers', label: 'Credit & Cash Drawer', icon: 'wallet-outline' },
  { id: 'catalog', label: 'Product Catalog', icon: 'grid-outline' },
];

const AdminConsole = () => {
  const { width } = useWindowDimensions();
  const { colors, mode } = useAppTheme();
  const dispatch = useDispatch();
  const isWide = width >= 820;
  const drawerWidth = Math.min(width * 0.88, 320);

  const { products, historyLogs, settings } = useSelector((state) => state.pos);
  const [activeSection, setActiveSection] = useState('dashboard');
  const [sidebarVisible, setSidebarVisible] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [restockSupplierId, setRestockSupplierId] = useState('');

  useFocusEffect(
    useCallback(() => {
      dispatch(bootstrapPOS());
    }, [dispatch])
  );

  const lowStockCount = products.filter((p) => {
    const tone = getStockStatus(p).tone;
    return tone === 'low' || tone === 'out';
  }).length;

  const selectSection = (id) => {
    setActiveSection(id);
    setMobileMenuOpen(false);
  };

  const handleToggleSidebar = () => {
    if (isWide) {
      setSidebarVisible((prev) => !prev);
    } else {
      setMobileMenuOpen((prev) => !prev);
    }
  };

  const handleStartRestockForSupplier = (supplierId) => {
    setRestockSupplierId(supplierId);
    setActiveSection('bulk_restock');
  };

  const renderBadge = (id) => {
    if (id === 'bulk_restock' && lowStockCount > 0) return String(lowStockCount);
    if (id === 'history_logs' && historyLogs.length > 0) {
      return historyLogs.length > 99 ? '99+' : String(historyLogs.length);
    }
    return null;
  };

  const renderSidebarContent = () => (
    <View style={styles.sidebarInner}>
      <View style={[styles.sidebarBrand, { borderBottomColor: colors.border }]}>
        <View style={[styles.brandIcon, { backgroundColor: colors.mutedSurface }]}>
          <Ionicons name="shield-checkmark-outline" size={20} color="#0F766E" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.brandTitle, { color: colors.text }]} numberOfLines={1}>
            {settings?.storeName || 'JAYs POS'}
          </Text>
          <Text style={[styles.brandSub, { color: colors.secondaryText }]}>Admin Menu</Text>
        </View>
        <TactilePressable
          style={[styles.hideBtn, { backgroundColor: colors.mutedSurface }]}
          onPress={() => (isWide ? setSidebarVisible(false) : setMobileMenuOpen(false))}
        >
          <Ionicons name="chevron-back" size={18} color={colors.secondaryText} />
        </TactilePressable>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        {NAV_ITEMS.map((item) => {
          const active = activeSection === item.id;
          const badge = renderBadge(item.id);
          return (
            <TactilePressable
              key={item.id}
              style={[
                styles.navItem,
                { backgroundColor: active ? colors.primary : 'transparent' },
              ]}
              onPress={() => selectSection(item.id)}
            >
              <Ionicons
                name={item.icon}
                size={19}
                color={active ? colors.primaryText : colors.text}
              />
              <Text style={[styles.navLabel, { color: active ? colors.primaryText : colors.text }]}>
                {item.label}
              </Text>
              {badge && (
                <View style={[styles.badge, active && styles.badgeActive]}>
                  <Text style={[styles.badgeText, active && styles.badgeTextActive]}>
                    {badge}
                  </Text>
                </View>
              )}
            </TactilePressable>
          );
        })}
      </ScrollView>
    </View>
  );

  const renderActiveSection = () => {
    switch (activeSection) {
      case 'dashboard':
        return <AdminDashboard onNavigateSection={selectSection} />;
      case 'inventory':
        return <Products />;
      case 'bulk_restock':
        return <BulkRestockView initialSupplierId={restockSupplierId} />;
      case 'suppliers':
        return (
          <SuppliersView onStartRestockForSupplier={handleStartRestockForSupplier} />
        );
      case 'sales_report':
        return <SalesReportView />;
      case 'inventory_reports':
        return (
          <InventoryReportView
            onNavigateBulkRestock={() => selectSection('bulk_restock')}
          />
        );
      case 'history_logs':
        return <HistoryLogsView />;
      case 'store_ledgers':
        return <StoreLedgersView />;
      case 'catalog':
        return <ProductContainer />;
      default:
        return <AdminDashboard onNavigateSection={selectSection} />;
    }
  };

  const activeTitle =
    NAV_ITEMS.find((n) => n.id === activeSection)?.label || 'Dashboard';

  return (
    <View style={[styles.canvas, { backgroundColor: colors.background }]}>
      {/* Soft ambient blobs for modern glassmorphism */}
      <View pointerEvents="none" style={[styles.blobTopRight, mode === 'dark' && styles.darkBlob]} />
      <View pointerEvents="none" style={[styles.blobBottomLeft, mode === 'dark' && styles.darkBlob]} />

      <View style={styles.layout}>
        {isWide && sidebarVisible && (
          <View
            style={[
              styles.sidebar,
              { backgroundColor: colors.surface, borderColor: colors.border },
              Platform.OS === 'web' && styles.webGlass,
            ]}
          >
            {renderSidebarContent()}
          </View>
        )}

        <View style={styles.mainPane}>
          {/* Always-accessible 3-line (≡) Sidebar Toggle Top Bar */}
          <View
            style={[
              styles.topActionBar,
              { backgroundColor: colors.surface, borderColor: colors.border },
              Platform.OS === 'web' && styles.webGlass,
            ]}
          >
            <TactilePressable
              accessibilityLabel="Toggle admin sidebar"
              style={[styles.hamburgerBtn, { backgroundColor: colors.mutedSurface, borderColor: colors.border }]}
              onPress={handleToggleSidebar}
            >
              <View style={styles.threeLines}>
                <View style={styles.line} />
                <View style={styles.line} />
                <View style={styles.line} />
              </View>
            </TactilePressable>
            <Text style={[styles.activeSectionTitle, { color: colors.text }]} numberOfLines={1}>
              {activeTitle}
            </Text>
            {lowStockCount > 0 && activeSection !== 'bulk_restock' && width >= 520 && (
              <TactilePressable
                style={styles.quickLowPill}
                onPress={() => selectSection('bulk_restock')}
              >
                <Ionicons name="warning-outline" size={14} color="#B45309" />
                <Text style={styles.quickLowText} numberOfLines={1}>
                  {lowStockCount} Low Stock
                </Text>
              </TactilePressable>
            )}
          </View>

          <View style={{ flex: 1 }}>{renderActiveSection()}</View>
        </View>
      </View>

      {/* Mobile slide-over Glass Sidebar Drawer */}
      <Modal
        visible={mobileMenuOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setMobileMenuOpen(false)}
      >
        <View style={styles.drawerBackdrop}>
          <View
            style={[
              styles.drawerPanel,
              { width: drawerWidth },
              { backgroundColor: colors.surface },
              Platform.OS === 'web' && styles.webGlass,
            ]}
          >
            {renderSidebarContent()}
          </View>
          <TouchableOpacity
            style={{ flex: 1 }}
            onPress={() => setMobileMenuOpen(false)}
          />
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  canvas: {
    flex: 1,
    backgroundColor: '#E8F1F8',
    position: 'relative',
    overflow: 'hidden',
  },
  blobTopRight: {
    position: 'absolute',
    top: -90,
    right: -80,
    width: 320,
    height: 320,
    borderRadius: 160,
    backgroundColor: 'rgba(20, 184, 166, 0.22)',
  },
  blobBottomLeft: {
    position: 'absolute',
    bottom: -100,
    left: -60,
    width: 340,
    height: 340,
    borderRadius: 170,
    backgroundColor: 'rgba(59, 130, 246, 0.16)',
  },
  darkBlob: { opacity: 0.18 },
  layout: { flex: 1, flexDirection: 'row' },
  sidebar: {
    width: 244,
    margin: 12,
    marginRight: 0,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.74)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.92)',
    padding: 14,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 20,
    elevation: 4,
  },
  webGlass: {
    backdropFilter: 'blur(18px)',
    WebkitBackdropFilter: 'blur(18px)',
  },
  sidebarInner: { flex: 1 },
  sidebarBrand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingBottom: 14,
    marginBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(203, 213, 225, 0.6)',
  },
  brandIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#CCFBF1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
  brandSub: { fontSize: 11, fontWeight: '600', color: '#64748B' },
  hideBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: 'rgba(241, 245, 249, 0.9)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  navItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: 12,
  },
  navItemActive: {
    backgroundColor: '#0F766E',
  },
  navLabel: { flex: 1, fontSize: 13, fontWeight: '700', color: '#334155' },
  navLabelActive: { color: '#FFFFFF' },
  badge: {
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 10,
  },
  badgeActive: { backgroundColor: 'rgba(255,255,255,0.22)' },
  badgeText: { fontSize: 10, fontWeight: '800', color: '#B45309' },
  badgeTextActive: { color: '#FFFFFF' },
  mainPane: { flex: 1 },
  topActionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginHorizontal: 12,
    marginTop: 10,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.72)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.92)',
  },
  hamburgerBtn: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  threeLines: {
    width: 18,
    gap: 4,
  },
  line: {
    height: 2.2,
    width: '100%',
    borderRadius: 2,
    backgroundColor: '#0F172A',
  },
  activeSectionTitle: {
    flex: 1,
    minWidth: 0,
    flexShrink: 1,
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  quickLowPill: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 44,
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
  },
  quickLowText: { flexShrink: 0, fontSize: 11, fontWeight: '700', color: '#B45309' },
  drawerBackdrop: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
  },
  drawerPanel: {
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    padding: 16,
    paddingTop: 42,
  },
});

export default AdminConsole;
