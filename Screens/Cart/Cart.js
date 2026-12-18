import React, { useState, useContext, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useDispatch, useSelector } from 'react-redux';
import Toast from 'react-native-toast-message';
import CartPanel from '../../Shared/CartPanel';
import PaymentModal from '../../Shared/PaymentModal';
import ReceiptModal from '../../Shared/ReceiptModal';
import BarcodeScannerModal from '../../Shared/BarcodeScannerModal';
import AuthGlobal from '../../Context/Store/AuthGlobal';
import { checkoutSale, scanBarcodeToCart } from '../../Redux/Actions/posActions';
import { computeCartTotals } from '../../utils/posCalculations';

const Cart = () => {
  const dispatch = useDispatch();
  const authContext = useContext(AuthGlobal);
  const cartState = useSelector((state) => state.cartItems);
  const currencySymbol = useSelector((state) => state.pos.settings?.currencySymbol || '₱');

  const [paymentOpen, setPaymentOpen] = useState(false);
  const [receipt, setReceipt] = useState(null);
  const [scanMode, setScanMode] = useState('hardware');
  const [scanValue, setScanValue] = useState('');
  const [cameraOpen, setCameraOpen] = useState(false);
  const scanInputRef = useRef(null);

  const totals = computeCartTotals(cartState.items, {
    discountType: cartState.discountType,
    discountValue: cartState.discountValue,
    taxRate: cartState.taxRate,
    taxInclusive: cartState.taxInclusive,
  });

  const cashierName =
    authContext?.user?.user_metadata?.name ||
    authContext?.user?.email ||
    'Cashier 1';

  const handleBarcodeSubmit = (rawValue) => {
    const code = String(rawValue ?? scanValue).trim();
    if (!code) return;

    const result = dispatch(scanBarcodeToCart(code));
    setScanValue('');

    if (result.ok) {
      Toast.show({
        topOffset: 55,
        type: 'success',
        text1: `${result.product.name} added to bill`,
        text2: `${result.nextQty} in bill`,
      });
    } else {
      const message =
        result.reason === 'out_of_stock'
          ? `${result.product.name} is out of stock.`
          : result.reason === 'stock_limit'
            ? `Only ${result.available} unit(s) of ${result.product.name} available.`
            : `No product found for ${code}.`;
      Toast.show({
        topOffset: 55,
        type: 'error',
        text1: 'Unable to add scanned item',
        text2: message,
      });
    }

    if (scanMode === 'hardware') {
      setTimeout(() => scanInputRef.current?.focus?.(), 60);
    }
  };

  const handleCheckoutConfirm = async (paymentInfo) => {
    try {
      const tx = await dispatch(
        checkoutSale({
          ...paymentInfo,
          cashier: cashierName,
        })
      );
      setPaymentOpen(false);
      setReceipt(tx);
      Toast.show({
        topOffset: 55,
        type: 'success',
        text1: `Sale ${tx.receiptNumber} completed`,
        text2: 'Inventory stock updated automatically.',
      });
    } catch (err) {
      Toast.show({
        topOffset: 55,
        type: 'error',
        text1: 'Checkout failed',
        text2: err?.message || 'Unable to complete sale.',
      });
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.scannerCard}>
        <Text style={styles.scannerTitle}>Scan items</Text>
        <View style={styles.scanOptions}>
          <TouchableOpacity
            accessibilityRole="button"
            style={[
              styles.scanOption,
              scanMode === 'hardware' && styles.scanOptionActive,
            ]}
            onPress={() => {
              setScanMode('hardware');
              setTimeout(() => scanInputRef.current?.focus?.(), 60);
            }}
          >
            <Ionicons
              name="barcode-outline"
              size={18}
              color={scanMode === 'hardware' ? '#FFFFFF' : '#0F766E'}
            />
            <Text
              style={[
                styles.scanOptionText,
                scanMode === 'hardware' && styles.scanOptionTextActive,
              ]}
            >
              Barcode scanner
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="button"
            style={[
              styles.scanOption,
              scanMode === 'camera' && styles.scanOptionActive,
            ]}
            onPress={() => {
              setScanMode('camera');
              setCameraOpen(true);
            }}
          >
            <Ionicons
              name="camera-outline"
              size={18}
              color={scanMode === 'camera' ? '#FFFFFF' : '#0F766E'}
            />
            <Text
              style={[
                styles.scanOptionText,
                scanMode === 'camera' && styles.scanOptionTextActive,
              ]}
            >
              Phone camera
            </Text>
          </TouchableOpacity>
        </View>
        {scanMode === 'hardware' ? (
          <View style={styles.scanInputRow}>
            <TextInput
              ref={scanInputRef}
              style={styles.scanInput}
              value={scanValue}
              onChangeText={setScanValue}
              onSubmitEditing={() => handleBarcodeSubmit()}
              blurOnSubmit={false}
              autoFocus={Platform.OS === 'web'}
              returnKeyType="done"
              placeholder="Tap here, then scan barcode or SKU"
              placeholderTextColor="#9CA3AF"
            />
            <TouchableOpacity
              accessibilityRole="button"
              style={styles.addScanButton}
              onPress={() => handleBarcodeSubmit()}
            >
              <Text style={styles.addScanText}>Add</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <Text style={styles.scanHint}>
            Use your phone camera to scan a product barcode.
          </Text>
        )}
      </View>
      <CartPanel onCheckoutPress={() => setPaymentOpen(true)} />
      <BarcodeScannerModal
        visible={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onScanned={handleBarcodeSubmit}
        title="Scan Item Barcode"
      />
      <PaymentModal
        visible={paymentOpen}
        total={totals.total}
        currencySymbol={currencySymbol}
        onClose={() => setPaymentOpen(false)}
        onConfirm={handleCheckoutConfirm}
      />
      <ReceiptModal
        visible={Boolean(receipt)}
        transaction={receipt}
        currencySymbol={currencySymbol}
        onClose={() => setReceipt(null)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F1F5F9',
    padding: 12,
    gap: 10,
  },
  scannerCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    padding: 10,
    gap: 8,
  },
  scannerTitle: { fontSize: 14, fontWeight: '700', color: '#111827' },
  scanOptions: { flexDirection: 'row', gap: 8 },
  scanOption: {
    flex: 1,
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CCFBF1',
    backgroundColor: '#F0FDFA',
  },
  scanOptionActive: { backgroundColor: '#0F766E', borderColor: '#0F766E' },
  scanOptionText: { color: '#0F766E', fontSize: 12, fontWeight: '700' },
  scanOptionTextActive: { color: '#FFFFFF' },
  scanInputRow: { flexDirection: 'row', gap: 8 },
  scanInput: {
    flex: 1,
    height: 42,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 8,
    paddingHorizontal: 10,
    backgroundColor: '#F9FAFB',
    color: '#111827',
    fontSize: 13,
  },
  addScanButton: {
    minWidth: 54,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0F766E',
    borderRadius: 8,
  },
  addScanText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  scanHint: { color: '#6B7280', fontSize: 12 },
});

export default Cart;
