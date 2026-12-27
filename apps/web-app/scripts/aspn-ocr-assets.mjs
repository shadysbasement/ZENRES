import {createRequire} from 'node:module';
import {copyFileSync,mkdirSync} from 'node:fs';
import {basename} from 'node:path';
const resolve=createRequire(import.meta.url).resolve;
mkdirSync('static/aspn-ocr',{recursive:true});
for(const asset of [
 'tesseract.js/dist/worker.min.js',
 'tesseract.js-core/tesseract-core-lstm.wasm.js',
 '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz'
])copyFileSync(resolve(asset),'static/aspn-ocr/'+basename(asset));
