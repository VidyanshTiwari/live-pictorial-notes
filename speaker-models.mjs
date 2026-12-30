import fs from 'node:fs';
import path from 'node:path';

export const speakerModels = {
  campplus: { label: '3D-Speaker CAM++', file: '3dspeaker_speech_campplus_sv_en_voxceleb_16k.onnx' },
  titanet: { label: 'NeMo TitaNet Small', file: 'nemo_en_titanet_small.onnx' }
};

export function availableSpeakerModels(root) {
  const models = path.join(root, 'models');
  if (!fs.existsSync(path.join(root, 'node_modules', 'sherpa-onnx-node')) ||
      !fs.existsSync(path.join(models, 'sherpa-onnx-pyannote-segmentation-3-0', 'model.onnx'))) return [];
  return Object.keys(speakerModels).filter(id => fs.existsSync(path.join(models, speakerModels[id].file)));
}
