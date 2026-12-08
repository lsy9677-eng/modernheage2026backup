# Receipt OCR assets
Pinned distributions from the npm registry, verified against their published SHA-512 integrity:
- tesseract.js 6.0.1 (browser and worker; Apache 2.0)
- tesseract.js-core 6.0.0 (LSTM WebAssembly; Apache 2.0)
- @tesseract.js-data/kor 1.0.0 (4.0.0_best_int Korean model; upstream tesseract-ocr/tessdata_best, Apache 2.0)

These assets are loaded on demand, served from the same origin and used only for on-device OCR. Model data may be cached by the browser. The receipt image is not sent to a recognition service. Do not switch the loader to a third-party CDN.
