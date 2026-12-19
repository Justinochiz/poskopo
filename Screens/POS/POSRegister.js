import React, { useState, useEffect, useRef, useContext, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  FlatList,
  Platform,
  useWindowDimensions,
  ScrollView,
  Modal,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useDispatch, useSelector } from 'react-redux';
import { useFocusEffect } from '@react-navigation/native';
import Toast from 'react-native-toast-message';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import AuthGlobal from '../../Context/Store/AuthGlobal';
import {
  bootstrapPOS,
  checkoutSale,
  discardParkedCart,
  resumeParkedCart,
  saveProduct,
  scanBarcodeToCart,
  tryAddProductToCart,
} from '../../Redux/Actions/posActions';
import {
  computeCartTotals,
  formatCurrency,
  getCategoryId,
  getExpirationStatus,
  getStockStatus,
} from '../../utils/posCalculations';
import CartPanel from '../../Shared/CartPanel';
import BarcodeScannerModal from '../../Shared/BarcodeScannerModal';
import PaymentModal from '../../Shared/PaymentModal';
import ReceiptModal from '../../Shared/ReceiptModal';
import QuickProductModal from '../../Shared/QuickProductModal';
import ProductImage from '../../Shared/ProductImage';
import TactilePressable from '../../Shared/TactilePressable';
import { rankProductsForSearch } from '../../utils/posSearch';
import { useAppTheme } from '../../Context/Store/AppTheme';

const TouchableOpacity = TactilePressable;

const POSRegister = () => {
  const dispatch = useDispatch();
  const { width } = useWindowDimensions();
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const insets = useSafeAreaInsets();
  const isWide = width >= 1600;
  const gridColumns = width >= 1200 ? 10 : width >= 640 ? 3 : 2;

  const authContext = useContext(AuthGlobal);
  const cashierName =
    authContext?.user?.user_metadata?.name ||
    authContext?.user?.email ||
    'Cashier 1';

  const { products, categories, parkedCarts, settings } = useSelector(
    (state) => state.pos
  );
  const cartState = useSelector((state) => state.cartItems);
  const currencySymbol = settings?.currencySymbol || '₱';

  const [scanInput, setScanInput] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all'); // 'all' | 'tingi' | categoryId
  const [scannerLock, setScannerLock] = useState(Platform.OS === 'web');
  const [showSampleCodes, setShowSampleCodes] = useState(false);

  const [cameraModalOpen, setCameraModalOpen] = useState(false);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const [parkedModalOpen, setParkedModalOpen] = useState(false);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [activeReceipt, setActiveReceipt] = useState(null);
  const [unknownBarcode, setUnknownBarcode] = useState('');
  const [quickAddOpen, setQuickAddOpen] = useState(false);

  const scanInputRef = useRef(null);
  const webScanBufferRef = useRef({ chars: '', lastTime: 0 });

  useFocusEffect(
    React.useCallback(() => {
      dispatch(bootstrapPOS());
    }, [dispatch])
  );

  const refocusScanner = () => {
    if (scannerLock && scanInputRef.current) {
      setTimeout(() => {
        scanInputRef.current?.focus?.();
      }, 60);
    }
  };

  const handleAddResultToast = (result, scannedCode = '', options = {}) => {
    if (result.ok) {
      Toast.show({
        topOffset: 55,
        type: 'success',
        text1: `${result.product.name} (${result.nextQty} in cart)`,
        text2: `Stock left: ${Math.max(0, result.product.countInStock - result.nextQty)}`,
      });
      return;
    }

    if (result.reason === 'out_of_stock') {
      Toast.show({
        topOffset: 55,
        type: 'error',
        text1: 'Out of Stock',
        text2: `${result.product.name} has 0 units left.`,
      });
      return;
    }

    if (result.reason === 'stock_limit') {
      Toast.show({
        topOffset: 55,
        type: 'error',
        text1: 'Stock Limit Reached',
        text2: `Only ${result.available} unit(s) of ${result.product.name} available.`,
      });
      return;
    }

    if (result.reason === 'not_found') {
      const code = result.code || scannedCode;
      Toast.show({
        topOffset: 55,
        type: 'error',
        text1: `Unknown Barcode: ${code}`,
        text2: options.stayOpen
          ? 'Not found in inventory.'
          : 'Opening Quick Add so you can register it.',
      });
      if (!options.stayOpen && authContext.role === 'admin') {
        setUnknownBarcode(code);
        setQuickAddOpen(true);
      }
    }
  };

  const handleBarcodeSubmit = (rawValue, options = {}) => {
    const code = String(rawValue ?? scanInput).trim();
    if (!code) return;

    const result = dispatch(scanBarcodeToCart(code));
    if (result.ok) {
      setScanInput('');
      handleAddResultToast(result, code, options);
      if (!options.stayOpen) refocusScanner();
      return;
    }

    if (result.reason === 'not_found') {
      const topMatch = rankProductsForSearch(products, code)[0];
      if (topMatch) {
        const matchResult = dispatch(tryAddProductToCart(topMatch, 1));
        setScanInput('');
        handleAddResultToast(matchResult, code, options);
        if (!options.stayOpen) refocusScanner();
        return;
      }
      setScanInput('');
      handleAddResultToast(result, code, options);
    }
  };

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return undefined;

    const onKeyDown = (event) => {
      const activeTag = document?.activeElement?.tagName?.toLowerCase();
      const isOtherInputFocused =
        (activeTag === 'input' || activeTag === 'textarea') &&
        document.activeElement !== scanInputRef.current;

      if (
        isOtherInputFocused ||
        paymentModalOpen ||
        quickAddOpen ||
        cameraModalOpen ||
        parkedModalOpen
      ) {
        return;
      }

      if (document.activeElement === scanInputRef.current) return;

      const now = Date.now();
      const buf = webScanBufferRef.current;
      if (now - buf.lastTime > 120) buf.chars = '';
      buf.lastTime = now;

      if (event.key === 'Enter') {
        if (buf.chars.length >= 4) {
          event.preventDefault();
          const code = buf.chars;
          buf.chars = '';
          handleBarcodeSubmit(code);
        } else {
          buf.chars = '';
        }
        return;
      }

      if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
        buf.chars += event.key;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handleProductTap = (product) => {
    const result = dispatch(tryAddProductToCart(product, 1));
    handleAddResultToast(result);
    refocusScanner();
  };

  const handleQuickAddSave = async (productData) => {
    const created = await dispatch(saveProduct(productData));
    const addRes = dispatch(tryAddProductToCart(created, 1));
    handleAddResultToast(addRes);
    refocusScanner();
  };

  const handleCheckoutConfirm = async (paymentInfo) => {
    try {
      const tx = await dispatch(
        checkoutSale({
          ...paymentInfo,
          cashier: cashierName,
        })
      );
      setPaymentModalOpen(false);
      setMobileCartOpen(false);
      setActiveReceipt(tx);
      Toast.show({
        topOffset: 55,
        type: 'success',
        text1: `Sale ${tx.receiptNumber} completed`,
        text2:
          tx.paymentMethod === 'Utang'
            ? 'Added to the credit ledger.'
            : 'Inventory stock updated automatically.',
      });
    } catch (err) {
      Toast.show({
        topOffset: 55,
        type: 'error',
        text1: 'Checkout failed',
        text2: err?.message || 'Please check stock and payment amount.',
      });
    }
  };

  const categoryProducts = products.filter((item) => {
    if (selectedCategory === 'tingi') {
      if (!item.isTingi) return false;
    } else if (
      selectedCategory !== 'all' &&
      getCategoryId(item.category) !== selectedCategory
    ) {
      return false;
    }

    return true;
  });
  const searchMatches = rankProductsForSearch(products, scanInput);
  const filteredProducts = scanInput.trim() ? [] : categoryProducts;

  const cartTotals = computeCartTotals(cartState.items, {
    discountType: cartState.discountType,
    discountValue: cartState.discountValue,
    taxRate: cartState.taxRate,
    taxInclusive: cartState.taxInclusive,
  });

  const qtyInCartMap = new Map(
    cartState.items.map((line) => [line.productId, line.quantity])
  );

  const tingiCount = products.filter((p) => p.isTingi).length;

  const renderProductTile = ({ item }) => {
    const stockStatus = getStockStatus(item);
    const expStatus = getExpirationStatus(item.expirationDate);
    const stockColor = stockStatus.tone === 'out'
      ? colors.danger
      : stockStatus.tone === 'low'
        ? colors.warning
        : colors.success;
    const stockSurface = stockStatus.tone === 'out'
      ? colors.dangerSurface
      : stockStatus.tone === 'low'
        ? colors.warningSurface
        : colors.successSurface;
    const expColor = expStatus?.tone === 'warn' ? colors.warning : colors.danger;
    const expSurface = expStatus?.tone === 'warn' ? colors.warningSurface : colors.dangerSurface;
    const inCartQty = qtyInCartMap.get(item.id) || 0;
    const outOfStock = item.countInStock <= 0;
    const firstTier =
      Array.isArray(item.priceTiers) && item.priceTiers.length > 0
        ? item.priceTiers[0]
        : null;

    return (
      <TactilePressable
        style={[
          styles.tile,
          gridColumns >= 8 && styles.tileDense,
          outOfStock && styles.tileDisabled,
        ]}
        accessibilityRole="button"
        accessibilityLabel={`Add ${item.name} to cart. ${item.countInStock} available.`}
        onPress={() => handleProductTap(item)}
      >
        <View style={styles.tileTopRow}>
          <View style={[styles.stockPill, { backgroundColor: stockSurface }]}>
            <Text style={[styles.stockPillText, { color: stockColor }]} numberOfLines={1}>
              {outOfStock ? 'OUT' : `${item.countInStock} left`}
            </Text>
          </View>
          {inCartQty > 0 && (
            <View style={styles.inCartBadge}>
              <Text style={styles.inCartText} numberOfLines={1}>x{inCartQty}</Text>
            </View>
          )}
        </View>

        <ProductImage
          uri={item.image}
          style={styles.tileImage}
          resizeMode="contain"
        />

        <Text style={styles.tileName} numberOfLines={2}>
          {item.name}
        </Text>

        <View style={styles.tagRow}>
          {item.isTingi && (
            <View style={styles.tingiTag}>
              <Text style={styles.tingiTagText}>Piece</Text>
            </View>
          )}
          {firstTier && (
            <View style={styles.tierTag}>
              <Text style={styles.tierTagText} numberOfLines={1}>
                {firstTier.minQty} for {formatCurrency(firstTier.bundlePrice, currencySymbol)}
              </Text>
            </View>
          )}
          {expStatus && expStatus.tone !== 'ok' && (
            <View style={[styles.expTag, { backgroundColor: expSurface }]}>
              <Text style={[styles.expTagText, { color: expColor }]} numberOfLines={1}>
                {expStatus.label}
              </Text>
            </View>
          )}
        </View>

        <View style={styles.tileFooter}>
          <Text
            style={[styles.tilePrice, gridColumns >= 8 && styles.tilePriceDense]}
            numberOfLines={1}
          >
            {formatCurrency(item.price, currencySymbol)}
          </Text>
          <View style={styles.addAction}>
            <Text style={styles.addActionText}>Add</Text>
          </View>
        </View>
      </TactilePressable>
    );
  };

  const catalogPane = (
    <View style={styles.catalogPane}>
      {/* Barcode & Search Bar */}
      <View       style={styles.scannerBar}>
        <View style={styles.searchWrap}>
          <Ionicons name="barcode-outline" size={20} color={colors.primary} />
          <TextInput
            ref={scanInputRef}
            style={styles.searchInput}
            value={scanInput}
            onChangeText={setScanInput}
            onSubmitEditing={() => handleBarcodeSubmit()}
            blurOnSubmit={false}
            autoFocus={Platform.OS === 'web'}
            returnKeyType="done"
            placeholder="Scan barcode or search by name / SKU..."
            placeholderTextColor={colors.secondaryText}
          />
          {!!scanInput && (
            <TouchableOpacity onPress={() => setScanInput('')}>
              <Ionicons name="close-circle" size={18} color={colors.secondaryText} />
            </TouchableOpacity>
          )}
        </View>

        <TouchableOpacity style={styles.scanBtn} onPress={() => setCameraModalOpen(true)}>
          <Ionicons name="camera-outline" size={20} color={colors.primaryText} />
          {isWide && <Text style={styles.scanBtnText}>Camera</Text>}
        </TouchableOpacity>

        {parkedCarts.length > 0 && (
          <TouchableOpacity
            style={styles.parkedBtn}
            onPress={() => setParkedModalOpen(true)}
          >
            <Ionicons name="pause-outline" size={18} color={colors.warning} />
            <Text style={styles.parkedBtnText}>{parkedCarts.length}</Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity
          style={[styles.lockBtn, scannerLock && styles.lockBtnActive]}
          onPress={() => setScannerLock((prev) => !prev)}
        >
          <Ionicons
            name={scannerLock ? 'lock-closed-outline' : 'lock-open-outline'}
            size={18}
            color={scannerLock ? colors.primary : colors.secondaryText}
          />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.helpBtn}
          onPress={() => setShowSampleCodes((prev) => !prev)}
        >
          <Ionicons name="flash-outline" size={18} color={colors.info} />
        </TouchableOpacity>
      </View>

      {scanInput.trim() && searchMatches.length > 0 && (
        <View style={styles.suggestionList}>
          {searchMatches.slice(0, 6).map((item) => {
            const stockStatus = getStockStatus(item);
            return (
              <TactilePressable
                key={item.id}
                style={styles.suggestionRow}
                onPress={() => {
                  handleProductTap(item);
                  setScanInput('');
                }}
              >
                <ProductImage uri={item.image} style={styles.suggestionImage} />
                <View style={styles.suggestionInfo}>
                  <Text style={styles.suggestionName} numberOfLines={1}>
                    {item.name}
                  </Text>
                  <Text
                    style={[
                      styles.suggestionStock,
                      {
                        color: stockStatus.tone === 'out'
                          ? colors.danger
                          : stockStatus.tone === 'low'
                            ? colors.warning
                            : colors.success,
                      },
                    ]}
                    numberOfLines={1}
                  >
                    {item.countInStock} available
                  </Text>
                </View>
                <Text style={styles.suggestionPrice}>
                  {formatCurrency(item.price, currencySymbol)}
                </Text>
                <Ionicons name="add-circle" size={24} color={colors.primary} />
              </TactilePressable>
            );
          })}
        </View>
      )}

      {showSampleCodes && (
        <View style={styles.sampleStrip}>
          <Text style={styles.sampleLabel}>Quick Test Scans (tap to simulate scan):</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {products.slice(0, 5).map((p) => (
                <TouchableOpacity
                  key={p.id}
                  style={styles.sampleChip}
                  onPress={() => handleBarcodeSubmit(p.barcode)}
                >
                  <Text style={styles.sampleChipText}>
                    {p.name} ({p.barcode})
                  </Text>
                </TouchableOpacity>
              ))}
              <TouchableOpacity
                style={[styles.sampleChip, { backgroundColor: colors.warningSurface }]}
                onPress={() => handleBarcodeSubmit('9990001112223')}
              >
                <Text style={[styles.sampleChipText, { color: colors.warning }]}>
                  Unknown Barcode
                </Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      )}

      {/* Category & Tingi Quick-Tap Filter */}
      <View style={styles.catRow}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <TouchableOpacity
            style={[styles.catChip, selectedCategory === 'all' && styles.catChipActive]}
            onPress={() => setSelectedCategory('all')}
          >
            <Text style={[styles.catText, selectedCategory === 'all' && styles.catTextActive]}>
              All ({products.length})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.catChip,
              selectedCategory === 'tingi' && styles.tingiChipActive,
            ]}
            onPress={() => setSelectedCategory('tingi')}
          >
            <Text
              style={[
                styles.catText,
                selectedCategory === 'tingi' && styles.catTextActive,
              ]}
            >
              Piece Sales ({tingiCount})
            </Text>
          </TouchableOpacity>

          {categories.map((cat) => {
            const active = selectedCategory === cat.id;
            return (
              <TouchableOpacity
                key={cat.id}
                style={[styles.catChip, active && styles.catChipActive]}
                onPress={() => setSelectedCategory(cat.id)}
              >
                <Text style={[styles.catText, active && styles.catTextActive]}>
                  {cat.name}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Bento Product Grid */}
      {scanInput.trim() ? (
        searchMatches.length === 0 && (
          <View style={styles.emptyCatalog}>
            <Ionicons name="cube-outline" size={40} color={colors.secondaryText} />
            <Text style={styles.emptyCatalogText}>No matching products</Text>
          </View>
        )
      ) : (
        <FlatList
          key={`product-grid-${gridColumns}`}
          data={filteredProducts}
          numColumns={gridColumns}
          keyExtractor={(item) => item.id}
          renderItem={renderProductTile}
          columnWrapperStyle={styles.gridRow}
          contentContainerStyle={{ paddingBottom: isWide ? 20 : 96, gap: 8 }}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <View style={styles.emptyCatalog}>
              <Ionicons name="cube-outline" size={40} color={colors.secondaryText} />
              <Text style={styles.emptyCatalogText}>No matching products</Text>
            </View>
          }
        />
      )}
    </View>
  );

  return (
    <View style={styles.screen}>
      <View style={[styles.body, isWide && styles.bodyWide]}>
        {catalogPane}
        {isWide && (
          <View style={styles.cartPane}>
            <CartPanel onCheckoutPress={() => setPaymentModalOpen(true)} />
          </View>
        )}
      </View>

      {/* Sticky mobile bottom Cashier bar */}
      {!isWide && (
        <View style={[styles.mobileBar, { bottom: Math.max(10, insets.bottom + 8) }]}>
          <TouchableOpacity
            style={styles.mobileBillInfo}
            onPress={() => setMobileCartOpen(true)}
          >
            <View style={styles.mobileCountPill}>
              <Text style={styles.mobileCountText}>{cartTotals.itemCount}</Text>
            </View>
            <View>
              <Text style={styles.mobileBarTitle}>Open Cart</Text>
              <Text style={styles.mobileBarTotal}>
                {formatCurrency(cartTotals.total, currencySymbol)}
              </Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.mobilePayBtn,
              cartTotals.items.length === 0 && { backgroundColor: colors.secondaryText },
            ]}
            disabled={cartTotals.items.length === 0}
            onPress={() => setPaymentModalOpen(true)}
          >
            <Text style={styles.mobilePayText}>Checkout</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Mobile full-screen Cashier Modal */}
      <Modal
        visible={mobileCartOpen}
        animationType="slide"
        onRequestClose={() => setMobileCartOpen(false)}
      >
        <View
          style={[
            styles.mobileModalWrap,
            { paddingTop: Math.max(40, insets.top), paddingBottom: Math.max(12, insets.bottom) },
          ]}
        >
          <View style={styles.mobileModalTop}>
            <Text style={styles.mobileModalHeading}>Current Cart</Text>
            <TouchableOpacity onPress={() => setMobileCartOpen(false)}>
              <Ionicons name="close" size={26} color={colors.text} />
            </TouchableOpacity>
          </View>
          <CartPanel
            compact
            onCheckoutPress={() => {
              setMobileCartOpen(false);
              setPaymentModalOpen(true);
            }}
          />
        </View>
      </Modal>

      {/* Parked Carts Modal */}
      <Modal
        visible={parkedModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setParkedModalOpen(false)}
      >
        <View style={styles.parkedBackdrop}>
          <View style={styles.parkedCard}>
            <View style={styles.mobileModalTop}>
              <Text style={styles.mobileModalHeading}>Parked Carts (Hold)</Text>
              <TouchableOpacity onPress={() => setParkedModalOpen(false)}>
                <Ionicons name="close" size={24} color={colors.text} />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 340 }}>
              {parkedCarts.map((park) => {
                const count = (park.cartState?.items || []).reduce(
                  (s, i) => s + (i.quantity || 1),
                  0
                );
                return (
                  <View key={park.id} style={styles.parkRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.parkTitle}>{park.label}</Text>
                      <Text style={styles.parkSub}>
                        {count} unit(s) • {new Date(park.createdAt).toLocaleTimeString()}
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={styles.resumeBtn}
                      onPress={() => {
                        dispatch(resumeParkedCart(park));
                        setParkedModalOpen(false);
                      }}
                    >
                      <Text style={styles.resumeBtnText}>Resume</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => dispatch(discardParkedCart(park.id))}
                    >
                      <Ionicons name="trash-outline" size={18} color={colors.danger} />
                    </TouchableOpacity>
                  </View>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>

      <BarcodeScannerModal
        visible={cameraModalOpen}
        allowMultiScan={true}
        onClose={() => {
          setCameraModalOpen(false);
          refocusScanner();
        }}
        onScanned={(code, meta) => handleBarcodeSubmit(code, meta)}
        title="Scan Item Barcode"
      />

      <PaymentModal
        visible={paymentModalOpen}
        total={cartTotals.total}
        currencySymbol={currencySymbol}
        onClose={() => setPaymentModalOpen(false)}
        onConfirm={handleCheckoutConfirm}
      />

      <ReceiptModal
        visible={Boolean(activeReceipt)}
        transaction={activeReceipt}
        currencySymbol={currencySymbol}
        onClose={() => {
          setActiveReceipt(null);
          refocusScanner();
        }}
      />

      {authContext.role === 'admin' && (
        <QuickProductModal
          visible={quickAddOpen}
          initialBarcode={unknownBarcode}
          categories={categories}
          onClose={() => setQuickAddOpen(false)}
          onSave={handleQuickAddSave}
        />
      )}
    </View>
  );
};

const createStyles = (colors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  body: { flex: 1, padding: 12 },
  bodyWide: { flexDirection: 'row', gap: 14 },
  catalogPane: { flex: 3 },
  cartPane: { flex: 2, minWidth: 330, maxWidth: 450 },
  scannerBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  searchWrap: {
    flex: 1,
    minWidth: 180,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.border,
    paddingHorizontal: 12,
    height: 48,
  },
  searchInput: { flex: 1, minWidth: 0, fontSize: 16, color: colors.text, paddingVertical: 6 },
  scanBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 48,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: colors.primary,
  },
  scanBtnText: { color: colors.primaryText, fontWeight: '700', fontSize: 13 },
  parkedBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 48,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: colors.warningSurface,
    borderWidth: 1,
    borderColor: colors.warning,
  },
  parkedBtnText: { fontWeight: '800', color: colors.warning, fontSize: 13 },
  lockBtn: {
    height: 48,
    width: 44,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lockBtnActive: { backgroundColor: colors.primarySurface, borderColor: colors.primary },
  helpBtn: {
    height: 48,
    width: 44,
    borderRadius: 12,
    backgroundColor: colors.infoSurface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sampleStrip: {
    backgroundColor: colors.surface,
    borderRadius: 10,
    padding: 10,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: colors.border,
  },
  sampleLabel: { fontSize: 11, fontWeight: '700', color: colors.secondaryText, marginBottom: 6 },
  sampleChip: {
    backgroundColor: colors.infoSurface,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
  },
  sampleChipText: { fontSize: 11, fontWeight: '600', color: colors.info },
  catRow: { marginBottom: 10 },
  catChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    marginRight: 8,
  },
  catChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  tingiChipActive: { backgroundColor: colors.warningAction, borderColor: colors.warningAction },
  catText: { fontSize: 12, fontWeight: '700', color: colors.text },
  catTextActive: { color: colors.primaryText },
  tile: {
    flex: 1,
    minWidth: 0,
    minHeight: 132,
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.border,
    justifyContent: 'space-between',
  },
  tileDense: { padding: 6, minHeight: 124 },
  gridRow: { gap: 6 },
  tileDisabled: { opacity: 0.55 },
  tileTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minWidth: 0,
    flexShrink: 1,
    marginBottom: 4,
  },
  stockPill: { flexShrink: 0, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10 },
  stockPillText: { fontSize: 10, fontWeight: '800', fontVariant: ['tabular-nums'] },
  inCartBadge: {
    backgroundColor: colors.primary,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  inCartText: { color: colors.primaryText, fontSize: 11, fontWeight: '800' },
  tileImage: {
    width: '100%',
    aspectRatio: 1,
    marginVertical: 4,
    borderRadius: 8,
    backgroundColor: colors.mutedSurface,
  },
  tileName: {
    width: '100%',
    minWidth: 0,
    fontSize: 14,
    fontWeight: '800',
    color: colors.text,
    minHeight: 36,
  },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 4 },
  tingiTag: { backgroundColor: colors.warningSurface, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  tingiTagText: { fontSize: 10, fontWeight: '700', color: colors.warning },
  tierTag: { backgroundColor: colors.successSurface, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  tierTagText: { fontSize: 10, fontWeight: '700', color: colors.success },
  expTag: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  expTagText: { fontSize: 10, fontWeight: '700' },
  tileFooter: {
    width: '100%',
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
    marginTop: 6,
  },
  tilePrice: {
    minWidth: 0,
    flexShrink: 1,
    fontSize: 18,
    fontWeight: '900',
    color: colors.primary,
    fontVariant: ['tabular-nums'],
  },
  tilePriceDense: { fontSize: 13 },
  addAction: {
    flexShrink: 0,
    minWidth: 32,
    minHeight: 30,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    backgroundColor: colors.primarySurface,
    borderRadius: 7,
  },
  addActionText: { color: colors.primary, fontSize: 10, fontWeight: '800' },
  suggestionList: {
    maxHeight: 290,
    marginBottom: 8,
    padding: 4,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    gap: 4,
  },
  suggestionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 8,
    minHeight: 56,
    borderRadius: 8,
    backgroundColor: colors.surface,
  },
  suggestionImage: { width: 42, height: 42, borderRadius: 6 },
  suggestionInfo: { flex: 1, minWidth: 0 },
  suggestionName: { color: colors.text, fontSize: 13, fontWeight: '800' },
  suggestionStock: { fontSize: 11, fontWeight: '700', marginTop: 3 },
  suggestionPrice: {
    color: colors.primary,
    fontSize: 14,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  emptyCatalog: { alignItems: 'center', justifyContent: 'center', paddingVertical: 48 },
  emptyCatalogText: { color: colors.secondaryText, marginTop: 8, fontWeight: '600' },
  mobileBar: {
    position: 'absolute',
    bottom: 10,
    left: 12,
    right: 12,
    backgroundColor: colors.surface,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    elevation: 8,
  },
  mobileBillInfo: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  mobileCountPill: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mobileCountText: { color: colors.primaryText, fontWeight: '800', fontSize: 15 },
  mobileBarTitle: { color: colors.secondaryText, fontSize: 11, fontWeight: '600' },
  mobileBarTotal: { color: colors.text, fontSize: 18, fontWeight: '900' },
  mobilePayBtn: {
    backgroundColor: colors.primary,
    paddingHorizontal: 22,
    minHeight: 48,
    justifyContent: 'center',
    borderRadius: 12,
  },
  mobilePayText: { color: colors.primaryText, fontWeight: '800', fontSize: 15 },
  mobileModalWrap: { flex: 1, backgroundColor: colors.background, padding: 12, paddingTop: 40 },
  mobileModalTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  mobileModalHeading: { fontSize: 20, fontWeight: '800', color: colors.text },
  parkedBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  parkedCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 18,
  },
  parkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  parkTitle: { fontSize: 14, fontWeight: '700', color: colors.text },
  parkSub: { fontSize: 11, color: colors.secondaryText, marginTop: 2 },
  resumeBtn: {
    backgroundColor: colors.primary,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  resumeBtnText: { color: colors.primaryText, fontWeight: '700', fontSize: 12 },
});

export default POSRegister;
