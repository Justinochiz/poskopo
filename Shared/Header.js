import React, { useContext, useState } from 'react';
import {
  StyleSheet,
  Image,
  View,
  Text,
  Modal,
  TextInput,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useDispatch, useSelector } from 'react-redux';
import Toast from 'react-native-toast-message';
import { resetDemoStore, updatePOSSettings } from '../Redux/Actions/posActions';
import AuthGlobal from '../Context/Store/AuthGlobal';
import { useAppTheme } from '../Context/Store/AppTheme';
import TactilePressable from './TactilePressable';

const Header = () => {
  const { width } = useWindowDimensions();
  const auth = useContext(AuthGlobal);
  const { mode, colors, toggleTheme } = useAppTheme();
  const isAdmin = auth.role === 'admin';
  const dispatch = useDispatch();
  const { products, settings } = useSelector((state) => state.pos);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [storeName, setStoreName] = useState(settings?.storeName || 'JAYs POS');
  const [currency, setCurrency] = useState(settings?.currencySymbol || '₱');
  const [taxRate, setTaxRate] = useState(String(settings?.defaultTaxRate ?? 0));

  const lowStockCount = products.filter(
    (p) => Number(p.countInStock) <= Number(p.lowStockThreshold ?? 5)
  ).length;

  const openSettings = () => {
    setStoreName(settings?.storeName || 'JAYs POS');
    setCurrency(settings?.currencySymbol || '₱');
    setTaxRate(String(settings?.defaultTaxRate ?? 0));
    setSettingsOpen(true);
  };

  const handleSaveSettings = async () => {
    await dispatch(
      updatePOSSettings({
        storeName: storeName.trim() || 'JAYs POS',
        currencySymbol: currency.trim() || '₱',
        defaultTaxRate: Math.max(0, Number(taxRate) || 0),
      })
    );
    setSettingsOpen(false);
    Toast.show({
      topOffset: 55,
      type: 'success',
      text1: 'POS Settings Saved',
    });
  };

  const handleResetDemo = async () => {
    await dispatch(resetDemoStore());
    setSettingsOpen(false);
    Toast.show({
      topOffset: 55,
      type: 'info',
      text1: 'Demo inventory & sales reset',
    });
  };

  const handleSignOut = async () => {
    try {
      await auth.signOut();
    } catch (error) {
      Toast.show({
        topOffset: 55,
        type: 'error',
        text1: 'Sign out failed',
        text2: error?.message || 'Please try again.',
      });
    }
  };

  const handleToggleTheme = async () => {
    try {
      await toggleTheme();
    } catch (error) {
      Toast.show({
        topOffset: 55,
        type: 'error',
        text1: 'Unable to save theme',
        text2: error?.message || 'Please try again.',
      });
    }
  };

  return (
    <SafeAreaView
      edges={['top']}
      style={[
        styles.safeArea,
        { backgroundColor: colors.surface, borderBottomColor: colors.border },
      ]}
    >
      <View style={styles.header}>
        <View style={styles.brandRow}>
          <Image
            source={require('../assets/Logo.png')}
            resizeMode="contain"
            style={styles.logo}
          />
          <View style={styles.brandCopy}>
            <Text style={[styles.brandTitle, { color: colors.text }]} numberOfLines={1}>
              {settings?.storeName || 'JAYs POS'}
            </Text>
            <Text style={[styles.brandSub, { color: colors.secondaryText }]} numberOfLines={1}>
              {width < 380
                ? isAdmin
                  ? 'Admin'
                  : 'Cashier'
                : isAdmin
                  ? 'Admin dashboard'
                  : 'Cashier dashboard'}
            </Text>
          </View>
        </View>

        <View style={styles.rightRow}>
          {lowStockCount > 0 && width >= 380 && (
            <View style={styles.alertPill}>
              <Ionicons name="warning-outline" size={14} color="#B45309" />
              <Text style={styles.alertText}>{lowStockCount} Low</Text>
            </View>
          )}
          <TactilePressable
            accessibilityRole="button"
            accessibilityLabel={mode === 'light' ? 'Switch to dark theme' : 'Switch to light theme'}
            hitSlop={4}
            style={[styles.settingsBtn, { backgroundColor: colors.mutedSurface }]}
            onPress={handleToggleTheme}
          >
            <Ionicons
              name={mode === 'dark' ? 'moon-outline' : 'sunny-outline'}
              size={20}
              color={colors.text}
            />
          </TactilePressable>
          {isAdmin && (
            <TactilePressable
              accessibilityLabel="POS settings"
              hitSlop={4}
              style={[styles.settingsBtn, { backgroundColor: colors.mutedSurface }]}
              onPress={openSettings}
            >
              <Ionicons name="settings-outline" size={20} color={colors.text} />
            </TactilePressable>
          )}
          <TactilePressable
            accessibilityLabel="Sign out"
            hitSlop={4}
            style={[styles.settingsBtn, { backgroundColor: colors.mutedSurface }]}
            onPress={handleSignOut}
          >
            <Ionicons name="log-out-outline" size={20} color={colors.text} />
          </TactilePressable>
        </View>
      </View>

      <Modal
        visible={settingsOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setSettingsOpen(false)}
      >
        <View style={styles.backdrop}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>POS Store Settings</Text>
              <TactilePressable onPress={() => setSettingsOpen(false)} hitSlop={8}>
                <Ionicons name="close" size={22} color={colors.secondaryText} />
              </TactilePressable>
            </View>

            <Text style={[styles.label, { color: colors.text }]}>Store Name</Text>
            <TextInput
              style={[styles.input, { backgroundColor: colors.mutedSurface, borderColor: colors.border, color: colors.text }]}
              value={storeName}
              onChangeText={setStoreName}
            />

            <Text style={[styles.label, { color: colors.text }]}>Currency Symbol</Text>
            <View style={styles.currencyRow}>
              {['₱', '$', '€', '£'].map((sym) => (
                <TactilePressable
                  key={sym}
                  style={[
                    styles.symChip,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                    currency === sym && styles.symChipActive,
                  ]}
                  onPress={() => setCurrency(sym)}
                >
                  <Text
                    style={[
                      [styles.symText, { color: colors.text }],
                      currency === sym && styles.symTextActive,
                    ]}
                  >
                    {sym}
                  </Text>
                </TactilePressable>
              ))}
            </View>

            <Text style={[styles.label, { color: colors.text }]}>Default Tax Rate (%)</Text>
            <TextInput
              style={[styles.input, { backgroundColor: colors.mutedSurface, borderColor: colors.border, color: colors.text }]}
              value={taxRate}
              onChangeText={setTaxRate}
              keyboardType="decimal-pad"
            />

            <TactilePressable style={styles.saveBtn} onPress={handleSaveSettings}>
              <Text style={styles.saveText}>Save Settings</Text>
            </TactilePressable>

            <TactilePressable style={styles.resetBtn} onPress={handleResetDemo}>
              <Ionicons name="refresh-outline" size={16} color="#DC2626" />
              <Text style={styles.resetText}>Reset Demo Inventory & Sales</Text>
            </TactilePressable>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  header: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  brandRow: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandCopy: { flex: 1, minWidth: 0 },
  logo: { width: 34, height: 34 },
  brandTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  brandSub: { fontSize: 11, color: '#64748B', fontWeight: '600' },
  rightRow: { flexShrink: 0, flexDirection: 'row', alignItems: 'center', gap: 6 },
  alertPill: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
    minHeight: 44,
    gap: 4,
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 14,
  },
  alertText: { fontSize: 11, fontWeight: '700', color: '#B45309' },
  settingsBtn: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalCard: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 18,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  modalTitle: { fontSize: 18, fontWeight: '700', color: '#111827' },
  label: { fontSize: 12, fontWeight: '600', color: '#4B5563', marginTop: 10, marginBottom: 4 },
  input: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 16,
    backgroundColor: '#F9FAFB',
  },
  currencyRow: { flexDirection: 'row', gap: 8 },
  symChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    backgroundColor: '#FFFFFF',
  },
  symChipActive: { backgroundColor: '#0F766E', borderColor: '#0F766E' },
  symText: { fontWeight: '700', color: '#374151' },
  symTextActive: { color: '#FFFFFF' },
  saveBtn: {
    marginTop: 16,
    backgroundColor: '#0F766E',
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  saveText: { color: '#FFFFFF', fontWeight: '700' },
  resetBtn: {
    marginTop: 10,
    flexDirection: 'row',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#FEF2F2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  resetText: { color: '#DC2626', fontWeight: '700', fontSize: 13 },
});

export default Header;
