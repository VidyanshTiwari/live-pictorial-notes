import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { env, pipeline } from '@huggingface/transformers';
const root = path.dirname(fileURLToPath(import.meta.url));
env.localModelPath = path.join(root, 'models', 'whisper-cache') + path.sep;
await pipeline('automatic-speech-recognition', 'onnx-community/whisper-base', { dtype: 'q8', device: 'cpu' });
console.log('Whisper Base cache is ready.');
