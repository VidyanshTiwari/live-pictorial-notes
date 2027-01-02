# Speech evaluation

The evaluator scores model outputs locally. It does not record audio, run models, upload data or establish a model's accuracy without checked references.

## Prepare references

Use recordings you have permission to process. Keep audio and transcripts outside the public repository. Annotate speaker intervals in seconds from the start of each clip, including separate intervals for overlap. Independently check transcripts and formula notation against the audio. Record the same session ID for clips from one meeting. Assign whole sessions to development or test before tuning.

## Input

Save a JSON file outside the repository. Each model run must use the same recording and time origin. Formula IDs identify corresponding occurrences in the reference and prediction. Assign unmatched predicted formulas new IDs. Use the same notation convention on both sides.

~~~json
{
  "recordings": [{
    "id": "example-clip",
    "sessionId": "example-session",
    "split": "test",
    "durationSeconds": 4,
    "reference": {
      "verified": true,
      "transcript": "Water boils",
      "segments": [{"start": 0, "end": 2, "speaker": "A"}, {"start": 2, "end": 4, "speaker": "B"}],
      "formulas": [{"id": "f1", "text": "H₂O"}]
    },
    "runs": [{
      "model": "example-baseline",
      "transcript": "Water boils",
      "segments": [{"start": 0, "end": 2, "speaker": "X"}, {"start": 2, "end": 4, "speaker": "Y"}],
      "formulas": [{"id": "f1", "text": "H₂O"}],
      "processingSeconds": 2
    }]
  }]
}
~~~

Run from the project directory

```powershell
node tools/evaluate-speech.mjs C:\\Lectures\\evaluation.json test
```

## Interpret the report

- WER is substitutions, deletions and insertions divided by reference words. Unicode word tokens are lowercased. Numbers and scientific notation also need separate checking.
- DER scores speaker time with anonymous labels optimally matched per recording. It includes overlapping turns, uses 20 ms frames and no boundary forgiveness. This measures diarization, not teacher identification or word-to-speaker alignment.
- Formula exact recall counts matching occurrences divided by reference occurrences. Wrong, missing and extra predictions are reported separately. Whitespace is ignored, while case and notation are preserved.
- Real-time factor is processing seconds divided by recording seconds. It does not measure live caption delay.
- Compare models only on the same recordings and scoring settings. Missing recordings and unscored metrics are reported. Measure word-to-speaker alignment, role errors, live delay and review time separately before promoting a model.

The verification flag records an operator assertion. The evaluator cannot independently verify the annotations or prevent someone from tuning on test data.
