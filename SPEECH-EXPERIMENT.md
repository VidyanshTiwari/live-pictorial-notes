# Browser speech experiment

## Scope

These are development measurements on four prepared synthetic English clips. All candidates used the same clips. They do not establish accuracy for real classrooms, Hindi-English code-switching, overlapping voices or phones. The clips were used in earlier experiments, so they are not a fresh final test set.

## Speech

The browser ran quantized Whisper Base and Small with automatic language detection, 15-second chunks and a short overlap. Results are word error rate, lower is better.

| Clip | Base | Small |
|---|---:|---:|
| Classroom | 0.0% | 9.0% |
| Classroom variant | 0.0% | 0.0% |
| Second classroom variant | 7.3% | 9.8% |
| Science | 41.0% | 39.3% |
| Equal-clip mean | 12.1% | 14.5% |

Total measured processing time across clips was approximately 112 seconds for Base and 435 seconds for Small on the test computer. These timings exclude model download and initialization. Base remains the default. Small remains selectable.

## Speaker separation

The existing WavLM window method and an experimental pyannote segmentation plus WavLM clustering prototype were scored on the same four clips using 20 ms frames, a 250 ms boundary collar and anonymous label matching.

| Clip | Existing window error | Prototype error |
|---|---:|---:|
| Classroom | 58.3% | 48.4% |
| Classroom variant | 49.0% | 65.1% |
| Second classroom variant | 21.9% | 55.0% |
| Science | 31.6% | 38.2% |
| Equal-clip mean | 40.2% | 51.7% |

The prototype was not promoted. It is an experimental combination, not the complete pyannote Community-1 pipeline. Window error does not measure word-to-speaker attribution in the interface. The updated interface uses word timestamps where available and preserves them when removing chunk overlap. Uncertain matches remain reviewable.

## Next validation

Use consented, independently annotated real meetings or public licensed research corpora. Evaluate unseen sessions, with separate English, Hindi, mixed-language, distant, noisy and overlapping conditions. Record formula exact matches, speaker-attributed word errors, live delay, review time and device memory. Test actual phone hardware before claiming mobile performance. Keep the baseline available until a candidate improves on the agreed criteria.

No new model was trained for this experiment. Browser inference runs on the device and downloads model weights on first use. Browser cache placement is controlled by the browser.
