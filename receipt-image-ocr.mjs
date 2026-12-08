let enginePromise;
const asset = name => new URL('./vendor/receipt-ocr-v1/' + name, import.meta.url).href;

function loadEngine() {
    if (!enginePromise) {
        enginePromise = new Promise((resolve, reject) => {
            const script = document.createElement('script');
            const fail = () => {
                clearTimeout(timer);
                script.remove();
                reject(new Error('OCR engine unavailable'));
            };
            const timer = setTimeout(fail, 15000);
            script.src = asset('tesseract.min.js');
            script.onload = () => {
                if (typeof window.Tesseract?.createWorker !== 'function') return fail();
                clearTimeout(timer);
                resolve(window.Tesseract);
            };
            script.onerror = fail;
            document.head.appendChild(script);
        }).catch(error => { enginePromise = null; throw error; });
    }
    return enginePromise;
}

// No upload: worker, language and core are served by this app and run on device.
// The input is a data URL from the image selected on this device.
export async function readReceiptImage(image, { signal } = {}) {
    const engine = await loadEngine();
    if (signal?.aborted) throw new Error('OCR canceled');
    let worker;
    let stop;
    let timer;
    let active = true;
    try {
        const limit = new Promise((_, reject) => {
            stop = () => reject(new Error('OCR canceled'));
            signal?.addEventListener('abort', stop, { once: true });
            timer = setTimeout(() => reject(new Error('OCR timed out')), 60000);
        });
        const run = async () => {
            worker = await engine.createWorker('kor', 1, {
                workerPath: asset('worker.min.js'),
                corePath: asset('tesseract-core-lstm.wasm.js'),
                langPath: asset('lang'),
                workerBlobURL: false,
                // Errors from model loading also need to reject the outer race.
                errorHandler: stop
            });
            if (!active) { await worker.terminate(); return ''; }
            await worker.setParameters({ tessedit_pageseg_mode: '6', preserve_interword_spaces: '1' });
            const { data } = await worker.recognize(image);
            return data.text;
        };
        return await Promise.race([run(), limit]);
    } finally {
        active = false;
        clearTimeout(timer);
        signal?.removeEventListener('abort', stop);
        if (worker) await worker.terminate().catch(() => {});
    }
}
