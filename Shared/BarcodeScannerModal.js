import React, { useState, useEffect, useRef } from 'react';
import {
  Animated,
  Easing,
  Linking,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  Vibration,
  View,
  useWindowDimensions,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Ionicons } from '@expo/vector-icons';

const SCAN_TYPES = [
  'ean13',
  'ean8',
  'upc_a',
  'upc_e',
  'code128',
  'code39',
  'code93',
  'itf14',
  'codabar',
  'qr',
  'datamatrix',
];

const BarcodeScannerModal = ({
  visible,
  onClose,
  onScanned,
  title = 'Scan Barcode',
  allowMultiScan = false,
}) => {
  const [permission, requestPermission] = useCameraPermissions();
  const [manualCode, setManualCode] = useState('');
  const [torch, setTorch] = useState(false);
  const [facing, setFacing] = useState('back');
  const [multiScan, setMultiScan] = useState(false);
  const [lastScannedLabel, setLastScannedLabel] = useState('');
  const [cameraReady, setCameraReady] = useState(false);
  const { height: windowHeight } = useWindowDimensions();
  const cameraHeight = Math.min(280, Math.max(180, windowHeight * 0.32));

  const closingRef = useRef(false);
  const lastReadRef = useRef({ code: '', time: 0 });
  const laserAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible) {
      setTorch(false);
      setCameraReady(false);
      closingRef.current = false;
      return undefined;
    }

    closingRef.current = false;
    setManualCode('');
    setLastScannedLabel('');
    setMultiScan(false);
    lastReadRef.current = { code: '', time: 0 };

    if (Platform.OS !== 'web' && permission && !permission.granted && permission.canAskAgain) {
      requestPermission();
    }

    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(laserAnim, {
          toValue: 1,
          duration: 1500,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(laserAnim, {
          toValue: 0,
          duration: 1500,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [visible]);

  const handleClose = () => {
    setTorch(false);
    setCameraReady(false);
    onClose?.();
  };

  const handleCameraScan = ({ data }) => {
    const clean = String(data || '').trim();
    if (!clean || closingRef.current) return;

    const now = Date.now();
    // Prevent rapid duplicate reads of the same barcode while holding phone steady
    if (
      lastReadRef.current.code === clean &&
      now - lastReadRef.current.time < 1800
    ) {
      return;
    }
    // Global minimum debounce between distinct reads
    if (now - lastReadRef.current.time < 550) {
      return;
    }
    lastReadRef.current = { code: clean, time: now };

    if (Platform.OS !== 'web') {
      try {
        Vibration.vibrate(50);
      } catch {
        // ignore if vibration unavailable
      }
    }

    if (multiScan) {
      setLastScannedLabel(`Scanned: ${clean}`);
      onScanned?.(clean, { stayOpen: true });
      return;
    }

    closingRef.current = true;
    setTorch(false);
    onClose?.();
    // Wait for native Modal close transition before parent triggers any follow-up modal (e.g. QuickAdd)
    setTimeout(
      () => {
        onScanned?.(clean, { stayOpen: false });
      },
      Platform.OS === 'web' ? 20 : 240
    );
  };

  const handleManualSubmit = () => {
    const clean = manualCode.trim();
    if (!clean) return;
    setManualCode('');
    if (multiScan) {
      setLastScannedLabel(`Entered: ${clean}`);
      onScanned?.(clean, { stayOpen: true });
      return;
    }
    setTorch(false);
    onClose?.();
    setTimeout(
      () => {
        onScanned?.(clean, { stayOpen: false });
      },
      Platform.OS === 'web' ? 20 : 200
    );
  };

  const laserTranslateY = laserAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [10, 134],
  });

  const renderCameraBody = () => {
    if (!visible) return null;

    if (!permission) {
      return (
        <View style={styles.permissionBox}>
          <Ionicons name="hourglass-outline" size={32} color="#5EEAD4" />
          <Text style={styles.permissionText}>Preparing camera...</Text>
        </View>
      );
    }

    if (!permission.granted) {
      const canAsk = permission.canAskAgain;
      return (
        <View style={styles.permissionBox}>
          <View style={styles.permIconCircle}>
            <Ionicons name="camera-outline" size={34} color="#0F766E" />
          </View>
          <Text style={styles.permissionTitle}>Camera permission required</Text>
          <Text style={styles.permissionText}>
            {canAsk
              ? 'Allow camera access to scan product barcodes, or type the code below.'
              : 'Camera access was denied. Enable it in your device settings or type the barcode below.'}
          </Text>
          {canAsk ? (
            <TouchableOpacity style={styles.permBtn} onPress={requestPermission}>
              <Text style={styles.permBtnText}>Allow Camera</Text>
            </TouchableOpacity>
          ) : (
            Platform.OS !== 'web' && (
              <TouchableOpacity
                style={styles.permBtn}
                onPress={() => Linking.openSettings?.()}
              >
                <Text style={styles.permBtnText}>Open App Settings</Text>
              </TouchableOpacity>
            )
          )}
        </View>
      );
    }

    return (
      <View style={styles.cameraSection}>
        <View style={[styles.cameraWrap, { height: cameraHeight }]}>
          <CameraView
            style={styles.camera}
            facing={facing}
            enableTorch={torch && facing === 'back'}
            autofocus="on"
            barcodeScannerSettings={{ barcodeTypes: SCAN_TYPES }}
            onCameraReady={() => setCameraReady(true)}
            onBarcodeScanned={handleCameraScan}
          />

          <View style={styles.overlay} pointerEvents="none">
            <View style={styles.viewfinder}>
              <View style={[styles.corner, styles.tl]} />
              <View style={[styles.corner, styles.tr]} />
              <View style={[styles.corner, styles.bl]} />
              <View style={[styles.corner, styles.br]} />

              <Animated.View
                style={[
                  styles.laserLine,
                  { transform: [{ translateY: laserTranslateY }] },
                ]}
              />
            </View>

            <View style={styles.hintPill}>
              <Text style={styles.overlayHint} numberOfLines={2}>
                {cameraReady
                  ? 'Hold barcode steady inside frame'
                  : 'Starting camera lens...'}
              </Text>
            </View>

            {!!lastScannedLabel && (
              <View style={styles.scannedToast}>
                <Ionicons name="checkmark-circle" size={16} color="#34D399" />
                <Text style={styles.scannedToastText}>{lastScannedLabel}</Text>
              </View>
            )}
          </View>
        </View>

        <View style={styles.cameraControls}>
          {Platform.OS !== 'web' && (
            <TouchableOpacity
              style={[styles.ctrlBtn, torch && styles.ctrlBtnActive]}
              onPress={() => setTorch((prev) => !prev)}
            >
              <Ionicons
                name={torch ? 'flash' : 'flash-outline'}
                size={18}
                color="#FFFFFF"
              />
              <Text style={styles.ctrlText}>{torch ? 'Flash On' : 'Flash'}</Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            style={styles.ctrlBtn}
            onPress={() => setFacing((f) => (f === 'back' ? 'front' : 'back'))}
          >
            <Ionicons name="camera-reverse-outline" size={18} color="#FFFFFF" />
            <Text style={styles.ctrlText}>Flip</Text>
          </TouchableOpacity>

          {allowMultiScan && (
            <TouchableOpacity
              style={[styles.ctrlBtn, multiScan && styles.ctrlBtnActive]}
              onPress={() => setMultiScan((prev) => !prev)}
            >
              <Ionicons name="layers-outline" size={18} color="#FFFFFF" />
              <Text style={styles.ctrlText}>
                {multiScan ? 'Multi-Scan ON' : '1-Scan'}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={handleClose}>
      <View style={styles.backdrop}>
        <View style={[styles.card, { maxHeight: Math.max(220, windowHeight - 32) }]}>
          <ScrollView
            style={styles.cardScroll}
            contentContainerStyle={styles.cardContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.header}>
              <View style={styles.titleRow}>
                <View style={styles.titleIcon}>
                  <Ionicons name="barcode-outline" size={18} color="#0F766E" />
                </View>
                <View style={styles.titleCopy}>
                  <Text style={styles.title} numberOfLines={1}>{title}</Text>
                  <Text style={styles.subtitle} numberOfLines={1}>
                    Supports EAN-13, UPC, Code128 & QR
                  </Text>
                </View>
              </View>
              <TouchableOpacity
                onPress={handleClose}
                style={styles.closeBtn}
                accessibilityRole="button"
                accessibilityLabel="Close barcode scanner"
              >
                <Ionicons name="close" size={20} color="#F8FAFC" />
              </TouchableOpacity>
            </View>

            {renderCameraBody()}

            <View style={styles.manualSection}>
              <Text style={styles.manualLabel}>Manual Barcode / SKU Entry</Text>
              <View style={styles.manualRow}>
                <TextInput
                  style={styles.manualInput}
                  value={manualCode}
                  onChangeText={setManualCode}
                  onSubmitEditing={handleManualSubmit}
                  returnKeyType="done"
                  placeholder="Type barcode or SKU..."
                  placeholderTextColor="#94A3B8"
                />
                <TouchableOpacity
                  style={styles.manualBtn}
                  onPress={handleManualSubmit}
                  accessibilityRole="button"
                  accessibilityLabel="Submit barcode or SKU"
                >
                  <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
                </TouchableOpacity>
              </View>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.78)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  card: {
    width: '100%',
    maxWidth: 460,
    backgroundColor: '#0F172A',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    overflow: 'hidden',
  },
  cardScroll: { flexShrink: 1 },
  cardContent: { padding: 16 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  titleRow: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  titleCopy: { flex: 1, minWidth: 0 },
  titleIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#CCFBF1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 16, fontWeight: '800', color: '#FFFFFF' },
  subtitle: { fontSize: 11, color: '#94A3B8', marginTop: 1 },
  closeBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cameraSection: { gap: 8 },
  cameraWrap: {
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#020617',
    position: 'relative',
  },
  camera: { flex: 1 },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  viewfinder: {
    width: '82%',
    maxWidth: 300,
    height: 150,
    position: 'relative',
    backgroundColor: 'rgba(15, 118, 110, 0.06)',
  },
  corner: {
    position: 'absolute',
    width: 24,
    height: 24,
    borderColor: '#34D399',
  },
  tl: { top: 0, left: 0, borderTopWidth: 4, borderLeftWidth: 4, borderTopLeftRadius: 8 },
  tr: { top: 0, right: 0, borderTopWidth: 4, borderRightWidth: 4, borderTopRightRadius: 8 },
  bl: { bottom: 0, left: 0, borderBottomWidth: 4, borderLeftWidth: 4, borderBottomLeftRadius: 8 },
  br: { bottom: 0, right: 0, borderBottomWidth: 4, borderRightWidth: 4, borderBottomRightRadius: 8 },
  laserLine: {
    position: 'absolute',
    left: 10,
    right: 10,
    height: 2.5,
    borderRadius: 2,
    backgroundColor: '#34D399',
    shadowColor: '#34D399',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.95,
    shadowRadius: 8,
  },
  hintPill: {
    maxWidth: '94%',
    marginTop: 8,
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 14,
  },
  overlayHint: {
    color: '#E2E8F0',
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
  },
  scannedToast: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(6, 78, 59, 0.9)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  scannedToastText: { color: '#ECFDF5', fontSize: 12, fontWeight: '700' },
  cameraControls: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    minHeight: 48,
    paddingHorizontal: 4,
  },
  ctrlBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    minHeight: 44,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 18,
  },
  ctrlBtnActive: {
    backgroundColor: '#0F766E',
    borderColor: '#5EEAD4',
  },
  ctrlText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  permissionBox: {
    height: 240,
    borderRadius: 16,
    backgroundColor: '#1E293B',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  permIconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#CCFBF1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  permissionTitle: { fontSize: 16, fontWeight: '700', color: '#FFFFFF', marginTop: 12 },
  permissionText: {
    fontSize: 12,
    color: '#CBD5E1',
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 18,
  },
  permBtn: {
    marginTop: 14,
    backgroundColor: '#0F766E',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 12,
  },
  permBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  manualSection: { marginTop: 14 },
  manualLabel: { fontSize: 11, fontWeight: '700', color: '#94A3B8', marginBottom: 6 },
  manualRow: { flexDirection: 'row', gap: 8 },
  manualInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#FFFFFF',
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  manualBtn: {
    backgroundColor: '#0F766E',
    width: 48,
    minHeight: 48,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
});

export default BarcodeScannerModal;
