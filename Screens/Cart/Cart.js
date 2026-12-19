import React, { useState, useContext, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Platform,
  FlatList,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useDispatch, useSelector } from 'react-redux';
import { useFocusEffect } from '@react-navigation/native';
import Toast from 'react-native-toast-message';
import CartPanel from '../../Shared/CartPanel';
import PaymentModal from '../../Shared/PaymentModal';
import ReceiptModal from '../../Shared/ReceiptModal';
import BarcodeScannerModal from '../../Shared/BarcodeScannerModal';
import AuthGlobal from '../../Context/Store/AuthGlobal';
import {
  bootstrapPOS,
  checkoutSale,
  scanBarcodeToCart,
  tryAddProductToCart,
} from '../../Redux/Actions/posActions';
import { computeCartTotals, formatCurrency, getCategoryId } from '../../utils/posCalculations';
import { filterProductsForCatalog } from '../../utils/posSearch';
import ProductImage from '../../Shared/ProductImage';

const Cart = () => {
  const dispatch = useDispatch();
  const authContext = useContext(AuthGlobal);
  const { width } = useWindowDimensions();
  const { products = [], categories = [] } = useSelector((state) => state.pos);
  const cartState = useSelector((state) => state.cartItems);
  const currencySymbol = useSelector((state) => state.pos.settings?.currencySymbol || '₱');

  const [paymentOpen, setPaymentOpen] = useState(false);
  const [receipt, setReceipt] = useState(null);
  const [scanMode, setScanMode] = useState('hardware');
  const [scanValue, setScanValue] = useState('');
  const [cameraOpen, setCameraOpen] = useState(false);
  const [catalogSearch, setCatalogSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [mobilePane, setMobilePane] = useState('products');
  const scanInputRef = useRef(null);
  const isWide = width >= 960;
  const productColumns = width >= 1200 ? 3 : 2;
  const visibleProducts = filterProductsForCatalog(
    products,
    catalogSearch,
    selectedCategory
  );

  useFocusEffect(
    React.useCallback(() => {
      dispatch(bootstrapPOS());
    }, [dispatch])
  );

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

  const handleProductTap = (product) => {
    const result = dispatch(tryAddProductToCart(product));
    if (result.ok) {
      Toast.show({
        topOffset: 55,
        type: 'success',
        text1: `${result.product.name} added to bill`,
        text2: `${result.nextQty} in bill`,
      });
      return;
    }

    Toast.show({
      topOffset: 55,
      type: 'error',
      text1: result.reason === 'out_of_stock' ? 'Out of stock' : 'Stock limit reached',
      text2:
        result.reason === 'out_of_stock'
          ? `${result.product.name} has no units available.`
          : `Only ${result.available} unit(s) of ${result.product.name} are available.`,
    });
  };

  const renderCatalogProduct = ({ item }) => {
    const stock = Math.max(0, Number(item.countInStock) || 0);
    const categoryName =
      categories.find((category) => getCategoryId(category) === (item.categoryId || getCategoryId(item.category)))
        ?.name ||
      item.category?.name ||
      'Uncategorized';

    return (
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={`Add ${item.name} to cart. ${stock} available.`}
        disabled={stock === 0}
        onPress={() => handleProductTap(item)}
        style={[
          styles.productTile,
          { width: productColumns === 2 ? '48%' : '31.5%' },
          stock === 0 && styles.productTileDisabled,
        ]}
      >
        <View style={styles.productTileTop}>
          <ProductImage
            uri={item.image}
            style={styles.productImage}
            resizeMode="contain"
            retryable={false}
          />
          <View style={styles.productDetails}>
            <Text style={styles.productName} numberOfLines={2}>
              {item.name}
            </Text>
            <Text style={styles.productCategory} numberOfLines={1}>
              {categoryName}
            </Text>
          </View>
        </View>
        <View style={styles.productTileBottom}>
          <View>
            <Text style={styles.productPrice}>
              {formatCurrency(item.price, currencySymbol)}
            </Text>
            <Text style={[styles.productStock, stock === 0 && styles.productStockEmpty]}>
              {stock === 0 ? 'Out of stock' : `${stock} in stock`}
            </Text>
          </View>
          <Ionicons
            name={stock === 0 ? 'remove-circle-outline' : 'add-circle'}
            size={24}
            color={stock === 0 ? '#9CA3AF' : '#0F766E'}
          />
        </View>
      </TouchableOpacity>
    );
  };

  const catalogPane = (
    <>
      <View style={styles.catalogHeader}>
        <View>
          <Text style={styles.catalogTitle}>Products</Text>
          <Text style={styles.catalogSubtitle}>
            {visibleProducts.length} {visibleProducts.length === 1 ? 'product' : 'products'}
          </Text>
        </View>
        <Ionicons name="grid-outline" size={20} color="#64748B" />
      </View>

      <View style={styles.catalogSearchRow}>
        <Ionicons name="search-outline" size={18} color="#64748B" />
        <TextInput
          style={styles.catalogSearchInput}
          value={catalogSearch}
          onChangeText={setCatalogSearch}
          placeholder="Search name, SKU, or barcode"
          placeholderTextColor="#9CA3AF"
          returnKeyType="search"
          accessibilityLabel="Search products by name, SKU, or barcode"
        />
        {!!catalogSearch && (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Clear product search"
            onPress={() => setCatalogSearch('')}
          >
            <Ionicons name="close-circle" size={18} color="#9CA3AF" />
          </TouchableOpacity>
        )}
      </View>

      <FlatList
        horizontal
        data={[{ id: 'all', name: 'All' }, ...categories]}
        keyExtractor={(item) => getCategoryId(item) || item.id}
        showsHorizontalScrollIndicator={false}
        style={styles.categoryScroller}
        contentContainerStyle={styles.categoryList}
        renderItem={({ item }) => {
          const categoryId = getCategoryId(item) || 'all';
          const selected = selectedCategory === categoryId;
          return (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => setSelectedCategory(categoryId)}
              style={[styles.categoryChip, selected && styles.categoryChipSelected]}
            >
              <Text style={[styles.categoryChipText, selected && styles.categoryChipTextSelected]}>
                {item.name}
              </Text>
            </TouchableOpacity>
          );
        }}
      />

      {products.length === 0 ? (
        <View style={styles.catalogEmpty}>
          <Ionicons name="cube-outline" size={34} color="#94A3B8" />
          <Text style={styles.catalogEmptyTitle}>No products yet</Text>
          <Text style={styles.catalogEmptyText}>
            Products saved by your admin will appear here.
          </Text>
        </View>
      ) : visibleProducts.length === 0 ? (
        <View style={styles.catalogEmpty}>
          <Ionicons name="search-outline" size={30} color="#94A3B8" />
          <Text style={styles.catalogEmptyTitle}>No matching products</Text>
          <Text style={styles.catalogEmptyText}>Try another search or category.</Text>
        </View>
      ) : (
        <FlatList
          key={`product-grid-${productColumns}`}
          data={visibleProducts}
          keyExtractor={(item) => item.id}
          numColumns={productColumns}
          columnWrapperStyle={styles.productRow}
          contentContainerStyle={styles.productGrid}
          showsVerticalScrollIndicator={false}
          renderItem={renderCatalogProduct}
        />
      )}
    </>
  );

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
      <View style={[styles.workspace, isWide && styles.workspaceWide]}>
        {isWide ? (
          <>
            <View style={[styles.catalogPanel, styles.catalogPanelWide]}>
              {catalogPane}
            </View>
            <View style={styles.cartPanelWide}>
              <CartPanel onCheckoutPress={() => setPaymentOpen(true)} />
            </View>
          </>
        ) : (
          <>
            <View style={styles.mobilePaneSwitch}>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityState={{ selected: mobilePane === 'products' }}
                onPress={() => setMobilePane('products')}
                style={[styles.mobilePaneButton, mobilePane === 'products' && styles.mobilePaneButtonSelected]}
              >
                <Text
                  style={[
                    styles.mobilePaneButtonText,
                    mobilePane === 'products' && styles.mobilePaneButtonTextSelected,
                  ]}
                >
                  Products ({products.length})
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityState={{ selected: mobilePane === 'cart' }}
                onPress={() => setMobilePane('cart')}
                style={[styles.mobilePaneButton, mobilePane === 'cart' && styles.mobilePaneButtonSelected]}
              >
                <Text
                  style={[
                    styles.mobilePaneButtonText,
                    mobilePane === 'cart' && styles.mobilePaneButtonTextSelected,
                  ]}
                >
                  Cart ({totals.itemCount})
                </Text>
              </TouchableOpacity>
            </View>
            {mobilePane === 'products' ? (
              <View style={styles.catalogPanel}>{catalogPane}</View>
            ) : (
              <CartPanel compact onCheckoutPress={() => setPaymentOpen(true)} />
            )}
          </>
        )}
      </View>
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
  workspace: { flex: 1, minHeight: 0, gap: 10 },
  workspaceWide: { flexDirection: 'row' },
  cartPanelWide: { flex: 1, minWidth: 0 },
  mobilePaneSwitch: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: 9,
    backgroundColor: '#E2E8F0',
    gap: 4,
  },
  mobilePaneButton: {
    flex: 1,
    minHeight: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 7,
  },
  mobilePaneButtonSelected: { backgroundColor: '#FFFFFF' },
  mobilePaneButtonText: { color: '#475569', fontSize: 12, fontWeight: '700' },
  mobilePaneButtonTextSelected: { color: '#0F766E' },
  catalogPanel: {
    flex: 1,
    minHeight: 200,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    overflow: 'hidden',
  },
  catalogPanelWide: { flex: 1.15 },
  catalogHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 8,
  },
  catalogTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  catalogSubtitle: { marginTop: 2, fontSize: 11, color: '#64748B' },
  catalogSearchRow: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 10,
    marginBottom: 8,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    backgroundColor: '#F8FAFC',
  },
  catalogSearchInput: { flex: 1, minWidth: 0, color: '#111827', fontSize: 13 },
  categoryScroller: { height: 40, flexGrow: 0 },
  categoryList: { alignItems: 'flex-start', gap: 6, paddingHorizontal: 10, paddingBottom: 8 },
  categoryChip: {
    height: 32,
    alignSelf: 'flex-start',
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
  },
  categoryChipSelected: { borderColor: '#0F766E', backgroundColor: '#0F766E' },
  categoryChipText: { color: '#475569', fontSize: 12, fontWeight: '700' },
  categoryChipTextSelected: { color: '#FFFFFF' },
  productGrid: { padding: 10, paddingTop: 2 },
  productRow: { justifyContent: 'space-between', marginBottom: 8 },
  productTile: {
    minHeight: 100,
    justifyContent: 'space-between',
    padding: 9,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
  },
  productTileDisabled: { opacity: 0.62 },
  productTileTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  productImage: { width: 38, height: 38, borderRadius: 7, backgroundColor: '#F1F5F9' },
  productDetails: { flex: 1, minWidth: 0 },
  productName: { color: '#0F172A', fontSize: 12, fontWeight: '700' },
  productCategory: { marginTop: 2, color: '#64748B', fontSize: 10 },
  productTileBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  productPrice: { color: '#0F766E', fontSize: 13, fontWeight: '800' },
  productStock: { marginTop: 2, color: '#64748B', fontSize: 10 },
  productStockEmpty: { color: '#B91C1C' },
  catalogEmpty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  catalogEmptyTitle: { marginTop: 8, color: '#334155', fontSize: 14, fontWeight: '700' },
  catalogEmptyText: { marginTop: 3, color: '#64748B', fontSize: 11, textAlign: 'center' },
});

export default Cart;
