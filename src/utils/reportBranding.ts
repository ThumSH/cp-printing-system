import type ExcelJS from 'exceljs';

// Vite copies public/logo.png to the app root in dev and production builds.
export function companyLogoUrl(): string {
  return new URL(`${import.meta.env.BASE_URL}logo.svg`, window.location.href).href;
}

// ExcelJS supports an embedded base64 PNG in browser/Tauri workbooks.
// Fail explicitly if the logo is missing rather than exporting an unbranded report.
export async function addCompanyLogoToSheet(
  workbook: ExcelJS.Workbook,
  sheet: ExcelJS.Worksheet,
): Promise<void> {
  const response = await fetch(companyLogoUrl());
  if (!response.ok) {
    throw new Error('Company logo unavailable. Check public/logo.png.');
  }
  const blob = await response.blob();
  const signature = new Uint8Array(await blob.slice(0, 8).arrayBuffer());
  const pngSignature = [137, 80, 78, 71, 13, 10, 26, 10];
  if (!pngSignature.every((byte, index) => signature[index] === byte)) {
    throw new Error('The company logo must be a valid PNG file at public/logo.png.');
  }
  // Tauri may serve PNG bytes as application/octet-stream; normalize MIME for ExcelJS.
  const pngBlob = new Blob([await blob.arrayBuffer()], { type: 'image/png' });
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Unable to read public/logo.png.'));
    reader.onload = () => resolve(String(reader.result));
    reader.readAsDataURL(pngBlob);
  });
  const id = workbook.addImage({ base64: dataUrl, extension: 'png' });
  sheet.getRow(1).height = 59;
  sheet.addImage(id, { tl: { col: 0.12, row: 0.08 }, ext: { width: 80, height: 80 } });
}

// Wait briefly for the image before opening the system print/Save PDF dialog.
export function printWhenLogoReady(doc: Document, win: Window, cleanup: () => void): void {
  let started = false;
  const printOnce = () => {
    if (started) return;
    started = true;
    window.setTimeout(() => {
      try { win.focus(); win.print(); }
      catch { cleanup(); }
    }, 80);
  };
  const image = doc.getElementById('cp-report-logo') as HTMLImageElement | null;
  if (!image || image.complete) { printOnce(); return; }
  image.addEventListener('load', printOnce, { once: true });
  image.addEventListener('error', printOnce, { once: true });
  window.setTimeout(printOnce, 1800);
}
