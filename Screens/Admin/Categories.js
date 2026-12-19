import React, { useState } from 'react';
import {
  View,
  Text,
  FlatList,
  TextInput,
  StyleSheet,
  TouchableOpacity,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useDispatch, useSelector } from 'react-redux';
import Toast from 'react-native-toast-message';
import { removeCategory, saveCategory } from '../../Redux/Actions/posActions';
import { useAppTheme } from '../../Context/Store/AppTheme';

const Categories = () => {
  const dispatch = useDispatch();
  const { colors } = useAppTheme();
  const categories = useSelector((state) => state.pos.categories);
  const [categoryName, setCategoryName] = useState('');

  const handleAdd = async () => {
    if (!categoryName.trim()) return;
    try {
      await dispatch(saveCategory(categoryName.trim()));
      setCategoryName('');
      Toast.show({ topOffset: 55, type: 'success', text1: 'Category added' });
    } catch (err) {
      Toast.show({
        topOffset: 55,
        type: 'error',
        text1: err?.message || 'Unable to add category',
      });
    }
  };

  const handleDelete = async (id) => {
    await dispatch(removeCategory(id));
    Toast.show({ topOffset: 55, type: 'info', text1: 'Category removed' });
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <View style={styles.addRow}>
        <TextInput
          value={categoryName}
          onChangeText={setCategoryName}
          onSubmitEditing={handleAdd}
          placeholder="New category name..."
          style={[
            styles.input,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              color: colors.text,
            },
          ]}
          placeholderTextColor={colors.secondaryText}
        />
        <TouchableOpacity style={styles.addBtn} onPress={handleAdd}>
          <Ionicons name="add" size={20} color="#FFFFFF" />
          <Text style={styles.addText}>Add</Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={categories}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ gap: 8, paddingBottom: 24 }}
        renderItem={({ item }) => (
          <View style={[styles.item, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.itemName, { color: colors.text }]}>{item.name}</Text>
            <TouchableOpacity onPress={() => handleDelete(item.id)}>
              <Ionicons name="trash-outline" size={20} color="#DC2626" />
            </TouchableOpacity>
          </View>
        )}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F1F5F9', padding: 14 },
  addRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  input: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#0F766E',
    paddingHorizontal: 16,
    borderRadius: 10,
  },
  addText: { color: '#FFFFFF', fontWeight: '700' },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  itemName: { fontSize: 15, fontWeight: '600', color: '#0F172A' },
});

export default Categories;
