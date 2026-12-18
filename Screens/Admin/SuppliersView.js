import React, { useState } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useDispatch, useSelector } from 'react-redux';
import Toast from 'react-native-toast-message';

import GlassCard from '../../Shared/GlassCard';
import { removeSupplier, saveSupplier } from '../../Redux/Actions/posActions';
import { formatCurrency } from '../../utils/posCalculations';
import TactilePressable from '../../Shared/TactilePressable';

const TouchableOpacity = TactilePressable;
const EMPTY_FORM = {
  id: '',
  name: '',
  contactPerson: '',
  phone: '',
  email: '',
  address: '',
  categories: '',
  leadTimeDays: '2',
  notes: '',
};

const SuppliersView = ({ onStartRestockForSupplier }) => {
  const dispatch = useDispatch();
  const { suppliers, settings } = useSelector((state) => state.pos);
  const currencySymbol = settings?.currencySymbol || '₱';

  const [query, setQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const openAdd = () => {
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEdit = (sup) => {
    setForm({
      id: sup.id,
      name: sup.name || '',
      contactPerson: sup.contactPerson || '',
      phone: sup.phone || '',
      email: sup.email || '',
      address: sup.address || '',
      categories: sup.categories || '',
      leadTimeDays: String(sup.leadTimeDays ?? 2),
      notes: sup.notes || '',
    });
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (!form.name.trim()) {
      Toast.show({ topOffset: 55, type: 'error', text1: 'Supplier name is required' });
      return;
    }
    setSaving(true);
    try {
      await dispatch(saveSupplier(form, 'Admin'));
      setModalOpen(false);
      Toast.show({
        topOffset: 55,
        type: 'success',
        text1: form.id ? 'Supplier updated' : 'Supplier added',
      });
    } catch (err) {
      Toast.show({
        topOffset: 55,
        type: 'error',
        text1: err?.message || 'Unable to save supplier',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (sup) => {
    await dispatch(removeSupplier(sup.id, 'Admin'));
    Toast.show({ topOffset: 55, type: 'info', text1: `Removed ${sup.name}` });
  };

  const totalSpent = suppliers.reduce((s, sup) => s + (Number(sup.totalSpent) || 0), 0);
  const totalRestocks = suppliers.reduce((s, sup) => s + (Number(sup.totalRestocks) || 0), 0);

  const filtered = suppliers.filter((s) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      s.name?.toLowerCase().includes(q) ||
      s.contactPerson?.toLowerCase().includes(q) ||
      s.categories?.toLowerCase().includes(q) ||
      s.phone?.toLowerCase().includes(q)
    );
  });

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <GlassCard>
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.title}>Suppliers Directory</Text>
            <Text style={styles.sub}>
              {suppliers.length} suppliers • {totalRestocks} restock batches •{' '}
              {formatCurrency(totalSpent, currencySymbol)} total PO spend
            </Text>
          </View>
          <TouchableOpacity style={styles.addBtn} onPress={openAdd}>
            <Ionicons name="add-circle-outline" size={18} color="#FFFFFF" />
            <Text style={styles.addBtnText}>Add Supplier</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.searchWrap}>
          <Ionicons name="search-outline" size={18} color="#64748B" />
          <TextInput
            style={styles.searchInput}
            value={query}
            onChangeText={setQuery}
            placeholder="Search supplier name, contact, category..."
            placeholderTextColor="#94A3B8"
          />
        </View>
      </GlassCard>

      {filtered.map((sup) => (
        <GlassCard key={sup.id}>
          <View style={styles.cardTop}>
            <View style={{ flex: 1 }}>
              <Text style={styles.supName}>{sup.name}</Text>
              <Text style={styles.supMeta}>
                Contact: {sup.contactPerson || '—'} • Lead time: {sup.leadTimeDays} day(s)
              </Text>
            </View>
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{sup.totalRestocks || 0} POs</Text>
            </View>
          </View>

          <View style={styles.infoGrid}>
            <Text style={styles.infoItem}>Phone: {sup.phone || '—'}</Text>
            <Text style={styles.infoItem}>Email: {sup.email || '—'}</Text>
            <Text style={styles.infoItem}>Address: {sup.address || '—'}</Text>
            <Text style={styles.infoItem}>Categories: {sup.categories || 'General'}</Text>
            <Text style={styles.infoItem}>
              Total PO Spend: {formatCurrency(sup.totalSpent || 0, currencySymbol)}
            </Text>
            {sup.lastRestockedAt && (
              <Text style={styles.infoItem}>
                Last Restock: {new Date(sup.lastRestockedAt).toLocaleDateString()}
              </Text>
            )}
          </View>

          {!!sup.notes && <Text style={styles.notes}>Note: {sup.notes}</Text>}

          <View style={styles.cardActions}>
            <TouchableOpacity
              style={styles.restockBtn}
              onPress={() => onStartRestockForSupplier?.(sup.id)}
            >
              <Ionicons name="layers-outline" size={15} color="#FFFFFF" />
              <Text style={styles.restockBtnText}>Bulk Restock</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.iconBtn} onPress={() => openEdit(sup)}>
              <Ionicons name="create-outline" size={18} color="#0369A1" />
            </TouchableOpacity>
            <TouchableOpacity style={styles.iconBtn} onPress={() => handleDelete(sup)}>
              <Ionicons name="trash-outline" size={18} color="#DC2626" />
            </TouchableOpacity>
          </View>
        </GlassCard>
      ))}

      <Modal
        visible={modalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setModalOpen(false)}
      >
        <View style={styles.backdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {form.id ? 'Edit Supplier' : 'New Supplier'}
              </Text>
              <TouchableOpacity onPress={() => setModalOpen(false)}>
                <Ionicons name="close" size={22} color="#374151" />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={styles.label}>Supplier Name *</Text>
              <TextInput
                style={styles.input}
                value={form.name}
                onChangeText={(v) => setForm((f) => ({ ...f, name: v }))}
                placeholder="e.g. Metro Manila Wholesale Supply"
              />

              <Text style={styles.label}>Contact Person</Text>
              <TextInput
                style={styles.input}
                value={form.contactPerson}
                onChangeText={(v) => setForm((f) => ({ ...f, contactPerson: v }))}
                placeholder="Full name"
              />

              <View style={styles.twoCol}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>Phone</Text>
                  <TextInput
                    style={styles.input}
                    value={form.phone}
                    onChangeText={(v) => setForm((f) => ({ ...f, phone: v }))}
                    placeholder="0917-xxx-xxxx"
                  />
                </View>
                <View style={{ width: 110 }}>
                  <Text style={styles.label}>Lead Days</Text>
                  <TextInput
                    style={styles.input}
                    value={form.leadTimeDays}
                    onChangeText={(v) => setForm((f) => ({ ...f, leadTimeDays: v }))}
                    keyboardType="number-pad"
                  />
                </View>
              </View>

              <Text style={styles.label}>Email</Text>
              <TextInput
                style={styles.input}
                value={form.email}
                onChangeText={(v) => setForm((f) => ({ ...f, email: v }))}
                keyboardType="email-address"
                autoCapitalize="none"
              />

              <Text style={styles.label}>Address</Text>
              <TextInput
                style={styles.input}
                value={form.address}
                onChangeText={(v) => setForm((f) => ({ ...f, address: v }))}
              />

              <Text style={styles.label}>Categories Supplied</Text>
              <TextInput
                style={styles.input}
                value={form.categories}
                onChangeText={(v) => setForm((f) => ({ ...f, categories: v }))}
                placeholder="Electronics, Beverages, Home..."
              />

              <Text style={styles.label}>Notes</Text>
              <TextInput
                style={styles.input}
                value={form.notes}
                onChangeText={(v) => setForm((f) => ({ ...f, notes: v }))}
              />
            </ScrollView>

            <View style={styles.modalFooter}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setModalOpen(false)}
              >
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.saveBtn}
                disabled={saving}
                onPress={handleSave}
              >
                <Text style={styles.saveText}>
                  {saving ? 'Saving...' : 'Save Supplier'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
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
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#0F766E',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
  },
  addBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  searchWrap: {
    marginTop: 12,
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
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  supName: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  supMeta: { fontSize: 12, color: '#475569', marginTop: 2 },
  badge: {
    backgroundColor: '#E0F2FE',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  badgeText: { fontSize: 11, fontWeight: '800', color: '#0369A1' },
  infoGrid: { marginTop: 10, gap: 4 },
  infoItem: { fontSize: 12, color: '#334155' },
  notes: { marginTop: 8, fontSize: 12, color: '#64748B', fontStyle: 'italic' },
  cardActions: { flexDirection: 'row', gap: 8, marginTop: 12, alignItems: 'center' },
  restockBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#0F766E',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  restockBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 12 },
  iconBtn: { padding: 8, borderRadius: 10, backgroundColor: '#FFFFFF' },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalCard: {
    width: '100%',
    maxWidth: 460,
    maxHeight: '90%',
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
  modalTitle: { fontSize: 18, fontWeight: '800', color: '#0F172A' },
  label: { fontSize: 12, fontWeight: '700', color: '#334155', marginTop: 10, marginBottom: 4 },
  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    backgroundColor: '#F8FAFC',
  },
  twoCol: { flexDirection: 'row', gap: 10 },
  modalFooter: { flexDirection: 'row', gap: 10, marginTop: 16 },
  cancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
  },
  cancelText: { fontWeight: '700', color: '#334155' },
  saveBtn: {
    flex: 1.5,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: '#0F766E',
    alignItems: 'center',
  },
  saveText: { fontWeight: '700', color: '#FFFFFF' },
});

export default SuppliersView;
