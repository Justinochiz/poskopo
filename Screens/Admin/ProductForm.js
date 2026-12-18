import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
} from 'react-native';
import { Picker } from '@react-native-picker/picker';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import Toast from 'react-native-toast-message';
import { useNavigation } from '@react-navigation/native';
import { useDispatch, useSelector } from 'react-redux';

import BarcodeScannerModal from '../../Shared/BarcodeScannerModal';
import ProductImage from '../../Shared/ProductImage';
import { saveProduct } from '../../Redux/Actions/posActions';
import { getCategoryId } from '../../utils/posCalculations';

const ProductForm = (props) => {
  const navigation = useNavigation();
  const dispatch = useDispatch();
  const categories = useSelector((state) => state.pos.categories);

  const editingItem = props.route?.params?.item || null;

  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [barcode, setBarcode] = useState('');
  const [sku, setSku] = useState('');
  const [price, setPrice] = useState('');
  const [costPrice, setCostPrice] = useState('');
  const [countInStock, setCountInStock] = useState('0');
  const [lowStockThreshold, setLowStockThreshold] = useState('5');
  const [description, setDescription] = useState('');
  const [image, setImage] = useState('');
  const [imageAssetId, setImageAssetId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [isTingi, setIsTingi] = useState(false);
  const [unitLabel, setUnitLabel] = useState('pc');
  const [bulkUnitLabel, setBulkUnitLabel] = useState('');
  const [unitsPerBulk, setUnitsPerBulk] = useState('1');
  const [bulkPrice, setBulkPrice] = useState('');
  const [priceTiersText, setPriceTiersText] = useState('');
  const [expirationDate, setExpirationDate] = useState('');
  const [error, setError] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (editingItem) {
      setName(editingItem.name || '');
      setBrand(editingItem.brand || '');
      setBarcode(editingItem.barcode || '');
      setSku(editingItem.sku || '');
      setPrice(String(editingItem.price ?? ''));
      setCostPrice(String(editingItem.costPrice ?? ''));
      setCountInStock(String(editingItem.countInStock ?? 0));
      setLowStockThreshold(String(editingItem.lowStockThreshold ?? 5));
      setDescription(editingItem.description || '');
      setImage(editingItem.image || '');
      setImageAssetId(editingItem.imageAssetId || '');
      setCategoryId(
        editingItem.categoryId || getCategoryId(editingItem.category) || categories[0]?.id || ''
      );
      setIsTingi(Boolean(editingItem.isTingi));
      setUnitLabel(editingItem.unitLabel || 'pc');
      setBulkUnitLabel(editingItem.bulkUnitLabel || '');
      setUnitsPerBulk(String(editingItem.unitsPerBulk || 1));
      setBulkPrice(String(editingItem.bulkPrice || ''));
      setPriceTiersText(
        (editingItem.priceTiers || [])
          .map((tier) => `${tier.minQty}:${tier.bundlePrice}`)
          .join(', ')
      );
      setExpirationDate(editingItem.expirationDate || '');
    } else if (categories.length > 0 && !categoryId) {
      setCategoryId(categories[0].id);
    }
  }, [editingItem, categories]);

  const pickImage = async () => {
    setError('');
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.8,
      });
      if (!result.canceled && result.assets?.[0]?.uri) {
        setImage(result.assets[0].uri);
      }
    } catch (pickerError) {
      setError(pickerError?.message || 'Unable to choose a product photo.');
    }
  };

  const takePhoto = async () => {
    setError('');
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        setError('Allow camera access to take a product photo.');
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.8,
      });
      if (!result.canceled && result.assets?.[0]?.uri) {
        setImage(result.assets[0].uri);
      }
    } catch (pickerError) {
      setError(pickerError?.message || 'Unable to take a product photo.');
    }
  };

  const handleSubmit = async () => {
    if (!name.trim() || price.trim() === '' || !isValidAmount(price)) {
      setError('Product name and valid selling price are required.');
      return;
    }
    if (costPrice.trim() && !isValidAmount(costPrice)) {
      setError('Cost price must be zero or a positive amount.');
      return;
    }
    if (!isValidWholeNumber(countInStock) || !isValidWholeNumber(lowStockThreshold)) {
      setError('Stock quantity and low-stock alert must be whole numbers of zero or more.');
      return;
    }
    if (!isValidWholeNumber(unitsPerBulk, 1)) {
      setError('Pieces per bulk must be a whole number of at least one.');
      return;
    }
    if (bulkPrice.trim() && !isValidAmount(bulkPrice)) {
      setError('Bulk price must be zero or a positive amount.');
      return;
    }
    if (expirationDate.trim() && !isValidDate(expirationDate.trim())) {
      setError('Expiration date must be a valid date in YYYY-MM-DD format.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      await dispatch(
        saveProduct({
          id: editingItem?.id,
          name: name.trim(),
          brand: brand.trim() || 'Generic',
          barcode: barcode.trim(),
          sku: sku.trim(),
          price: Number(price),
          costPrice: costPrice === '' ? undefined : Number(costPrice),
          countInStock: Number(countInStock) || 0,
          lowStockThreshold: Number(lowStockThreshold) || 5,
          description: description.trim(),
          image,
          imageAssetId,
          categoryId,
          isTingi,
          unitLabel: unitLabel.trim() || 'pc',
          bulkUnitLabel: bulkUnitLabel.trim(),
          unitsPerBulk: Math.max(1, Math.floor(Number(unitsPerBulk) || 1)),
          bulkPrice: Number(bulkPrice) || 0,
          priceTiers: parsePriceTiers(priceTiersText),
          expirationDate: expirationDate.trim() || null,
        })
      );

      Toast.show({
        topOffset: 55,
        type: 'success',
        text1: editingItem ? 'Product updated' : 'Product added to inventory',
      });
      if (navigation.canGoBack()) {
        navigation.goBack();
      } else {
        navigation.navigate('AdminConsole');
      }
    } catch (err) {
      setError(err?.message || 'Unable to save product.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.heading}>
        {editingItem ? 'Edit Inventory Item' : 'New Inventory Item'}
      </Text>

      <View style={styles.imageRow}>
        <ProductImage
          uri={image}
          style={styles.previewImg}
          resizeMode="contain"
        />
        <View style={styles.imageActions}>
          <TouchableOpacity
            style={styles.imgBtn}
            onPress={takePhoto}
            disabled={saving}
          >
            <Ionicons name="camera-outline" size={18} color="#0F766E" />
            <Text style={styles.imgBtnText}>Take Photo</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.imgBtn}
            onPress={pickImage}
            disabled={saving}
          >
            <Ionicons name="image-outline" size={18} color="#0F766E" />
            <Text style={styles.imgBtnText}>Choose from Photos</Text>
          </TouchableOpacity>
        </View>
      </View>

      <Text style={styles.label}>Barcode (EAN / UPC / Code128)</Text>
      <View style={styles.barcodeRow}>
        <TextInput
          style={[styles.input, { flex: 1 }]}
          value={barcode}
          onChangeText={setBarcode}
          placeholder="Scan or type barcode"
        />
        <TouchableOpacity
          style={styles.scanBtn}
          onPress={() => setScannerOpen(true)}
        >
          <Ionicons name="barcode-outline" size={20} color="#FFFFFF" />
          <Text style={styles.scanBtnText}>Scan</Text>
        </TouchableOpacity>
      </View>

      <Text style={styles.label}>SKU</Text>
      <TextInput
        style={styles.input}
        value={sku}
        onChangeText={setSku}
        placeholder="Auto-generated if left blank"
      />

      <Text style={styles.label}>Product Name *</Text>
      <TextInput
        style={styles.input}
        value={name}
        onChangeText={setName}
        placeholder="e.g. Wireless Mouse"
      />

      <Text style={styles.label}>Brand</Text>
      <TextInput
        style={styles.input}
        value={brand}
        onChangeText={setBrand}
        placeholder="Brand name"
      />

      <View style={styles.twoCol}>
        <View style={{ flex: 1 }}>
          <Text style={styles.label}>Selling Price *</Text>
          <TextInput
            style={styles.input}
            value={price}
            onChangeText={setPrice}
            keyboardType="decimal-pad"
            placeholder="0.00"
          />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.label}>Cost Price</Text>
          <TextInput
            style={styles.input}
            value={costPrice}
            onChangeText={setCostPrice}
            keyboardType="decimal-pad"
            placeholder="0.00"
          />
        </View>
      </View>

      <View style={styles.twoCol}>
        <View style={{ flex: 1 }}>
          <Text style={styles.label}>Stock Quantity *</Text>
          <TextInput
            style={styles.input}
            value={countInStock}
            onChangeText={setCountInStock}
            keyboardType="number-pad"
            placeholder="0"
          />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.label}>Low-Stock Alert At</Text>
          <TextInput
            style={styles.input}
            value={lowStockThreshold}
            onChangeText={setLowStockThreshold}
            keyboardType="number-pad"
            placeholder="5"
          />
        </View>
      </View>

      <Text style={styles.label}>Category</Text>
      <View style={styles.pickerWrap}>
        <Picker
          selectedValue={categoryId}
          onValueChange={(val) => setCategoryId(val)}
        >
          {categories.map((c) => (
            <Picker.Item key={c.id} label={c.name} value={c.id} />
          ))}
        </Picker>
      </View>

      <Text style={styles.label}>Description</Text>
      <TextInput
        style={[styles.input, { minHeight: 72, textAlignVertical: 'top' }]}
        value={description}
        onChangeText={setDescription}
        multiline
        placeholder="Optional product details"
      />

      <View style={styles.toggleRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.label}>Sell by Piece</Text>
          <Text style={styles.helperText}>Enable piece and bundle pricing for this item.</Text>
        </View>
        <TouchableOpacity
          accessibilityRole="switch"
          accessibilityState={{ checked: isTingi }}
          style={[styles.toggle, isTingi && styles.toggleActive]}
          onPress={() => setIsTingi((value) => !value)}
        >
          <Text style={[styles.toggleText, isTingi && styles.toggleTextActive]}>
            {isTingi ? 'On' : 'Off'}
          </Text>
        </TouchableOpacity>
      </View>

      <View style={styles.twoCol}>
        <View style={{ flex: 1 }}>
          <Text style={styles.label}>Piece label</Text>
          <TextInput
            style={styles.input}
            value={unitLabel}
            onChangeText={setUnitLabel}
            placeholder="pc"
          />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.label}>Bulk label</Text>
          <TextInput
            style={styles.input}
            value={bulkUnitLabel}
            onChangeText={setBulkUnitLabel}
            placeholder="dozen / case"
          />
        </View>
      </View>
      <View style={styles.twoCol}>
        <View style={{ flex: 1 }}>
          <Text style={styles.label}>Pieces per bulk</Text>
          <TextInput
            style={styles.input}
            value={unitsPerBulk}
            onChangeText={setUnitsPerBulk}
            keyboardType="number-pad"
            placeholder="1"
          />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.label}>Bulk price (optional)</Text>
          <TextInput
            style={styles.input}
            value={bulkPrice}
            onChangeText={setBulkPrice}
            keyboardType="decimal-pad"
            placeholder="Auto: piece price × quantity"
          />
        </View>
      </View>
      <Text style={styles.label}>Bundle deals (quantity:price)</Text>
      <TextInput
        style={styles.input}
        value={priceTiersText}
        onChangeText={setPriceTiersText}
        placeholder="3:22, 5:35"
      />
      <Text style={styles.helperText}>Example: 3:22 means 3 pieces for ₱22.</Text>
      <Text style={styles.label}>Expiration date (YYYY-MM-DD)</Text>
      <TextInput
        style={styles.input}
        value={expirationDate}
        onChangeText={setExpirationDate}
        placeholder="2026-12-31"
        autoCapitalize="none"
      />

      {!!error && <Text style={styles.error}>{error}</Text>}

      <TouchableOpacity
        style={styles.submitBtn}
        disabled={saving}
        onPress={handleSubmit}
      >
        <Text style={styles.submitText}>
          {saving ? 'Saving...' : editingItem ? 'Update Product' : 'Save Product'}
        </Text>
      </TouchableOpacity>

      <BarcodeScannerModal
        visible={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onScanned={(code) => setBarcode(code)}
        title="Scan Product Barcode"
      />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F1F5F9' },
  content: { padding: 16, paddingBottom: 48, maxWidth: 640, width: '100%', alignSelf: 'center' },
  heading: { fontSize: 20, fontWeight: '800', color: '#0F172A', marginBottom: 12 },
  imageRow: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 8 },
  imageActions: { flex: 1, gap: 8 },
  previewImg: {
    width: 72,
    height: 72,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  imgBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#0F766E',
  },
  imgBtnText: { color: '#0F766E', fontWeight: '700' },
  label: { fontSize: 12, fontWeight: '700', color: '#334155', marginTop: 12, marginBottom: 4 },
  input: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0F172A',
  },
  barcodeRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  scanBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#0F766E',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 10,
  },
  scanBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  twoCol: { flexDirection: 'row', gap: 10 },
  pickerWrap: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    overflow: 'hidden',
  },
  error: { color: '#DC2626', fontWeight: '700', marginTop: 12 },
  submitBtn: {
    marginTop: 20,
    backgroundColor: '#0F766E',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  submitText: { color: '#FFFFFF', fontWeight: '800', fontSize: 16 },
  helperText: { color: '#64748B', fontSize: 11, marginTop: 2 },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 12,
    padding: 10,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  toggle: {
    minWidth: 64,
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F1F5F9',
  },
  toggleActive: { backgroundColor: '#0F766E', borderColor: '#0F766E' },
  toggleText: { color: '#334155', fontWeight: '700' },
  toggleTextActive: { color: '#FFFFFF' },
});

const parsePriceTiers = (value) => {
  const source = String(value || '').trim();
  if (!source) return [];

  return source.split(',').map((entry) => {
    const match = entry.trim().match(/^(\d+)\s*:\s*(\d+(?:\.\d{1,2})?)$/);
    if (!match || Number(match[1]) < 2) {
      throw new Error('Bundle deals must use quantity:price, for example 3:22.');
    }
    return { minQty: Number(match[1]), bundlePrice: Number(match[2]) };
  });
};

const isValidAmount = (value) =>
  Number.isFinite(Number(value)) && Number(value) >= 0;

const isValidWholeNumber = (value, minimum = 0) =>
  Number.isInteger(Number(value)) && Number(value) >= minimum;

const isValidDate = (value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

export default ProductForm;
