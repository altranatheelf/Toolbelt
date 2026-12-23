# toolbelt
- an installable PWA: index.html launcher + modules/<name>.html, each module one self-contained file; sw.js caches them for offline use, stamped by tools/stamp-sw.mjs; published by GitHub Pages from .github/workflows/pages.yml; adding a module = file in modules/, card in index.html, line in sw.js FILES (modules/mishear.html is the one built file: tools/build-mishear-web.mjs, run by the workflow)

# carousel sequencer
- measure and propose, never apply: nothing is placed, ordered or cut without a tap; the tool writes no captions and no thesis text of its own
- proposals come in the forms that get used, each by slot number with one reason, pinned slides never moved or cut:
  - Cuts: cut list + keep list on mechanical grounds only (weaker twin: softer, then more clipped; off its camera's baseline; face-hidden frames past 4); second-camera texture breaks flagged as a pair, both or neither
  - smallest fix: fewest moves (≤2) that clear one warning without adding another, each labelled with its rule, applied one at a time
  - bridge finder on a seam: tone between the sides, a scale unlike both, a camera matching one side
  - cover candidates: tagged with you in frame, not soft, shown at profile-grid thumbnail size
  - a full order only from Claude (Propose, artifact `sample` capability): never from an optimizer
- pacing rules are pivots and movement, not smoothness: never warn on a big jump; warn on flat runs (3+ slides within 0.06 median luma) and on a 1→2 with no pivot
- phone-frames epilogue is a per-post switch inside the fix proposals, not a preset
- workflow is cutting: load a pool of dozens to a couple hundred frames, then four passes with one decision each: Flags → Sweep (out) → Keep → Narrow to the target; late swaps must be one tap
- likely cuts are flagged, never applied: a badge on undecided frames only, ranked by confidence and capped at ~10% of the pool plus tight twins; only compound mechanical signals (weaker of a tight twin pair, pocket shot = near-black and flat, nothing in focus on a textured frame, much softer than its own camera, screenshot-shaped, tiny file); exposure and colour alone never flag; every flag carries a one-phrase reason and is dismissable
- tiers: Out / undecided / Keep / Hero; one gesture meaning per axis (↑ keep, ↓ out, ←→ next/prev), auto-advance after a decision, a persistent Undo; Survey and Compare drop back to undecided, never to Out
- a target count (default 20) is always visible as "kept / target"; never zoom to 100% during culling
- the cutting brain is on-device and embedded (tools/embed-ai.mjs): TF.js inline, MobileNetV2-0.35 scene embeddings and BlazeFace loaded from memory, spectral-residual saliency in plain JS; nothing is fetched at runtime; no aesthetic scorer (weak on good frames)
- narrowing a kept set proposes, never applies: scenes (one per scene is the rule), closest kept pairs by embedding similarity, and a farthest-first coverage pick to the target with heroes seeded and every drop naming the kept frame it is closest to; drops return to undecided
- scene reading runs after measuring, one frame at a time from the thumbnail, and is cached with the metrics; the page must work when the models fail to load
- default order = the order frames were added (carousels mix days, places and cameras; capture time is not a meaningful order)
- cameras (digicam 102_/103_, main camera IMG_, phone) are mixed on purpose: device is a label, never a warning
- colour/tone flags compare each frame with its own camera's median (carousel frames of that camera if 3+, else that camera's kept/undecided frames); set-wide numbers are shown, never flagged
- RAW previews are the camera's look, not the edit: excluded from colour checks and baselines
- video slides count toward the 20: placeholder slots, never measured
- a whole pool must go in with one pick: multi-select pickers, and a .zip (streamed, original names kept) for pickers limited to one
- filename (file number) visible on every card; never trust a picker's name without checking (Safari 17+ renames to tempImage….heic when accept lists HEIC: keep HEIC out of accept)
- everything local, images never leave the machine — one exception, on an explicit tap: Propose sends a small numbered contact sheet, the title and the tags to Claude
- ships as one self-contained html file (modules/carousel-sequencer.html); must work on iPhone Safari with a couple hundred frames
- max 20 slides
- fixtures: radar station set, expected flags in tests/expected.json

# ripper
- a Toolbelt module (modules/ripper.html, on the launcher) whose work runs in a local engine, `ripper serve` (modules/ripper, Python, AGPL-3.0), bound to 127.0.0.1 only and answering only the Toolbelt site origin and its own page (never `Access-Control-Allow-Origin: *`: any open website could otherwise read captures or start jobs); the page is the controls, nothing is hosted, nothing leaves the machine
- the module page and ripper/ui.html are the same file: edit modules/ripper.html and copy it over
- goals in order: the highest-fidelity stream that exists (audio-only over muxed; never DRC unless it is all there is, and say so; original track over auto-dubs; Opus over AAC at comparable bitrate; highest bitrate within a codec; original/lossless uploads win outright), then provenance (sidecar json+txt per output file, thumbnail, sha256, license shown prominently, verify)
- native = the chosen stream's bytes, container fixed only if needed; wav/flac = float32 at the source rate, 24-bit warns on overs, 16-bit TPDF dither noted, resample only on request with soxr precision 28; sections cut on decoded samples with handles; never normalise or limit
- quality report measures only: LUFS, LRA, true peak, sample peak, overs, bandwidth as a shelf relative to the mid-band, near-mono
- YouTube refuses data-centre IPs: live tests use Creative Commons items on the Internet Archive; YouTube specifics are verified on the person's machine with --cookies-from-browser
- no commercial music URLs in the repo; tests use synthetic audio and CC items


# mishear
- a local command-line mondegreen generator (modules/mishear, Python 3.12, AGPL-3.0): audio goes to speech models under bad listening conditions and what they heard is kept; it composes nothing, every line was produced by a speech model hearing audio; no LLM calls, no network at runtime (models download once into ~/.cache, offline after)
- library: faster-whisper (CTranslate2) on CPU, int8; chosen over whisper.cpp because its Python API gives word timestamps with per-word probability directly and the whole decode is reproducible from parameters; whisper.cpp is faster on Apple Silicon (Metal/CoreML) but that only buys speed, and the Python bindings don't expose word probabilities (see modules/mishear/README.md)
- never paraphrase, clean up or fix model output: nonsense stays nonsense, empty stays empty; the only text edit is stripping Whisper's leading space when a line is printed in the sheet
- deterministic: beam search (beam 5) at temperature 0, no fallback temperatures, condition_on_previous_text off, fixed noise seed, fixed cpu_threads; same input, same sheet; every parameter is recorded in sidecar.json (source path and sha256, duration, model repo + snapshot hash + library versions, exact ffmpeg argv and filter graph, language, task, seed, tool version, timestamp)
- an ear is (condition, model, language, task); one pure function per condition returns the ffmpeg filter graph, one function runs one ear, the sheet writer takes a list of hearings
- dissent aligns words across ears by time only (source timeline, tape/helium/backwards mapped back, a word joins a window when it starts within 0.6 s of its first word); a row needs two English-output ears hearing different things, native-script ears are shown but never decide; rows sort by the surest dissenter's mean word probability; lyrics (same-name .txt) are placed by matching their words once to the clean English ear and only mark ≠, never align
- pile = every distinct line once in first-occurrence order, no ranking
- source audio is never modified; degraded versions are 16 kHz mono temp files, deleted unless --keep
- silence: the model's own no-speech gate (no_speech_threshold 0.6, log_prob_threshold off) decides; no VAD; no placeholder text in an empty sheet
- test fixtures: only recordings the owner made; nothing commercial anywhere; tests/fixtures/standin.wav is a labelled synthetic stand-in (tools/make_standin.py) until a real 20-second recording replaces it
- ffmpeg/ffprobe come from Homebrew; if missing the tool prints `brew install ffmpeg` and exits 2
- the Toolbelt module (modules/mishear.html, on the launcher) runs entirely on the device, phone included: built, not committed, by tools/build-mishear-web.mjs from modules/mishear-web (src/dsp.mjs = the nine conditions ported from ffmpeg 6.1 and tested against ffmpeg's renders, src/sheet.mjs = dissent + sheet byte-identical to the Python engine on tests/parity.json, src/ears.mjs = Whisper through transformers.js 4.3.1 with per-word probability from the decoder softmax, cross-attention word timestamps, greedy decoding, the model's own no-speech gate, 30 s windows); transformers.js 4.3.1 is fetched at build time with a pinned sha256 and inlined (imported from a blob URL), the ONNX runtime comes pinned from jsDelivr and sw.js caches it, models download once from onnx-community/whisper-*_timestamped into the browser cache; WebGPU when the browser has it, else WASM; the sheet, sidecar and ears save as one .zip and are kept in IndexedDB; the page renders sheet.md into DOM nodes, never innerHTML
- the Mac engine `mishear serve` (127.0.0.1:8766 only, answering only the Toolbelt site origin and its own page, `--origin` adds one; uploads in ./inbox, sheets in ./sheets) serves its own controls page, mishear/ui.html; it is the faster path (beam search, small/medium)
- phones (iPhone, iPad, Android) always get the CPU path and the 8-bit model files (base q8 = 77 MB); the GPU is an opt-in switch there: WebKit killed the tab ("A problem repeatedly occurred") on an iPhone running iOS 26 when the page picked WebGPU with the 291 MB fp32 base model
- web engine differences to state, never hide: greedy decoding instead of beam 5; conditions run at 16 kHz after decoding instead of at the source rate; the resampler for tape/helium is a Lanczos kernel, not swresample (same operation, not the same bytes)
- things that went wrong (append here):
  - faster-whisper 1.2.1 with PyAV 19 fails on `av.open(..., metadata_errors=...)`; mishear never hands faster-whisper a file: ffmpeg renders every condition to 16 kHz mono PCM and the samples go in as a numpy array
  - tiny hears " You" in digital silence (no_speech_prob 0.80, avg_logprob -0.93): the default whisper gate keeps it because the logprob override wins, so the gate runs on no_speech_prob alone
  - ffmpeg `pan=mono|c0=0.5*c0-0.5*c1` on a mono file silently ignores c1 and outputs the mono at half level, not a side channel; sideways on mono must be handled explicitly
  - the CLI must record the resolved source path: a relative path in the ffmpeg argv is not reproducible from another directory
  - both engines answered `Access-Control-Allow-Origin: *` on 127.0.0.1, so any website open in a browser could list sheets, read them and plant uploads; engines now echo only an allowed Origin and refuse the rest, and the pages find the engine by probing `/api/health` instead of assuming a port
  - `acrusher=bits=6:mix=1` was a no-op: in acrusher's bit reduction mix=1 keeps the dry input and mix=0 is fully crushed (af_acrusher.c: `k += (in - k) * mix`); the crushed ear heard exactly what clean heard until a byte comparison of the renders showed it; a condition's render must be checked against clean, not just that ffmpeg accepted the filter
  - GitHub push protection reads a class name inside transformers.min.js as a Mistral API key and refuses any push carrying the bundle, even with that name split; so neither the bundle nor the built page is committed: tools/build-mishear-web.mjs fetches transformers.js by version with a pinned sha256 into the gitignored modules/mishear-web/vendor/ and writes the gitignored modules/mishear.html, and the Pages workflow runs it before stamping sw.js
  - transformers.js tiny at q8 hears garbage where fp32 hears the stand-in almost like faster-whisper; quantisation choices must be checked by listening, not assumed (defaults: tiny fp32, base q8 on WASM / fp32 on WebGPU)
  - ffmpeg's lfg init reuses its 16-byte scratch buffer across MD5 rounds (bytes 5..15 carry the previous digest); zeroing it each round gives a different noise stream, which only a sample-for-sample comparison with anoisesrc caught
  - a second `license` line was added to pyproject.toml without reading it and pushed on the strength of a stale editable install; run `pip install -e .` and read the file before committing packaging changes

# rooms
- a Toolbelt module (modules/rooms.html, on the launcher), one self-contained file that runs entirely on the device, phone included: no fonts, scripts or anything else from another host, nothing fetched, recordings never uploaded
- what it does: a recording of one loud short sound made in a room, or of the built-in sweep played there, becomes that room's impulse response; the page shows it, plays any other recording or the live microphone through it (ConvolverNode), and saves it as a 24-bit WAV at the recording's own rate
- measure and report, never dress up: the test room and test sound are computed and always labelled as computed, never named like a place; the verdict line reports dB above the noise and clipping in plain words; decay time is an estimate and is called one
- the signal math is `<script id="core">` (no DOM, no Web Audio); tests/lib/rooms.mjs lifts it out so tests/rooms.test.mjs runs the code that ships
- cutting a room out (`takeRoom`): start at the first arrival of the loudest event (first sample within 20 ms before the peak above a fifth of it, 0.5 ms of pre-roll); the noise floor is the 10th percentile of 10 ms windows, at most 96 dB under the peak; end where the smoothed level has stayed within 3 dB of that floor, or at the quietest point before a second event (12 dB back up), or at 15 s; fade the last tenth; the saved file is peak-normalised
- decay time: Schroeder integration on the cut, least-squares from 5 to 25 dB down (T20) when the range allows, 5 to 15 (T10) when it is short, `?` when it is shorter still; never a number without the range to back it
- sweep: exponential, 30 Hz to 18 kHz, 10 s, played straight to the output (never through the limiter); deconvolution is spectral division inside the sweep's band, regularised at 1e-5 of the strongest bin; only the first (recording minus sweep) seconds of the result are returned, and a recording that ends with the sweep is refused; long files are cropped around the loudest 12 s to at most 2^21 samples so a phone can hold the transform
- playback: the response is scaled to unit energy for the convolver only, so the room sits near the level of the dry sound; a hard limiter sits on the way out
- the microphone is optional and fails soft: on a refusal both microphone buttons hide and the page says why; file pickers are the path that works everywhere; the live microphone warns about headphones every time
- iPhone: navigator.audioSession is set to playback (play-and-record while the microphone is open) where it exists, so the ring switch does not mute the page; where it does not exist the page says to turn the ring switch on
- saving: share sheet on a phone, a download on a computer; opened as a claude.ai page the file goes through that viewer's save dialog, which takes no .wav, so the WAV goes inside a stored zip
- test fixtures are synthetic (a computed room hidden in computed recordings); no recordings of real places in the repo
- things that went wrong (append here):
  - the first sweep cut ran 8 s past a 1 s room: the noise floor was read over the whole deconvolved buffer, but past (recording minus sweep) the buffer is incomplete and quieter, so the floor came out too low and the tail never reached it; the incomplete part is now dropped before anything is measured
  - a single-sample "clipped pop" in a test never tripped the clip flag, which needs three samples at full scale; a real pop is about a millisecond wide and the test now makes one
  - a room padded with digital silence read as 197 dB above the noise; the floor is clamped to 96 dB under the peak
  - built and tested in desktop Chromium only; as of the first commit nobody has heard it on an iPhone
