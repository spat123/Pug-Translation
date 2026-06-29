# Translation APIs & small models — options for Quick Translator

Quick reference for integrating translation into a Figma plugin (HTTP `fetch` only; no local GPU in the plugin runtime).

## Already integrated in this plugin

| API | Type | Cost | Notes |
|-----|------|------|-------|
| **Google Translate (unofficial)** | Cloud proxy | Free, unstable | `translate.googleapis.com` — no key, may break / ToS risk |
| **MyMemory** | Cloud API | Free tier | ~1000 words/day anonymous; better with email param |
| **LibreTranslate** | OSS + public instance | Free / self-host | `libretranslate.de` — rate limits on public server |

## Best free cloud APIs to add next

| API | Free tier | API key | Fit for plugin |
|-----|-----------|---------|----------------|
| **Azure Microsoft Translator (F0)** | **2M chars/month**, no expiry | Yes (Azure) | Excellent quality, stable REST, good for production |
| **DeepL API Free** | 500k chars/month | Yes | High quality; new free signups may be limited |
| **LibreTranslate.com** | Paid key on managed host | Optional | Same API as self-hosted LibreTranslate |
| **Lingva Translate** | Free public instances | No | Google proxy; instances often go down |

## Open-source / small models (self-hosted)

These are **not** tiny LLMs — they are compact **neural MT** models (CTranslate2 / Marian / NLLB), ideal for translation-only workloads.

| Project | Model size | How to use | Privacy |
|---------|------------|------------|---------|
| **[Argos Translate](https://github.com/argosopentech/argos-translate)** | ~50–200 MB per language pair | Python CLI / library | 100% local |
| **[LibreTranslate](https://github.com/LibreTranslate/LibreTranslate)** | Argos under the hood | Docker / `pip install libretranslate` → REST on `:5000` | Self-hosted |
| **[LTEngine](https://github.com/LibreTranslate/LTEngine)** | 1–27 GB (Gemma GGUF) | LibreTranslate-compatible API, local LLM | Self-hosted, heavier |
| **NLLB (Meta)** | 600M–3.3B | Via Hugging Face Inference API or self-host | API has limits; self-host needs GPU/CPU |

**Smallest practical setup for a team:** LibreTranslate in Docker on a small VPS (~$5–10/mo), unlimited volume, same API the plugin already supports — point `libre-translate-client.ts` to your instance URL.

## Not suitable inside Figma plugin directly

- Running Argos/NLLB **inside** the plugin (no Python, no model files in iframe)
- LTEngine / llama.cpp (too heavy for Figma sandbox)
- Browser WASM MT — possible in theory but not maintained for this stack

## Smallest open-source MT models (translation-only, not chat LLMs)

| Model / stack | Approx. size | Languages | Notes |
|---------------|--------------|-----------|-------|
| **Argos Translate** (Marian/OPUS) | **~50–200 MB per pair** | 30+ pairs | Smallest practical local MT; Python only |
| **LibreTranslate** | Same as Argos | Many | REST API; plugin already supports it |
| **NLLB-200 distilled 600M** | ~2.4 GB | 200 langs | One model for all langs; needs GPU or slow CPU |
| **M2M100 418M** | ~1.6 GB | 100 langs | Meta multilingual |
| **Helsinki-NLP OPUS-MT** | ~300 MB/pair | Per pair | Hugging Face; good quality/size tradeoff |

**LLM-based translation (heavier, not “small”):** LTEngine (Gemma 1–27 GB), Ollama + any model — overkill for UI strings.

**Free API with good limits:** Azure Translator F0 — **2M characters/month**, no credit card on free tier in many regions. Best next integration for stability.

**Cannot run inside Figma plugin:** WASM/on-device models would need a separate bundling effort; Argos/NLLB require Python or native runtime.

## Recommendation for Quick Translator

1. **Short term:** Keep Google + MyMemory + LibreTranslate; add **Azure Translator F0** (2M chars/mo) as a stable keyed option.
2. **Privacy-focused users:** Document self-hosted LibreTranslate URL in plugin settings (custom endpoint).
3. **Quality upgrade:** DeepL or Azure before adding local LLM (LTEngine).

## Example: Azure Translator (future integration)

```
POST https://api.cognitive.microsofttranslator.com/translate?api-version=3.0&to={target}
Headers: Ocp-Apim-Subscription-Key, Ocp-Apim-Subscription-Region
Body: [{ "Text": "Hello" }]
```

Add to `manifest.json` `networkAccess`: `https://api.cognitive.microsofttranslator.com`
