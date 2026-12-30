$ErrorActionPreference = 'Stop'
$models = Join-Path $PSScriptRoot 'models'
New-Item -ItemType Directory -Force -Path $models | Out-Null
$archive = Join-Path $models 'segmentation.tar.bz2'
$seg = Join-Path $models 'sherpa-onnx-pyannote-segmentation-3-0/model.onnx'
$embedding = Join-Path $models 'nemo_en_titanet_small.onnx'
if (!(Test-Path $seg)) {
  Invoke-WebRequest 'https://github.com/k2-fsa/sherpa-onnx/releases/download/speaker-segmentation-models/sherpa-onnx-pyannote-segmentation-3-0.tar.bz2' -OutFile $archive
  & tar -xf $archive -C $models
  if ($LASTEXITCODE -ne 0) { throw 'Could not extract segmentation model.' }
  Remove-Item -LiteralPath $archive
}
if (!(Test-Path $embedding)) {
  Invoke-WebRequest 'https://github.com/k2-fsa/sherpa-onnx/releases/download/speaker-embedding-models/nemo_en_titanet_small.onnx' -OutFile $embedding
}
$preferred = Join-Path $models '3dspeaker_speech_campplus_sv_en_voxceleb_16k.onnx'
if (!(Test-Path $preferred)) {
  Invoke-WebRequest 'https://github.com/k2-fsa/sherpa-onnx/releases/download/speaker-recongition-models/3dspeaker_speech_campplus_sv_en_voxceleb_16k.onnx' -OutFile $preferred
}
& node (Join-Path $PSScriptRoot 'init-cache.mjs')
if ($LASTEXITCODE -ne 0) { throw 'Whisper download failed.' }
