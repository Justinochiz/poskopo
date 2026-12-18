import { Platform, Share } from 'react-native';
import Toast from 'react-native-toast-message';
import * as Print from 'expo-print';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';

const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const wrapPrintDocument = (title, bodyHtml, paperFormat = 'a4') => {
  const pageSize = {
    a4: 'A4 portrait',
    letter: 'Letter portrait',
    thermal80: '80mm auto',
    thermal58: '58mm auto',
  }[paperFormat] || 'A4 portrait';
  const pageMargin = paperFormat.startsWith('thermal') ? '2mm' : '12mm';

  return `
<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(title)}</title>
    <style>
      * { box-sizing: border-box; }
      body { margin: 0; padding: 24px; color: #111; background: #fff; font-family: Arial, sans-serif; }
      .header { border-bottom: 2px solid #111; padding-bottom: 10px; margin-bottom: 14px; }
      .header h1 { margin: 0 0 4px; font-size: 20px; }
      .header p { margin: 0; font-size: 11px; color: #333; }
      .summary-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; margin-bottom: 16px; }
      .box { border: 1px solid #555; padding: 8px; }
      .box span { display: block; font-size: 9px; text-transform: uppercase; }
      .box strong { display: block; font-size: 13px; margin-top: 4px; }
      h2 { margin: 14px 0 6px; font-size: 13px; }
      table { width: 100%; border-collapse: collapse; table-layout: fixed; font-size: 9px; }
      th, td { border-bottom: 1px solid #999; padding: 5px 4px; text-align: left; overflow-wrap: anywhere; }
      th { border-top: 1px solid #555; border-bottom: 1px solid #555; font-weight: 700; }
      .totals-row, .thermal-item { break-inside: avoid; page-break-inside: avoid; }
      .thermal-layout { display: none; }
      @page { size: ${pageSize}; margin: ${pageMargin}; }
      @media print {
        body { padding: 0; color: #000; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        .header, .box, th, td { color: #000 !important; background: #fff !important; }
        .sales-table tr, .payment-table tr, .box { break-inside: avoid; page-break-inside: avoid; }
        thead { display: table-header-group; }
        tfoot { display: table-row-group; }
        body[data-paper-format^="thermal"] { font-size: 10px; }
        body[data-paper-format^="thermal"] .summary-layout { display: none; }
        body[data-paper-format^="thermal"] .thermal-layout { display: block; }
        body[data-paper-format^="thermal"] .header h1 { font-size: 14px; }
        body[data-paper-format^="thermal"] .header p { font-size: 9px; }
        body[data-paper-format^="thermal"] .thermal-layout p { margin: 3px 0; }
        body[data-paper-format^="thermal"] .thermal-item { border-bottom: 1px dashed #555; padding: 5px 0; font-size: 9px; overflow-wrap: anywhere; }
        body[data-paper-format^="thermal"] .thermal-item strong { display: block; font-size: 10px; }
      }
    </style>
  </head>
  <body data-paper-format="${escapeHtml(paperFormat)}">${bodyHtml}</body>
</html>`;
};

export const printReportHtml = async ({
  title,
  bodyHtml,
  fallbackText,
  paperFormat = 'a4',
}) => {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof document !== 'undefined') {
    const html = wrapPrintDocument(title, bodyHtml, paperFormat);
    const popup = window.open('', '_blank', 'width=900,height=700');
    if (popup) {
      popup.document.open();
      popup.document.write(html);
      popup.document.close();
      popup.focus();
      setTimeout(() => {
        popup.print();
      }, 250);
      return true;
    }

    // Fallback via hidden iframe if popup blocker blocked window.open
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);
    const doc = iframe.contentWindow?.document;
    if (doc) {
      doc.open();
      doc.write(html);
      doc.close();
      setTimeout(() => {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
        setTimeout(() => document.body.removeChild(iframe), 1000);
      }, 250);
      return true;
    }
  }

  try {
    await Print.printAsync({
      html: wrapPrintDocument(title, bodyHtml, paperFormat),
    });
    return true;
  } catch (printError) {
    try {
      const shareResult = await Share.share({
        title,
        message: fallbackText || title,
      });
      if (shareResult.action === Share.sharedAction) {
        Toast.show({
          topOffset: 55,
          type: 'info',
          text1: 'Print preview unavailable',
          text2: 'Report text shared instead.',
        });
      }
    } catch (shareError) {
      Toast.show({
        topOffset: 55,
        type: 'error',
        text1: 'Could not print or share report',
        text2: `${printError?.message || 'Print failed.'} ${shareError?.message || 'Sharing failed.'}`,
      });
      return false;
    }
    return false;
  }
};

export const exportCsvFile = async ({ filename, csvContent }) => {
  if (Platform.OS === 'web' && typeof document !== 'undefined' && typeof Blob !== 'undefined') {
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    Toast.show({
      topOffset: 55,
      type: 'success',
      text1: `Exported ${filename}`,
    });
    return;
  }

  try {
    const directory = FileSystem.cacheDirectory || FileSystem.documentDirectory;
    if (!directory) throw new Error('A temporary folder is not available on this device.');

    const fileUri = `${directory}${filename}`;
    await FileSystem.writeAsStringAsync(fileUri, csvContent, {
      encoding: FileSystem.EncodingType.UTF8,
    });
    if (!(await Sharing.isAvailableAsync())) {
      throw new Error('File sharing is not available on this device.');
    }

    await Sharing.shareAsync(fileUri, {
      mimeType: 'text/csv',
      dialogTitle: filename,
      UTI: 'public.comma-separated-values-text',
    });
    Toast.show({
      topOffset: 55,
      type: 'success',
      text1: `Ready to share ${filename}`,
    });
    return true;
  } catch (error) {
    Toast.show({
      topOffset: 55,
      type: 'error',
      text1: 'Could not create or share CSV file',
      text2: error?.message || 'Please try again.',
    });
    return false;
  }
};
