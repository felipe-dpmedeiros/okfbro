# Document-to-Markdown Conversion Engines for an Offline, CPU-only Desktop KB App (state as of 12 Dec 2026)

Data-collection note: versions, release dates, licence fields, dependency lists and wheel sizes were pulled on 2026-12-12 directly from the PyPI JSON API, GitHub (READMEs, LICENSE files, release redirects) and the Hugging Face model API, then cross-checked against official docs, papers and benchmark READMEs. Wheel sizes are **download** sizes of the Windows x64 (or pure-Python) wheel, not installed size. Many 2025 blog posts and even some 2026 benchmark tables quote licences that have since changed (flagged below as OUTDATED).

## Q1. Current (Dec 2026) state of each engine: license, latest version, footprint, CPU speed

### Takeaway
The landscape changed a lot in 2026: Marker/Surya code moved from GPL-3.0 to Apache-2.0 (but model weights stay under a revenue-capped OpenRAIL-M licence), MinerU moved from AGPL-3.0 to a custom Apache-2.0-plus-revenue-threshold licence and now ships an ONNX-only CPU tier, PyMuPDF 2.x bundles an ONNX layout model, and Docling (MIT) became a meta-package over a modular `docling-slim` whose default install still pulls PyTorch. For a CPU-only, possibly no-admin Windows laptop, the licence-clean and torch-free building blocks are pypdfium2/pdfplumber (deterministic text with coordinates), RapidOCR or tesserocr (bundled wheels) or the built-in Windows.Media.Ocr for OCR, and, as full pipelines, Docling (MIT; heavier, needs torch by default), OpenDataLoader PDF (Apache-2.0; needs Java), Xberg/Kreuzberg (MIT; Rust + ONNX) or PyMuPDF4LLM (AGPL/commercial).

### Cited Findings

#### Snapshot table (PDF pipelines and extractors)
| Engine | Latest version (date) | Code licence | Model-weight licence | PyTorch needed? | Footprint notes | Sources |
|---|---|---|---|---|---|---|
| Docling | 2.158.0 (2026-12-10) | MIT | Layout `docling-layout-heron` (42.9M params), `egret` family and `TableFormerV2` (52.4M params) are Apache-2.0. SmolDocling and `docling-models` are CDLA-Permissive-2.0 / Apache-2.0 | Yes by default: `docling` = `docling-slim[standard]`, which includes `models-local` (torch>=2.2.2, torchvision). A `models-onnxruntime` extra exists | `docling-slim` base ≈50 MB of deps. `docling-parse` Windows wheel 12.7 MB. torch 2.15.0 Windows wheel 126.7 MB (download) | [PyPI docling](https://pypi.org/project/docling/), [pyproject.toml](https://github.com/docling-project/docling/blob/main/pyproject.toml), [docling-slim README](https://github.com/docling-project/docling/tree/main/packages/docling-slim), [HF heron](https://huggingface.co/docling-project/docling-layout-heron), [HF TableFormerV2](https://huggingface.co/docling-project/TableFormerV2), [PyPI torch](https://pypi.org/project/torch/) |
| Marker (marker-pdf) | 2.2.1 (GitHub release 2026-12-07) | Apache-2.0 (OUTDATED in many sources: was GPL-3.0) | Modified AI Pubs OpenRAIL-M: free for research, personal use and startups under $5M funding/revenue. Other commercial use needs a paid licence | No in core deps (onnxruntime<=1.23.2, indra-ocr, pdftext, surya-ocr). README still says "You'll need python 3.10+ and PyTorch" (inconsistent) | CPU "fast" mode uses ~29 MB Indra ONNX weights. VLM modes need a llama.cpp `llama-server` binary (CPU) or vLLM (GPU) | [Marker README](https://github.com/datalab-to/marker), [PyPI marker-pdf](https://pypi.org/project/marker-pdf/) |
| Surya | 0.24.1 (2026-12-04) | Apache-2.0 | OpenRAIL-M (startups under $5M). `surya-ocr-2.5` is 0.69B params, GGUF available | Only in the `build` extra | — | [Surya README](https://github.com/datalab-to/surya), [HF surya-ocr-2.5](https://huggingface.co/datalab-to/surya-ocr-2.5) |
| MinerU | 4.4.5 (2026-12-12) | "MinerU Open Source License" = Apache-2.0 plus extra terms (OUTDATED in many sources: was AGPL-3.0) | MinerU2.5-2509-1.2B: AGPL-3.0. MinerU2.5-Pro-2605-1.2B: Apache-2.0. MinerU-4_models_onnx: licence not stated on HF | No on Windows/Linux base install ("ONNX + llama.cpp"). Torch is an extra, except Apple Silicon where it is included | "basic" tier: ONNX, ~0.8 GB model download, 2 GB RAM, CPU works. "standard/advanced": ONNX + llama.cpp, ~2 GB, 8 GB RAM | [MinerU LICENSE.md](https://github.com/opendatalab/MinerU/blob/master/LICENSE.md), [MinerU README](https://github.com/opendatalab/MinerU), [HF MinerU2.5-2509](https://huggingface.co/opendatalab/MinerU2.5-2509-1.2B), [HF MinerU2.5-Pro-2605](https://huggingface.co/opendatalab/MinerU2.5-Pro-2605-1.2B) |
| PyMuPDF / PyMuPDF4LLM | 2.2 (2026-11-25) | AGPL-3.0 or Artifex commercial (dual) | Layout model ships inside (pymupdf depends on onnxruntime and pymupdf-layout) | No | pymupdf Windows wheel 63.1 MB | [PyPI pymupdf](https://pypi.org/project/pymupdf/), [GitHub pymupdf4llm](https://github.com/pymupdf/pymupdf4llm), [docs](https://pymupdf.readthedocs.io/en/latest/pymupdf4llm/index.html) |
| MarkItDown | 0.1.10 (2026-12-03) | MIT | n/a | No | PDF via pdfminer.six + pdfplumber, DOCX via mammoth, PPTX via python-pptx, magika for type detection | [MarkItDown README](https://github.com/microsoft/markitdown), [PyPI markitdown](https://pypi.org/project/markitdown/) |
| Unstructured | 0.27.39 (2026-12-02) | Apache-2.0 | — | `hi_res` needs `unstructured-inference` 1.6.19 (torch, transformers, onnxruntime) plus system Tesseract and Poppler | System deps are a hurdle without admin | [Unstructured README](https://github.com/Unstructured-IO/unstructured), [PyPI unstructured-inference](https://pypi.org/project/unstructured-inference/) |
| OpenDataLoader PDF (new entrant, ~30k stars) | 2.6.0 (2026-12-10) | Apache-2.0 (MPL-2.0 before v2.0) | Hybrid mode uses a Docling-based local backend | No for the local deterministic mode | Requires Java 11+ and Python 3.11+. Wheel 22.9 MB | [OpenDataLoader README](https://github.com/opendataloader-project/opendataloader-pdf), [PyPI](https://pypi.org/project/opendataloader-pdf/) |
| Xberg (formerly Kreuzberg) | Xberg v1.5.5. kreuzberg 4.10.4 on PyPI (2026-09-21) | MIT | Layout PP-DocLayout-V3 / RT-DETR, tables TATR / SLANet (ONNX) | No (Rust core) | kreuzberg Windows wheel 36.7 MB | [Xberg README](https://github.com/xberg-io/xberg), [PyPI kreuzberg](https://pypi.org/project/kreuzberg/) |
| pdfplumber / pdfminer.six | 0.11.11 (2026-11-21) / 20260107 | MIT / MIT | — | No | pdfminer.six wheel 6.6 MB | [pdfplumber](https://github.com/jsvine/pdfplumber), [PyPI pdfminer.six](https://pypi.org/project/pdfminer.six/) |
| pypdfium2 | 5.15.2 (2026-11-09) | BSD-3-Clause / Apache-2.0 | — | No | Windows wheel 4.2 MB | [PyPI pypdfium2](https://pypi.org/project/pypdfium2/) |
| pdf.js | v6.5.438 (2026-11-01) | Apache-2.0 | — | No (JS) | — | [pdf.js](https://github.com/mozilla/pdf.js) |
| pypdf | 7.3.1 (2026-12-08) | BSD-3-Clause | — | No | 0.4 MB | [PyPI pypdf](https://pypi.org/project/pypdf/) |
| olmOCR | 0.4.27 (2026-03-12). Repo last pushed 2026-03-25 (quiet since) | Apache-2.0 | olmOCR-2-7B-1025: Apache-2.0, 8.3B params | Yes for local inference | Local mode needs an NVIDIA GPU with ≥12 GB VRAM and 30 GB disk. PyTorch alone is "~2GB+" | [olmOCR README](https://github.com/allenai/olmocr), [HF olmOCR-2](https://huggingface.co/allenai/olmOCR-2-7B-1025) |
| Nougat | nougat-ocr 0.1.17 (2023-10-04), effectively stale | MIT | facebook/nougat-base: CC-BY-NC-4.0 (non-commercial) | Yes (transformers) | — | [PyPI nougat-ocr](https://pypi.org/project/nougat-ocr/), [HF nougat-base](https://huggingface.co/facebook/nougat-base) |
| GROBID | 0.9.1 (repo moved to grobidOrg/grobid) | Apache-2.0 | — | Java service | README: "We cannot ensure currently support for Windows"; Docker is recommended for serious work | [GROBID README](https://github.com/grobidOrg/grobid) |

#### Docling (IBM / LF AI)
- Supported formats include PDF, DOCX, PPTX, XLSX, HTML, EPUB, images and email. Exports cover Markdown, HTML, DocTags and lossless JSON. Docling handles layout, reading order, table structure, code, formulas and image classification, and runs VLMs such as GraniteDocling via `docling --vlm-model granite_docling` — [Docling README](https://github.com/docling-project/docling)
- `docling-slim` is "a minimal-dependency version of Docling… ~50MB of base dependencies". Extras include `models-local` (local PyTorch models), `models-onnxruntime` ("ONNX Runtime acceleration"), `models-remote` (Triton), `models-vlm-inline` and `feat-ocr-rapidocr-onnx` — [docling-slim README](https://github.com/docling-project/docling/tree/main/packages/docling-slim)
- The `standard` extra (what `pip install docling` gives) is `docling-slim[format-pdf,models-local,feat-ocr-rapidocr,format-office,…]`. So the default bundles PyTorch and RapidOCR, not EasyOCR. On win32/linux the `models-onnxruntime` extra installs `onnxruntime-gpu`; on macOS it installs `onnxruntime` — [Docling pyproject.toml](https://github.com/docling-project/docling/blob/main/pyproject.toml)
- CPU timing from the Docling AAAI-25 paper (early-2025 versions, Docling's own measurements). Hardware was an AWS g6.xlarge (8 vCPU AMD EPYC 7R13, 32 GB RAM) with an 8-thread budget:
  - Docling: 3.1 s/page mean, **0.79 s median**, 16.3 s at the 95th percentile.
  - MinerU: 3.3 s/page. Unstructured: 4.2 s/page. Marker: "over 16 sec/page".
  - On an M3 Max: Docling 1.27 s/page, Unstructured 2.7, Marker 4.2. MinerU did not finish any run.
  - EasyOCR (then the default) cost 13 s/page on x86 CPU. Disabling OCR saved ~60% of CPU runtime; disabling table structure saved 16%.
  - Source: [Docling paper, arXiv 2501.17887](https://arxiv.org/html/2501.17887v1)
- New model families appeared on HF in 2026: `docling-layout-egret-{medium,large,xlarge}`, `docling-layout-heron-101`, `TableFormerV2`, plus form-field detector/classifier models (Dec 2026). `egret-medium` has 19.5M params and is Apache-2.0 — [HF docling-project](https://huggingface.co/docling-project), [HF egret-medium](https://huggingface.co/docling-project/docling-layout-egret-medium)
- granite-docling-258M (Apache-2.0, released 2025-09-17) is a DocTags VLM:
  - Architecture: siglip2 encoder plus a Granite 165M LLM.
  - The card says it is designed "to complement the Docling library, not replace it". It recommends use "only as part of the Docling library" and says it is not for general image understanding.
  - Known issues: vLLM loading needs the `untied` revision, and T4/bf16 can output only "!" (workaround: float32).
  - Runtimes listed: Transformers, vLLM, MLX, ONNX, and llama.cpp/Ollama via quantizations. **No CPU speed figures are given.**
  - Gains over SmolDocling include FinTabNet TEDS 0.97 vs 0.82 and full-page OCR edit distance 0.45 vs 0.48.
  - Source: [HF granite-docling-258M](https://huggingface.co/ibm-granite/granite-docling-258M)
- Granite Docling V2 exists in two sizes, both Apache-2.0: `granite-docling-v2-500m` (0.58B params, created 2026-07-24) and `granite-docling-v2-2b` (2.68B params, created 2026-11-23), each with MLX variants. Both were updated 2026-12-04. The v1 card says V2 models "will now receive updates and support" — [HF v2-500m](https://huggingface.co/ibm-granite/granite-docling-v2-500m), [HF v2-2b](https://huggingface.co/ibm-granite/granite-docling-v2-2b), [HF granite-docling-258M](https://huggingface.co/ibm-granite/granite-docling-258M)
- SmolDocling-256M-preview: CDLA-Permissive-2.0, 256M params — [HF SmolDocling](https://huggingface.co/docling-project/SmolDocling-256M-preview)

#### Marker / Surya / Chandra / Indra (Datalab)
- Marker 2.x has four modes:
  - `no_ocr`: embedded text layer plus in-process Indra ONNX layout, "~24–33 pg/s".
  - `fast`: default on CPU/MPS. Indra ONNX layout, reading order and line/page OCR; "~33 pg/s on digital PDFs, ~7.4 pg/s mixed"; no external server.
  - `balanced`: GPU default. Routes equations, complex tables, CJK and scans to the Surya 2.5 VLM.
  - `vllm`: full-VLM OCR.
  - In the balanced and vllm modes a local Surya inference server is auto-spawned: vLLM (Docker) on NVIDIA, llama.cpp elsewhere.
  - Source: [Marker README](https://github.com/datalab-to/marker)
- Throughput claims are "sustained concurrent pages/sec on a single host" (CPU modes "on CPU with no GPU"). The host hardware is not specified, so these are not laptop numbers. Claims: `fast` 23.6 pg/s, `no_ocr` 57.0 pg/s, Indra OCR standalone 30.0 pg/s, PP-StructureV3 ≤0.18 pg/s, Tesseract 5 2.9 pg/s — [Marker README](https://github.com/datalab-to/marker)
- Licence: "Our code is licensed under Apache 2.0… model weights use a modified AI Pubs Open Rail-M license (free for research, personal use, and startups under $5M funding/revenue)" — [Marker README](https://github.com/datalab-to/marker)
  - The Indra OCR weights on HF are under "datalab-openrail-m" — [HF indra-ocr](https://huggingface.co/datalab-to/indra-ocr)
  - Chandra weights: free only for startups under $2M and "cannot be used competitively with our API" — [Chandra README](https://github.com/datalab-to/chandra)
- OUTDATED claims to ignore: the 2026 OpenDataLoader benchmark table still lists Marker as GPL-3.0 — [OpenDataLoader README](https://github.com/opendataloader-project/opendataloader-pdf). Old Surya layout weights on HF are CC-BY-NC-SA-4.0 (2024) — [HF surya_layout](https://huggingface.co/datalab-to/surya_layout)

#### MinerU (OpenDataLab)
- Licence terms:
  - "MinerU may be used for commercial purposes without a separate commercial license. However, if you and your Affiliates, on a consolidated basis, meet either of the following thresholds… a. monthly active users (MAU) exceed 100 million; or b. total monthly revenue exceeds USD 20 million", a separate commercial licence is required.
  - Online services must attribute MinerU, and non-compliance terminates the licence.
  - Source: [MinerU LICENSE.md](https://github.com/opendatalab/MinerU/blob/master/LICENSE.md)
- The default install "supports CPU inference on Windows, Linux, and macOS… including integrated graphics". Base package = "ONNX + llama.cpp"; `torch` and `full` (vLLM/lmdeploy/mlx) are extras. Recommended tier by hardware:
  - Windows/Linux without a modern accelerator: `basic` (ONNX).
  - Windows/Linux with a modern iGPU: `standard` (ONNX + llama.cpp).
  - The `full` extra needs ≥16 GB RAM, an NVIDIA GPU with ≥8 GB VRAM and ~5 GB more disk.
  - Source: [MinerU README](https://github.com/opendatalab/MinerU)
- 4.x dependencies include `onnxruntime-directml`, `onnxruntime-ep-webgpu`, `mineru-llama-cpp` (in-process llama.cpp, 19.5 MB Windows wheel), `docvortex` (multi-format parser for DOCX/PPTX/XLSX), `modelscope`, `gradio` and `fastapi`, so the install is broad even without torch — [PyPI mineru](https://pypi.org/project/mineru/), [PyPI docvortex](https://pypi.org/project/docvortex/), [PyPI mineru-llama-cpp](https://pypi.org/project/mineru-llama-cpp/)

#### PyMuPDF / PyMuPDF4LLM (Artifex)
- PyMuPDF 2.2 depends on `onnxruntime`, `networkx`, `pymupdf-layout==2.2` and `pymupdf4llm==2.2`. "As of PyMuPDF 2.0, the core functionality moved into the `Document` class" — [PyPI pymupdf](https://pypi.org/project/pymupdf/), [PyMuPDF4LLM API](https://pymupdf.readthedocs.io/en/latest/pymupdf4llm/api.html)
- The docs advertise "layout analysis without any GPU requirement" and outputs in Markdown, JSON and TXT — [PyMuPDF4LLM docs](https://pymupdf.readthedocs.io/en/latest/pymupdf4llm/index.html)
- `Document.to_markdown()` options:
  - Page furniture: `header`/`footer` (default True; set False to drop page headers/footers).
  - Images: `write_images`/`embed_images`/`image_path`/`image_format`/`dpi`/`image_size_limit`.
  - OCR: `use_ocr` (True), `force_ocr`, `ocr_language` (Tesseract codes; "some codes select RapidOCR models", new in v2.2), `ocr_dpi`, `ocr_function`.
  - Tables and chunks: `table_strategy`, `table_output="html"`, `page_chunks`, `page_separators`.
  - Source: [PyMuPDF conversion reference](https://pymupdf.readthedocs.io/en/latest/classes/document/conversion.html)

#### MarkItDown (Microsoft)
- A "lightweight" converter. Image captioning and speech transcription "rely on web-hosted services". Plugins are disabled by default.
- The `markitdown-ocr` plugin OCRs embedded images in PDF/DOCX/PPTX/XLSX "using LLM Vision" via `llm_client`/`llm_model`. Without an `llm_client`, OCR is "silently skipped".
- Optional Azure Document Intelligence and Azure Content Understanding converters exist.
- Source: [MarkItDown README](https://github.com/microsoft/markitdown)

#### OpenDataLoader PDF
- Local mode is deterministic with "bounding boxes for every element", XY-Cut++ reading order, header/footer/watermark filtering, prompt-injection filtering and Tagged-PDF structure extraction. It needs no GPU and does not process Word/Excel/PPT.
- OCR (80+ languages, default engine EasyOCR), formulas, complex tables and picture/chart descriptions are available only in "hybrid" mode, via a local backend (`opendataloader-pdf-hybrid`, `--hybrid docling-fast`) listening on 127.0.0.1.
- Source: [OpenDataLoader README](https://github.com/opendataloader-project/opendataloader-pdf)

#### Xberg (formerly Kreuzberg)
- "Xberg is the next iteration of Kreuzberg… rebuilt and rebranded under a fresh v1 line"; MIT licence.
- Features: OCR via "Tesseract, PaddleOCR, Candle, or VLM backends"; ML layout (PP-DocLayout-V3, RT-DETR) and table structure (TATR, SLANet); outputs as Markdown, JSON tree or DocTags; Tesseract via native C FFI on Windows.
- Source: [Xberg README](https://github.com/xberg-io/xberg)
- Kreuzberg 4.x continues as LTS — [kreuzberg-v4-lts](https://github.com/kreuzberg-dev/kreuzberg-v4-lts)

#### Low-level deterministic extractors
- pdfplumber exposes "detailed information about each text character, rectangle, and line" (`x0`, `top`, …), table extraction and visual debugging. It "works best on machine-generated, rather than scanned, PDFs" — [pdfplumber README](https://github.com/jsvine/pdfplumber)
- pypdfium2 `PdfTextPage` offers `get_text_range`, `get_text_bounded`, `get_charbox`, `get_rect`/`count_rects` and `search`, i.e. per-character and per-rectangle coordinates — [pypdfium2 textpage.py](https://github.com/pypdfium2-team/pypdfium2/blob/main/src/pypdfium2/_helpers/textpage.py)
- pdf.js `TextItem` carries `str`, `dir`, `transform`, `width`, `height`, `fontName` and `hasEOL`: positioned text runs with no structural semantics such as headings or tables — [pdf.js api.js](https://github.com/mozilla/pdf.js/blob/master/src/display/api.js)

#### OCR engines
- PaddleOCR 3.8.0 (2026-12-03, Apache-2.0):
  - PP-OCRv6 (PaddleOCR 3.7.0, 2026-06-11) claims "+4.6% detection and +5.1% recognition" over PP-OCRv5 and a "5.2× CPU speedup (OpenVINO)". The medium tier has 34.5M params.
  - PaddleOCR 3.5.0 (2026-04-21) added Word/Excel/PowerPoint → Markdown and PaddleOCR.js (PP-OCRv5 in the browser).
  - PaddleOCR-VL-1.8 (0.9B) was released 2026-12-03.
  - The paddlepaddle 3.3.1 Windows wheel is 104.8 MB.
  - Sources: [PaddleOCR README](https://github.com/PaddlePaddle/PaddleOCR), [PyPI paddlepaddle](https://pypi.org/project/paddlepaddle/)
- RapidOCR 3.10.1 (2026-12-08, Apache-2.0) converts PaddleOCR models to run on onnxruntime, OpenVINO, MNN, TensorRT, Paddle or PyTorch (`pip install rapidocr onnxruntime`). Chinese and English are the default languages. "Copyright in the upstream model weights is held by Baidu and/or the respective PaddleOCR rights holders". The wheel is 27.3 MB; onnxruntime 1.32.0 is a 16.7 MB Windows wheel — [RapidOCR README](https://github.com/RapidAI/RapidOCR), [PyPI rapidocr](https://pypi.org/project/rapidocr/), [PyPI onnxruntime](https://pypi.org/project/onnxruntime/)
- Tesseract 5.5.5 (Apache-2.0) — [Tesseract releases](https://github.com/tesseract-ocr/tesseract/releases)
  - tesserocr 2.13.0 (MIT): "Pre-built wheels for Linux, macOS, and 64-bit Windows bundle Tesseract, Leptonica, and their runtime dependencies. No separate Tesseract installation is required… Language data must still be installed separately". The Windows wheel is 23.2 MB — [tesserocr README](https://github.com/sirfz/tesserocr), [PyPI tesserocr](https://pypi.org/project/tesserocr/)
- EasyOCR 1.7.2 (Sep 2024) requires torch and appears unmaintained since then — [PyPI easyocr](https://pypi.org/project/easyocr/)
- Windows.Media.Ocr `OcrEngine`:
  - Available since Windows 10 (10.0.10240). Returns `OcrResult` → `OcrLine` → `OcrWord` with text, size and position.
  - Languages come from `AvailableRecognizerLanguages` ("all available OCR languages on the device"). `MaxImageDimension` caps the input size.
  - Source: [OcrEngine docs](https://learn.microsoft.com/en-us/uwp/api/windows.media.ocr.ocrengine)
  - A 2026 .NET comparison lists Windows.Media.Ocr at "25+" languages vs "100+" for Tesseract — [HackerNoon 2026](https://hackernoon.com/c-ocr-libraries-the-definitive-net-comparison-for-2026)
  - Python wrapper `winocr` 0.0.15 (MIT, Oct 2024) — [PyPI winocr](https://pypi.org/project/winocr/)
- Windows AI `TextRecognizer` (Windows App SDK) is described as faster and more accurate than the legacy `OcrEngine`, but is "supported only with hardware acceleration on devices with a neural processing unit (NPU)", i.e. Copilot+ PCs — [Windows AI Text Recognition](https://learn.microsoft.com/windows/ai/apis/text-recognition), [Model setup](https://learn.microsoft.com/en-us/windows/ai/apis/model-setup)
- Apple Vision `RecognizeDocumentsRequest` (macOS 26+) returns a `DocumentObservation` with paragraphs, lines, words, tables (cells with row/column ranges) and lists. This is relevant only for macOS development — [Apple docs](https://developer.apple.com/documentation/vision/recognizedocumentsrequest), [WWDC25 session 272](https://developer.apple.com/videos/play/wwdc2025/272/)
  - Python wrapper `ocrmac` 1.0.1 (MIT); Docling has an `ocrmac` extra — [PyPI ocrmac](https://pypi.org/project/ocrmac/)
- The only Windows OCR vs Tesseract accuracy comparison found is vendor-biased (IronOCR seller). It calls the two "comparable" and says both struggle on complex layouts — [Iron Software](https://ironsoftware.com/csharp/ocr/blog/ocr-tools/windows-ocr-engine-vs-tesseract)

#### DOCX / PPTX converters
- Mammoth 1.13.1 (2026-12-05, BSD-2-Clause):
  - "Markdown support is deprecated. Generating HTML and using a separate library to convert the HTML to Markdown is recommended".
  - Supports tables (formatting/borders ignored), footnotes/endnotes and images (inline base64 by default; can write separate files; custom image handlers).
  - Source: [Mammoth README](https://github.com/mwilliamson/python-mammoth)
- MarkItDown's DOCX path depends on mammoth (+ markdownify); its PPTX path on python-pptx — [PyPI markitdown](https://pypi.org/project/markitdown/)
- Pandoc 3.14 (GPL-2.0 per GitHub metadata). `pypandoc-binary` 1.17 bundles the pandoc binary (40.9 MB Windows wheel), useful without admin rights — [Pandoc releases](https://github.com/jgm/pandoc/releases), [PyPI pypandoc-binary](https://pypi.org/project/pypandoc-binary/)
- python-docx 1.2.0 (2025-06-16, MIT) and python-pptx 1.0.2 (2024-08-07, MIT; no release in over two years) — [PyPI python-docx](https://pypi.org/project/python-docx/), [PyPI python-pptx](https://pypi.org/project/python-pptx/)
- Other converters that also handle Office formats:
  - Docling (DOCX/PPTX/XLSX into the same DoclingDocument) — [Docling README](https://github.com/docling-project/docling)
  - Marker `[full]` (adds mammoth, python-pptx, openpyxl, ebooklib, weasyprint) — [PyPI marker-pdf](https://pypi.org/project/marker-pdf/)
  - PaddleOCR ≥3.5 — [PaddleOCR README](https://github.com/PaddlePaddle/PaddleOCR)
  - MinerU via docvortex — [PyPI docvortex](https://pypi.org/project/docvortex/)

#### Licence interpretation for internal corporate use
- GNU GPL FAQ:
  - Making and using copies within one organisation is not distribution: "No, in that case the organization is just making the copies for itself."
  - However, "providing copies to contractors for use off-site is distribution."
  - The AGPL additionally "requires that modified versions of the software offer all users interacting with it over a computer network an opportunity to receive the source."
  - Source: [GNU GPL FAQ](https://www.gnu.org/licenses/gpl-faq.html)
- Non-commercial or restricted weights to avoid or licence:
  - Nougat (CC-BY-NC-4.0) — [HF nougat-base](https://huggingface.co/facebook/nougat-base)
  - Datalab weights (OpenRAIL-M with a $5M cap; Chandra $2M) — [Marker README](https://github.com/datalab-to/marker)
  - HunyuanOCR ("tencent-hunyuan-community") — [HF HunyuanOCR](https://huggingface.co/tencent/HunyuanOCR)
  - MinerU2.5-2509 weights (AGPL-3.0) — [HF](https://huggingface.co/opendatalab/MinerU2.5-2509-1.2B)
- Permissively licensed VLMs:
  - PaddleOCR-VL-1.8 (Apache-2.0, 0.96B, GGUF available) — [HF](https://huggingface.co/PaddlePaddle/PaddleOCR-VL-1.8)
  - DeepSeek-OCR (MIT, 3.3B) — [HF](https://huggingface.co/deepseek-ai/DeepSeek-OCR)
  - dots.ocr (MIT, 3B) — [HF](https://huggingface.co/rednote-hilab/dots.ocr)
  - LightOnOCR-1B (Apache-2.0) — [HF](https://huggingface.co/lightonai/LightOnOCR-1B-1025)
  - Dolphin (MIT, 0.4B) — [HF](https://huggingface.co/ByteDance/Dolphin)

#### Other CPU speed figures (s/page; hardware usually unspecified)
- OpenDataLoader's own benchmark: opendataloader local 0.015, edgeparse 0.036, unstructured (fast) 0.077, pymupdf4llm 0.091, markitdown 0.114, opendataloader hybrid 0.463, docling 0.762, liteparse 1.061, unstructured hi_res 3.008, mineru 5.962, marker 53.932. The marker and mineru rows carry OUTDATED licence labels, so they probably reflect older versions — [OpenDataLoader README](https://github.com/opendataloader-project/opendataloader-pdf)

### Inferences
- Under the GPL FAQ reading, AGPL PyMuPDF/PyMuPDF4LLM is usable for a strictly internal desktop tool that is not given to outside contractors and not exposed as a network service. Legal should confirm, and any off-site contractor distribution changes the picture. Otherwise an Artifex commercial licence is needed.
- MinerU's new licence is effectively "commercial licence required" for any group with consolidated revenue above USD 20M/month (~USD 240M/year). Many large corporations exceed this, so MinerU is not a safe default without legal review, despite its strong CPU ONNX tier.
- Marker's code is now Apache-2.0, but every useful mode (including CPU `fast`) depends on Datalab weights capped at $5M revenue/funding. For a typical corporation, Marker/Surya/Chandra/Indra require a paid licence.
- Docling remains the strongest fully permissive (MIT code, Apache/CDLA weights) structured pipeline with provenance. Its costs are PyTorch in the default install (≈127 MB torch wheel download, larger installed) and CPU latency of roughly 1–3 s/page on 8 threads with OCR off (2025 paper). A torch-free `docling-slim` + ONNX configuration may be possible but is unverified (see Gaps).
- For the fixed pipeline order (deterministic first, OCR optional), pypdfium2 (BSD/Apache, 4 MB) is the lowest-risk text-layer extractor with char boxes. Optional OCR candidates:
  - RapidOCR on onnxruntime: ~44 MB of wheels, Apache-2.0.
  - tesserocr: bundled Tesseract, no admin install, but tessdata must be shipped.
  - Windows.Media.Ocr: zero footprint, but only languages installed on the device.
  - The NPU-only Windows AI TextRecognizer cannot be relied on for generic corporate laptops.
- All model-based tools download weights from Hugging Face or ModelScope on first use (huggingface-hub/modelscope appear in their dependency lists). On proxied, offline-preferred laptops, the app should pre-bundle model files instead of relying on first-run downloads.

### Gaps
- No 2026 measurements of s/page on a typical corporate laptop (e.g. 4–8 cores, 16 GB, no GPU) were found for any tool. Vendor throughput numbers use unspecified "single host" hardware.
- Installed on-disk sizes (as opposed to wheel download sizes) were not measured, e.g. torch CPU, Docling's default model cache, or MinerU basic-tier models beyond the "~0.8 GB" README figure.
- Not confirmed: whether Docling's PDF pipeline (layout + TableFormer) runs fully without torch via `models-onnxruntime`, and why the win32 variant pins `onnxruntime-gpu`.
- Licence of `opendatalab/MinerU-4_models_onnx` is not stated on its HF card.
- Not verified: whether installing Windows OCR language packs requires admin rights on managed Windows 10/11.
- Xberg's own benchmarks (xberg.io/benchmarks), LiteParse, EdgeParse and Nutrient (seen in vendor tables) were not reviewed.
- No first-hand fidelity study of Pandoc vs Mammoth vs Docling for DOCX/PPTX → Markdown was found.

## Q2. Which benchmarks compare them, and what do they show for tables and complex layouts?

### Takeaway
OmniDocBench (now v1.7) and olmOCR-bench are the two reference public benchmarks. Both are dominated in 2026 by GPU-class VLMs: PaddleOCR-VL-1.8 at 97.43 on OmniDocBench v1.6, versus MinerU-Pipeline at 86.47 and Marker at 78.44 among pipeline tools. Most comparisons that include CPU-friendly tools (Docling, PyMuPDF4LLM, MarkItDown, OpenDataLoader) are vendor-run and each ranks its own product first. Across them, Docling is consistently strong on tables, headings and multi-column layouts but weak on math and old scans. PyMuPDF4LLM and MarkItDown are fast but weak on tables and headings.

### Cited Findings
- **OmniDocBench** (CVPR 2025):
  - Version history: v1.5 in Sep 2025, "Major update" to v1.6 on 2026-04-10, v1.7 on 2026-04-30; newest entries added 2026-11-26.
  - Metrics: TextEdit (normalized edit distance, ↓), FormulaCDM, TableTEDS/TEDS-S and reading-order edit distance.
  - Source: [OmniDocBench README](https://github.com/opendatalab/OmniDocBench), [paper](https://arxiv.org/html/2412.07626v2)
- OmniDocBench v1.6_full leaderboard (Overall / TextEdit / TableTEDS / ReadOrderEdit) — [OmniDocBench README](https://github.com/opendatalab/OmniDocBench)

  | Model | Size | Overall | TextEdit | TableTEDS | ReadOrderEdit |
  |---|---|---|---|---|---|
  | PaddleOCR-VL-1.8 | 0.9B | 97.43 | 0.0259 | 96.63 | 0.1129 |
  | PaddleOCR-VL-1.6 | — | 96.34 | — | 94.76 | — |
  | MinerU2.5-Pro | 1.2B | 95.75 | 0.036 | 93.42 | 0.120 |
  | PaddleOCR-VL-1.5 | — | 94.93 | — | 91.67 | — |
  | MinerU-2.5 | — | 93.04 | — | 87.88 | — |
  | Gemini 3 Pro | — | 92.91 | — | 89.15 | — |
  | Gemini 3 Flash | — | 92.62 | — | 89.29 | — |
  | GPT-5.2 | — | 86.59 | — | 82.95 | — |
  | **MinerU-Pipeline (v3.4.0)** | — | **86.47** | 0.055 | 81.88 | 0.153 |
  | olmOCR | 7B | 85.74 | — | 83.00 | — |
  | **Marker (1.8.2)** | — | **78.44** | 0.157 | 65.77 | 0.243 |

  The README's evaluated-model list includes Docling (with docling-layout-heron), Unstructured 0.16.23, SmolDocling and PP-StructureV3. However, their rows did not appear among the "Pipeline Tools" rows of the v1.6_full table.
- PaddleOCR's own README says VL-1.8 "scores 97.44% on OmniDocBench v1.6", slightly different from the 97.43 above. PaddleOCR-VL-1.5 claimed 94.5% on v1.5 — [PaddleOCR README](https://github.com/PaddlePaddle/PaddleOCR)
- On OmniDocBench v1.5 a 2026 technical report lists Marker-1.8.2 at 71.3 and MinerU2-Pipe at 75.51 overall, vs Gemini-2.5-Pro at 88.03. This comes from a search summary and the report's own table was not opened — [Logics-Parsing-Omni report](https://arxiv.org/pdf/2603.09677)
- **olmOCR-bench** (Ai2):
  - Over 7,000 test cases across 1,400 documents.
  - Official table (olmOCR v0.4.0 era, Oct 2025), Overall: Chandra OCR 0.1.0 83.1, Infinity-Parser 7B 82.5, olmOCR v0.4.0 82.4, PaddleOCR-VL 80.0, Marker 1.10.1 76.1, DeepSeek-OCR 75.7, MinerU 2.5.4 75.2, Mistral OCR API 72.0, Nanonets-OCR2-3B 69.5.
  - Tables category: Chandra 88.0, Nanonets 86.8, MinerU 84.9, olmOCR 84.9, PaddleOCR-VL 84.1, Marker 72.9, Mistral 60.6.
  - Multi-column: Infinity-Parser 84.2, olmOCR 83.7, Marker 80.0, MinerU 78.2, Mistral 71.3, DeepSeek 66.4.
  - Headers & footers: PaddleOCR-VL 97.0, MinerU 96.6, olmOCR 96.1, Marker 86.6, Nanonets 32.1.
  - Docling and PyMuPDF4LLM are not in the official table.
  - Source: [olmOCR README](https://github.com/allenai/olmocr)
- Third-party mirrors of olmOCR-bench disagree, with July 2026 snapshots claiming 85.7–85.9 tops. Treat aggregators (Codesota, BenchLM) as unreliable — [Codesota](https://www.codesota.com/benchmark/olmocr-bench), [BenchLM](https://benchlm.ai/benchmarks/olmOcr)
- **Marker README results (vendor-run, Datalab's OmniParseBench: 16,288 pass/fail tests, 2,937 pages, 92 languages)**:
  - Headline scores and throughput: LlamaParse (hosted) 90.4; Chandra OCR 2 90.1; MinerU 2.5-Pro 87.1 (0.54 pg/s GPU); Marker vllm 85.9 (4.5 pg/s); Marker balanced 80.5 (16.9 pg/s); Indra OCR standalone CPU 78.9 (30 pg/s); PaddleOCR-VL-1.6 78.7; Marker fast (CPU ONNX) 78.6 (23.6 pg/s); DeepSeek-OCR-2 75.2; docling 67.5 (2.1 pg/s); PP-StructureV3 (CPU) 58.4 (≤0.18 pg/s); Marker no_ocr 42.4; Tesseract 5 5.9.
  - Tables sub-score: docling 72.0 vs Marker fast 75.7, Marker balanced 72.9, MinerU 2.5-Pro 92.1.
  - On Marker's per-suite table, docling leads `tables_derived` (5,427 tests) at 88.4 vs Marker fast 88.2. On `olmo_multi_column`: balanced 88.2, fast 85.6, docling 83.9, no_ocr 80.7. docling collapses on `olmo_old_scans_math` (4.8) and `olmo_old_scans` (31.3).
  - On the olmOCR-bench 8-split overall: Marker vllm 83.7, Marker balanced 76.0, MinerU pipeline 72.7, Marker fast 66.6, docling 50.3, Marker no_ocr 43.6.
  - Source: [Marker README](https://github.com/datalab-to/marker)
- **OpenDataLoader bench (vendor-run)** — [OpenDataLoader README](https://github.com/opendataloader-project/opendataloader-pdf), [opendataloader-bench](https://github.com/opendataloader-project/opendataloader-bench)
  - Overall / Table / Heading: opendataloader hybrid 0.907 / 0.928 / 0.821; nutrient 0.885 / 0.708 / 0.819; **docling 0.882 / 0.887 / 0.824 (best heading)**; marker 0.861 / 0.808 / 0.796; unstructured hi_res 0.841 / 0.588 / 0.749; mineru 0.831 / 0.873 / 0.743; opendataloader local 0.831 / 0.489 / 0.739; pymupdf4llm 0.732 / 0.401 / 0.412; markitdown 0.589 / 0.273 / 0.000.
- **pdfmarkdown.app benchmark (vendor ranks itself first)**:
  - Setup: 5 hard documents, deterministic scripts with answer keys. MinerU was run in VLM mode (MinerU2.5-Pro) and Marker was marker-pdf 1.10.2.
  - Average recovery: MinerU 86, Marker 86, Docling 77, PyMuPDF4LLM 76, MarkItDown 57.
  - Tables document: MinerU 100, Marker 96, Docling 92, PyMuPDF4LLM 82, MarkItDown 66. Scanned document: MinerU 71, Marker 71, Docling 61, PyMuPDF4LLM 58, MarkItDown 33.
  - Caveats noted: MinerU "deletes footnotes"; Docling "drops formulas (never fakes them)"; PyMuPDF4LLM "reading order breaks at figures"; MarkItDown "no headings".
  - Source: [pdf-to-markdown-benchmark](https://github.com/pdfmarkdownapp/pdf-to-markdown-benchmark)
- kapa.ai ran an independent-ish evaluation of six unnamed converters on hardware-domain PDFs. It found scores "vary wildly" and "no single converter dominates". Heading-level errors caused the largest variation. Table failures included multiline cells split into rows, one register table split into 128 tables, and TOC pages turned into tables. No numbers or tool names were published — [kapa.ai blog](https://www.kapa.ai/blog/the-best-pdf-converter-for-rag)
- Other benchmarks surfaced but not reviewed in depth:
  - Advanced Layout Analysis Models for Docling (arXiv 2509.11720) — [arXiv](https://arxiv.org/pdf/2509.11720)
  - READoc (2024) — [arXiv](https://arxiv.org/pdf/2409.05137)
  - French PDF-to-Markdown VLM benchmark (2026) — [arXiv 2602.11960](https://arxiv.org/pdf/2602.11960)
- Bias caveat: Artifex (the PyMuPDF vendor) published "The Benchmark Creator Is Almost Always on the Podium" (2026), and LlamaIndex published "olmOCR-bench review: insights and pitfalls". Titles only; contents were not reviewed — [Artifex](https://artifex.com/blog/the-benchmark-creator-is-almost-always-on-the-podium), [LlamaIndex](https://www.llamaindex.ai/blog/olmocr-bench-review-insights-and-pitfalls-on-an-ocr-benchmark)

### Inferences
- On born-digital corporate documents (the main KB use case), the CPU-feasible permissive options cluster as follows. Docling is near the top for tables and headings in two vendor benchmarks run by competitors (OpenDataLoader and Datalab), which makes those Docling results more credible. OpenDataLoader local and PyMuPDF4LLM are much faster but weaker on tables and heading levels.
- Benchmarks reward math and old scans heavily (olmOCR-bench has dedicated math and old-scan splits), which is less relevant to corporate Office/PDF content. Table, heading and header/footer sub-scores are the better guide for this app.
- Full-page VLMs that win the leaderboards (PaddleOCR-VL-1.8, MinerU2.5-Pro, olmOCR-2) are GPU-oriented. On a CPU laptop they are realistic only as a slow, page-selective fallback, e.g. PaddleOCR-VL GGUF or granite-docling via llama.cpp. This is an inference; no CPU timings were found.

### Gaps
- No fully independent 2026 head-to-head of Docling vs PyMuPDF4LLM vs OpenDataLoader vs MinerU-basic (ONNX) vs Marker-fast on CPU laptops was found.
- Docling, PP-StructureV3 and Unstructured scores on OmniDocBench v1.6 were not located in the README tables.
- The meaning of the asterisks in the olmOCR table (e.g. "MinerU 2.5.4*") was not checked.

## Q3. How do the best tools handle images and architecture diagrams, and what conventions exist for referencing images in LLM-oriented Markdown?

### Takeaway
All major pipelines can crop figures to files and reference them from Markdown. Docling goes furthest locally, with figure classification, local or remote VLM descriptions, three image-reference modes and chart-to-table conversion via granite-docling. Diagram-to-Mermaid conversion exists only in research prototypes. There is no formal standard for image references in LLM knowledge bases; the common practice is caption as alt text, relative file link, and a separate retrieval-oriented VLM description stored next to the image.

### Cited Findings
- Docling picture enrichments (most off by default, since they "may increase the processing time consistently"):
  - `do_picture_classification` uses `DocumentFigureClassifier-v2.5` (classes include "different chart types, flow diagrams, logos, signatures").
  - `do_picture_description` with local `smolvlm_picture_description` (SmolVLM-256M-Instruct), `granite_picture_description` (granite-vision-3.1-2b-preview) or any HF VLM via `PictureDescriptionVlmOptions`.
  - The remote option `PictureDescriptionApiOptions` requires `enable_remote_services=True`, and the docs warn this "will send your data to the remote service provider".
  - Options `generate_picture_images` and `images_scale` control figure crops.
  - Source: [Docling enrichments](https://docling-project.github.io/docling/usage/enrichments/)
- Docling Markdown image modes: `ImageRefMode.PLACEHOLDER` ("just a place-holder"), `EMBEDDED` (base64) and `REFERENCED` ("reference the image via uri"). Caption placement can follow layout ("by bbox") — [docling-core base.py](https://github.com/docling-project/docling-core/blob/main/docling_core/types/doc/base.py)
- granite-docling supports instructions for charts (`<chart>`, "convert to table"), formulas to LaTeX, code, and tables to OTSL — [HF granite-docling-258M](https://huggingface.co/ibm-granite/granite-docling-258M)
- Marker:
  - "Extracts and saves images"; Markdown output has image links with images saved alongside.
  - JSON includes base64 `images` keyed by block id. Block types include Figure, Picture, Caption, FigureGroup and PictureGroup.
  - `--disable_image_extraction` combined with `--use_llm` replaces images with a description.
  - Source: [Marker README](https://github.com/datalab-to/marker)
- PyMuPDF4LLM has `write_images`/`embed_images`/`image_path`/`image_format`/`dpi`/`image_size_limit` (ignore small images, default 0.05 of the page). `page_boxes` classes include `picture` and `caption` — [PyMuPDF conversion reference](https://pymupdf.readthedocs.io/en/latest/classes/document/conversion.html)
- MarkItDown image captions and the `markitdown-ocr` plugin rely on an LLM client ("web-hosted services") — [MarkItDown README](https://github.com/microsoft/markitdown)
- OpenDataLoader: "Image extraction with coordinates" is free in local mode; "AI chart/image description" requires hybrid mode (`--enrich-picture-description`) — [OpenDataLoader README](https://github.com/opendataloader-project/opendataloader-pdf)
- Mammoth (DOCX) inlines images as base64 by default, can write them to separate files, and supports custom image handlers — [Mammoth README](https://github.com/mwilliamson/python-mammoth)
- Diagram to Mermaid:
  - Flowchart2Mermaid (Dec 2025) uses a VLM to produce a first-pass Mermaid program from an image, then supports interactive refinement — [arXiv 2512.02170](https://arxiv.org/abs/2512.02170)
  - TechING (Jan 2026) builds synthetic diagram-image ↔ Mermaid pairs (flowcharts, block, state, sequence, C4) and fine-tunes Llama 3.2 — [arXiv 2601.18238](https://arxiv.org/html/2601.18238v1)
  - Evaluation work argues for a separate VLM to verify that each generated node/edge is visible, avoiding "circular validation" — [arXiv 2604.04009](https://arxiv.org/pdf/2604.04009)
- Conventions in practice:
  - Azure's GPT-RAG uses Markdown image syntax with the caption as alt text, inline figure references (`![caption](figures/X.Y)`), captions attached to each chunk, and a vision-model "description optimized for retrieval" per figure — [GPT-RAG multimodality](https://azure.github.io/GPT-RAG/howto_multimodality/)
  - Microsoft's ISE team generates detailed GPT-4o descriptions of images to embed with the text. They caution that the result depends entirely on the prompt and cannot capture every detail a user may ask about — [MS ISE blog](https://devblogs.microsoft.com/ise/multimodal-rag-with-vision/)
  - Parser-extracted alt text "is usually empty or filename" — [DEV tutorial](https://dev.to/wonderlab/rag-series-23-multimodal-rag-images-and-tables-can-be-retrieved-too-3gj5)

### Inferences
- Suggested app convention, synthesised from the sources above:
  - Store crops as `assets/<doc-id>/p<page>-fig<n>.png`.
  - Emit `![<caption or short label>](assets/...)` at the figure's reading-order position.
  - Put a `<!-- source: page N, bbox [...] -->` comment for provenance.
  - Keep a fenced or blockquoted "Figure description" paragraph (VLM-generated, marked as machine-generated) directly after the image, so text-only LLMs and retrievers see it.
  - Optionally add a ```mermaid block for diagrams classified as flowchart/architecture, marked "auto-generated, unverified".
- Because local VLM description is slow on CPU and Mermaid conversion is unreliable, both should be optional, per-figure, user-triggered or background steps rather than part of the default single-document pass.

### Gaps
- No mainstream converter was found that natively emits Mermaid from diagrams.
- No published standard (e.g. llms.txt-style) for image alt text and description blocks in LLM knowledge bases was found.
- A search summary mentioned a "SADU" software-architecture-diagram benchmark with a best VLM at 70.18%; the exact paper and ID were not verified.
- CPU latency of local picture description (SmolVLM-256M, granite-vision-2B) was not found.

## Q4. Which tools output layout provenance (page + bbox per element) suitable for a side-by-side "PDF page <-> Markdown block" review UI?

### Takeaway
Docling (DoclingDocument JSON), Marker (JSON block tree with polygons), PyMuPDF4LLM (`page_chunks`/`page_boxes` and `to_json()`) and OpenDataLoader (JSON with a bbox for every element) all give page plus box per block. Docling is the richest and best licensed, and it separates headers/footers into "furniture". Low-level extractors (pypdfium2, pdfplumber, pdf.js) and OCR APIs (Windows OCR, Apple Vision) supply word/char boxes that can back-fill provenance for custom pipelines.

### Cited Findings
- DoclingDocument:
  - Includes "Provenance information (i.e., page numbers, document origin)" and "Layout information (i.e., bounding boxes) for all items, if available" — [Docling paper](https://arxiv.org/html/2501.17887v1)
  - Content lives in `texts`/`tables`/`pictures`/`key_value_items`. Structure is in `body` (reading-order tree), `furniture` ("items outside the body, such as headers and footers") and `groups`, with JSON-pointer references like `#/texts/1` — [DoclingDocument concept](https://docling-project.github.io/docling/concepts/docling_document/)
  - Bounding boxes carry `coord_origin` (`TOPLEFT` or `BOTTOMLEFT`) — [docling-core base.py](https://github.com/docling-project/docling-core/blob/main/docling_core/types/doc/base.py)
- Marker:
  - JSON output is a tree whose leaves are blocks. Each block has an `id` (e.g. `/page/10/SectionHeader/0`), `block_type`, `html`, a 4-corner `polygon` (top-left first, clockwise), `section_hierarchy` and `images`.
  - Marker ships "a built-in interactive web viewer" for inspecting layout blocks, reading order and text lines.
  - Source: [Marker README](https://github.com/datalab-to/marker)
- PyMuPDF4LLM:
  - `page_chunks=True` returns per-page dicts with `metadata` (`page_number`), `toc_items`, `tables` (bbox), `images`, `words` (with `extract_words`) and `page_boxes`. Each page box has `index`, `class`, `bbox` (integer, top-left origin) and `pos`.
  - Box classes: text, picture, table, caption, title, section-header, page-header, page-footer, list-item, footnote, formula.
  - `to_json()` returns per-page boxes as float point coordinates with a `boxclass`.
  - Source: [PyMuPDF conversion reference](https://pymupdf.readthedocs.io/en/latest/classes/document/conversion.html)
- OpenDataLoader outputs "JSON (with bounding boxes)" plus an "annotated PDF" in which every element is drawn with its bbox and semantic type. It markets this for "source citations" — [OpenDataLoader README](https://github.com/opendataloader-project/opendataloader-pdf)
- granite-docling's DocTags support "element identification at coordinates" and OCR of a specified location — [HF granite-docling-258M](https://huggingface.co/ibm-granite/granite-docling-258M)
- Building blocks with word/char boxes:
  - pypdfium2 `get_charbox`/`get_rect` — [pypdfium2](https://github.com/pypdfium2-team/pypdfium2/blob/main/src/pypdfium2/_helpers/textpage.py)
  - pdfplumber chars with `x0`/`top`, plus visual debugging — [pdfplumber](https://github.com/jsvine/pdfplumber)
  - pdf.js `TextItem.transform`/`width`/`height` — [pdf.js api.js](https://github.com/mozilla/pdf.js/blob/master/src/display/api.js)
  - Windows `OcrWord` size and position — [OcrEngine docs](https://learn.microsoft.com/en-us/uwp/api/windows.media.ocr.ocrengine)
  - Apple `DocumentObservation` (paragraphs, table cells with row/column ranges) — [Apple docs](https://developer.apple.com/documentation/vision/recognizedocumentsrequest)

### Inferences
- A side-by-side review UI can be driven directly from DoclingDocument JSON: render the PDF page, draw each item's `prov` bbox, and map Markdown blocks back to items through the serializer's item order. Headers/footers land in `furniture`, which makes "removed content" visible and reviewable rather than silently lost.
- If PyMuPDF4LLM is used, `page_boxes[*].pos` appears designed to link boxes to text positions in the page Markdown, which would give an even cheaper block↔text mapping. Its exact semantics need verification.
- For DOCX/PPTX there is no fixed page geometry. Provenance must fall back to paragraph/slide indices, or rendering the Office file to PDF first (e.g. via LibreOffice, not researched) to obtain page and bbox.

### Gaps
- MinerU 4.x's current per-block output schema (historically `content_list.json`/`middle.json` with `page_idx` and `bbox`) was not verified in current docs.
- Unstructured's element coordinate metadata was not verified for 0.27.x.
- The exact meaning of PyMuPDF `page_boxes.pos` is not documented in the pages read.
- Docling's `ProvenanceItem` field names (`page_no`, `bbox`, `charspan`) appear in docling-core source, but the class definition was not inspected line by line.

## Q5. How can conversion fidelity be verified automatically, without an LLM and with LLM assistance?

### Takeaway
The benchmark community has converged on two families of checks: soft string/structure metrics (normalized edit distance, TEDS for tables, CDM for formulas, reading-order edit distance, Hungarian-matched headings/tables/figures) and unit-test-style "facts" (text present, text absent, order A-before-B, table-cell relations). Both can run locally without an LLM against the deterministic text layer. LLM-as-judge per page is considered the most practical holistic check, but it needs a separate judge model, a rubric that separates formatting from content errors, and calibration against humans.

### Cited Findings
- olmOCR-bench design:
  - Each "fact" is "very simple, unambiguous, and machine-checkable, similar to a unit test". It deliberately avoids "soft metrics like edit distance".
  - Test types: text presence (fuzzy matching allowed, optionally within the first/last N characters); text absence, e.g. that headers/footers/page numbers do NOT appear; natural reading order (block A before B); tables (Markdown or HTML accepted); math (must render in KaTeX).
  - Tests are "not position sensitive" except header/footer checks.
  - Source: [olmOCR-bench README](https://github.com/allenai/olmocr/tree/main/olmocr/bench)
- OmniDocBench scores text by normalized edit distance, formulas by CDM, tables by TEDS/TEDS-S and reading order by edit distance. Its v1.5 update added hybrid matching so formulas output as Unicode are not unfairly penalised — [OmniDocBench README](https://github.com/opendatalab/OmniDocBench)
- kapa.ai evaluation design:
  - Headers matched by normalized edit distance plus the Hungarian algorithm (recall, precision, level accuracy, position).
  - Tables matched on flattened cell text (cell-text similarity, span accuracy, dimension overlap).
  - Figures matched per page by bbox IoU and checked for placement "under the correct section header".
  - Body text compared per page after removing tables and figures (`flow_text_similarity`).
  - Weights: headers 1.5×, others 1×.
  - Source: [kapa.ai blog](https://www.kapa.ai/blog/the-best-pdf-converter-for-rag)
- The pdfmarkdown.app benchmark uses answer keys, human-reviewed per-tool "defect ledgers" and dependency-free deterministic scoring scripts. It reports a "silent errors" column (e.g. Mathpix 2, pdf2md 1) — [pdf-to-markdown-benchmark](https://github.com/pdfmarkdownapp/pdf-to-markdown-benchmark)
- Nanonets argues exact-match and edit-distance metrics penalise harmless formatting differences, and that "LLM-as-judge is currently the most practical way to evaluate these systems—despite its imperfections" — [Nanonets blog](https://nanonets.com/blog/evaluating-ocr-to-markdown-systems-is-fundamentally-broken-and-why-thats-hard-to-fix/)
- A DAISY study found vision-LLM transcribers can silently "improve" text. It notes that outputs inevitably differ in non-error ways such as page-boundary markers, so checks should separate formatting from content errors — [DAISY](https://daisy.org/activities/projects/ai-special-interest-group/can-a-vision-llm-faithfully-transcribe-two-million-words/)
- In diagram-to-code evaluation, using the same model for generation and verification creates "circular validation"; a separate VLM checks visibility of each node/edge — [arXiv 2604.04009](https://arxiv.org/pdf/2604.04009)
- Datalab's OmniParseBench likewise uses 16,288 pass/fail unit tests over text/reading order, tables and layout — [Marker README](https://github.com/datalab-to/marker)

### Inferences
Concrete, LLM-free checks for the app's verification stage, adapted from the methods above:
- (a) **Coverage/recall per page**: tokenise the pypdfium2 text layer and the final Markdown for that page (strip Markdown syntax, normalise Unicode/whitespace/hyphenation). Flag pages below roughly 0.97 token recall, excluding detected furniture.
- (b) **Precision / hallucination**: count Markdown tokens absent from the text layer. This is critical whenever OCR or a VLM produced the text.
- (c) **Furniture absence tests**: lines repeated at the same y-band on ≥50% of pages, plus page-number regexes, must not appear in the body (olmOCR-style "absent" tests).
- (d) **Structure counts**: Markdown headings vs the PDF outline/TOC (PyMuPDF `toc_items`) or vs the converter's `section-header` boxes; tables in Markdown vs detected table boxes; image links vs picture boxes; table row/column counts vs detected cell grid.
- (e) **Order tests**: sample pairs of consecutive text-layer lines and assert their relative order in the Markdown.
- (f) **OCR cross-check**:
  - On scanned or garbled pages, compute CER between two engines (e.g. RapidOCR vs Windows.Media.Ocr) and flag disagreement.
  - On born-digital pages, OCR a rendered crop and compare it to the text layer to detect broken ToUnicode maps or garbled glyphs.
- (g) **Render-back comparison**: Markdown → HTML → PDF and visual diffing is possible but likely low value versus (a)–(f).
- LLM-assisted pattern: per page, send the page image plus the Markdown block(s) to a judge model with a rubric (text fidelity, omissions, table structure, heading level, reading order, figure handling, hallucination/editorialising, formatting-only differences ignored). Use a different model than the converter. Calibrate on a small human-labelled set. Run only on pages flagged by (a)–(f) to save cost and time.

### Gaps
- No published, validated per-page LLM-judge rubric for PDF→Markdown was found.
- A search summary claimed an LLM table judge reached Pearson r=0.93 with humans; the source paper was not verified.
- No study quantifying how well text-layer recall predicts downstream RAG answer quality was found (OHRBench-type work not reviewed).

## Q6. Cloud options as optional fallback, and their data-privacy implications

### Takeaway
Cloud parsers (Azure AI Document Intelligence / Content Understanding, Google Document AI's Gemini layout parser, Mistral OCR 3, LlamaParse, Reducto) offer the highest accuracy on hard pages, but every one involves sending confidential pages off-device, with retention from "deleted after 24 h" (Azure, Reducto ZDR plans) to a 48 h cache (LlamaParse). For an offline-first app they should be strictly opt-in, per document or page, and preferably limited to pages that fail local verification.

### Cited Findings
- Azure AI Document Intelligence:
  - Processes data "in the same region where the Document Intelligence resource was created" and temporarily stores inputs and results in shared regional Azure Storage, logically isolated.
  - "The service stores submitted input data and analyze results for 24 hours after an analysis operation completes… not used for any other purpose". A `Delete Analyze Result` API permits earlier deletion.
  - Source: [Azure DI data privacy](https://learn.microsoft.com/en-us/azure/foundry/responsible-ai/document-intelligence/data-privacy-security)
  - MarkItDown ships `az-doc-intel` and `az-content-understanding` extras. Content Understanding adds "cloud-based layout analysis and OCR for scanned PDFs, complex tables" and structured field extraction — [MarkItDown README](https://github.com/microsoft/markitdown)
- Google Document AI Gemini layout parser:
  - A multi-stage parse-then-chunk pipeline that keeps heading context in chunks and generates textual descriptions for figures, charts and tables.
  - Processor versions such as `pretrained-layout-parser-v1.5-2025-08-25` (a preview powered by Gemini 3 Pro).
  - Limits in the RAG Engine integration: 20 MB and 500 pages per PDF.
  - Source: [Google layout parser docs](https://docs.cloud.google.com/document-ai/docs/layout-parse-chunk), [RAG Engine integration](https://docs.cloud.google.com/gemini-enterprise-agent-platform/build/rag-engine/layout-parser-integration)
  - Data-use and retention terms were not found in the pages searched.
- Mistral OCR 3 (`mistral-ocr-2512`):
  - Price: $2 per 1,000 pages ($3 per 1,000 annotated pages); Batch API $1 per 1,000 pages.
  - Mistral offers self-hosted deployment for strict data requirements.
  - Source: [Mistral model card](https://docs.mistral.ai/models/ocr-3-25-12), [Mistral OCR 3 announcement](https://mistral.ai/news/mistral-ocr-3)
  - No Mistral-published zero-data-retention statement for direct API use was found. A reseller (Opper) advertises ZDR on its own route — [Opper](https://opper.ai/mistral/mistral-ocr-2512)
  - The Mistral OCR API scored 72.0 on olmOCR-bench (Oct 2025 table) — [olmOCR README](https://github.com/allenai/olmocr)
- LlamaParse:
  - Uploaded files are cached for 48 hours "to avoid duplicate processing costs" and then deleted. Job results follow separate rules, and files/jobs can be deleted via API.
  - Source: [LlamaParse data retention](https://developers.llamaindex.ai/llamaparse/general/data_retention/), [LlamaParse privacy & security](https://developers.llamaindex.ai/llamaparse/general/enterprise-readiness/data-privacy-security/)
  - It tops Datalab's OmniParseBench table at 90.4, a competitor-run benchmark — [Marker README](https://github.com/datalab-to/marker)
- Reducto:
  - Zero-retention policy on the "Growth" tier and above: API data expires within 24 hours, with exceptions for Studio jobs and `persist_results`.
  - Offers multi-tenant cloud, customer VPC, on-prem and air-gapped deployments, and advertises SOC 2 Type II, HIPAA/BAA and "Zero Data Retention (retention=0)".
  - Source: [Reducto security policies](https://docs.reducto.ai/security/policies), [Reducto trust center](https://llms.reducto.ai/trust-center-on-prem-zero-retention-hipaa-soc2-baa)
- Some local tools also have optional "phone-home" paths:
  - Docling remote picture description requires `enable_remote_services=True` — [Docling enrichments](https://docling-project.github.io/docling/usage/enrichments/)
  - MarkItDown captions/OCR plugin use web LLM services — [MarkItDown README](https://github.com/microsoft/markitdown)
  - Marker core depends on `openai`, `anthropic` and `google-genai` clients for its LLM mode — [PyPI marker-pdf](https://pypi.org/project/marker-pdf/)

### Inferences
- The app should default to fully local processing and expose cloud fallback only with explicit per-document consent. It should send only failing pages (not whole documents), log what was sent where, and prefer providers with contractual zero or short retention and in-region processing (Azure DI's 24 h + delete API; Reducto ZDR tiers). Where possible it should reuse the organisation's existing cloud tenant and DPA.
- Local tools' optional remote features (Docling remote services, MarkItDown LLM captioning, Marker LLM mode) should be hard-disabled by default in the app's configuration, so confidential content never leaves the laptop unintentionally.
- Proxy note: all cloud SDKs (and HF model downloads) must work through the corporate HTTP proxy. Bundling models avoids the latter entirely.

### Gaps
- Not collected: pricing for Azure DI/Content Understanding and Google Document AI layout parser (Dec 2026); Google's data-retention/training terms for Document AI; Mistral's first-party ZDR terms.
- LlamaParse zero-retention or on-prem availability is unclear from public pages. A community post claims SOC 2, but no official statement was verified.
- No independent 2026 accuracy comparison of the cloud services against each other was found. Existing comparisons are vendor-run (e.g. Datalab's OmniParseBench).
