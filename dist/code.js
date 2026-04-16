"use strict";
var figmaPluginCode = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __esm = (fn, res) => function __init() {
    return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
  };
  var __commonJS = (cb, mod) => function __require() {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  };
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };

  // src/selection-handler.ts
  function extractLangCode(name) {
    const langMatch = name.match(/\/([a-zA-Z]{2}(?:-[a-zA-Z]{2})?)\/$/);
    return langMatch ? langMatch[1].toLowerCase() : null;
  }
  function analyzeSelection(selection) {
    if (selection.length === 0) {
      return { mode: "none", nodes: [], reason: "No layers selected." };
    }
    if (selection.length === 1) {
      const node = selection[0];
      const langCode = extractLangCode(node.name);
      const state = {
        mode: "single",
        nodes: [{ id: node.id, name: node.name, langCode: langCode !== null ? langCode : void 0 }]
      };
      console.log("[analyzeSelection] Result:", state.mode);
      return state;
    }
    const multiNodes = [];
    let hasLangCodeCount = 0;
    for (const node of selection) {
      if (node.type === "RECTANGLE" || node.type === "ELLIPSE" || node.type === "LINE" || node.type === "POLYGON" || node.type === "STAR" || node.type === "VECTOR" || node.type === "TEXT") {
        continue;
      }
      const langCode = extractLangCode(node.name);
      multiNodes.push({ id: node.id, name: node.name, langCode: langCode !== null ? langCode : void 0 });
      if (langCode) {
        hasLangCodeCount++;
      }
    }
    let finalState;
    if (multiNodes.length < 2) {
      if (multiNodes.length === 1) {
        finalState = { mode: "single", nodes: multiNodes };
      } else {
        finalState = { mode: "invalid", nodes: [], reason: "Selection does not contain valid nodes for multi-translation." };
      }
    } else if (hasLangCodeCount === multiNodes.length) {
      finalState = { mode: "multi", nodes: multiNodes };
    } else {
      finalState = { mode: "invalid", nodes: [], reason: "Not all selected nodes have a language code like /XX/ in their name." };
    }
    console.log("[analyzeSelection] Result:", finalState.mode);
    return finalState;
  }
  function sendUIState(state, targetLang, apiChoice) {
    const messagePayload = Object.assign({}, state, {
      targetLang,
      apiChoice
    });
    console.log("[sendUIState] Sending state:", messagePayload.mode, messagePayload);
    figma.ui.postMessage({
      type: "updateState",
      payload: messagePayload
    });
  }
  var init_selection_handler = __esm({
    "src/selection-handler.ts"() {
      "use strict";
    }
  });

  // src/figma-helpers.ts
  function findAllTextNodes(nodes) {
    const textNodes = [];
    function traverse(node) {
      if (node.type === "TEXT") {
        textNodes.push(node);
      } else if ("children" in node) {
        if (Array.isArray(node.children)) {
          node.children.forEach(traverse);
        }
      }
    }
    nodes.forEach(traverse);
    return textNodes;
  }
  function collectUniqueFontsFromNodes(textNodes) {
    const allFonts = /* @__PURE__ */ new Map();
    textNodes.forEach((node) => {
      if (typeof node.fontName === "symbol") {
        const segments = node.getStyledTextSegments(["fontName"]);
        segments.forEach((segment) => {
          const fontKey = `${segment.fontName.family}-${segment.fontName.style}`;
          if (!allFonts.has(fontKey)) {
            allFonts.set(fontKey, segment.fontName);
          }
        });
      } else if (node.fontName) {
        const fontKey = `${node.fontName.family}-${node.fontName.style}`;
        if (!allFonts.has(fontKey)) {
          allFonts.set(fontKey, node.fontName);
        }
      }
    });
    return Array.from(allFonts.values());
  }
  async function getAvailableFontsIndex() {
    const available = await figma.listAvailableFontsAsync();
    const availableKeySet = /* @__PURE__ */ new Set();
    const familyToStyles = /* @__PURE__ */ new Map();
    for (const f of available) {
      const key = `${f.fontName.family}__${f.fontName.style}`;
      availableKeySet.add(key);
      const set = familyToStyles.get(f.fontName.family) || /* @__PURE__ */ new Set();
      set.add(f.fontName.style);
      familyToStyles.set(f.fontName.family, set);
    }
    return { availableKeySet, familyToStyles };
  }
  function findFallbackFont(desired, availableKeySet, familyToStyles) {
    const desiredKey = `${desired.family}__${desired.style}`;
    if (availableKeySet.has(desiredKey)) return desired;
    const regularKey = `${desired.family}__Regular`;
    if (availableKeySet.has(regularKey)) return { family: desired.family, style: "Regular" };
    const styles = familyToStyles.get(desired.family);
    if (styles && styles.size > 0) {
      const firstStyle = Array.from(styles)[0];
      return { family: desired.family, style: firstStyle };
    }
    const interKey = `Inter__Regular`;
    if (availableKeySet.has(interKey)) return { family: "Inter", style: "Regular" };
    return null;
  }
  async function preloadFonts(fonts) {
    const { availableKeySet, familyToStyles } = await getAvailableFontsIndex();
    const uniqueDesiredKeys = /* @__PURE__ */ new Set();
    const desiredList = [];
    for (const f of fonts) {
      const key = `${f.family}__${f.style}`;
      if (!uniqueDesiredKeys.has(key)) {
        uniqueDesiredKeys.add(key);
        desiredList.push(f);
      }
    }
    const toLoad = [];
    const failed = [];
    const fallbackMap = {};
    for (const f of desiredList) {
      const key = `${f.family}__${f.style}`;
      const fallback = findFallbackFont(f, availableKeySet, familyToStyles);
      if (fallback) {
        toLoad.push(fallback);
        if (fallback.family !== f.family || fallback.style !== f.style) {
          fallbackMap[key] = fallback;
        }
      } else {
        failed.push(f);
      }
    }
    const loadUnique = /* @__PURE__ */ new Map();
    for (const f of toLoad) {
      loadUnique.set(`${f.family}__${f.style}`, f);
    }
    const uniqueToLoad = Array.from(loadUnique.values());
    const results = await Promise.allSettled(uniqueToLoad.map((f) => figma.loadFontAsync(f)));
    const loaded = [];
    const trulyFailedKeys = /* @__PURE__ */ new Set();
    results.forEach((r, i) => {
      const font = uniqueToLoad[i];
      const key = `${font.family}__${font.style}`;
      if (r.status === "fulfilled") {
        loaded.push(font);
      } else {
        trulyFailedKeys.add(key);
      }
    });
    for (const desiredKey of Object.keys(fallbackMap)) {
      const fb = fallbackMap[desiredKey];
      const fbKey = `${fb.family}__${fb.style}`;
      if (trulyFailedKeys.has(fbKey)) {
        delete fallbackMap[desiredKey];
        const [family, style] = desiredKey.split("__");
        failed.push({ family, style });
      }
    }
    console.log("Fonts preload summary:", {
      loaded: loaded.map((f) => `${f.family} ${f.style}`),
      failed: failed.map((f) => `${f.family} ${f.style}`),
      replaced: Object.entries(fallbackMap).map(([k, v]) => `${k} -> ${v.family} ${v.style}`)
    });
    return { loaded, failed, fallbackMap };
  }
  var init_figma_helpers = __esm({
    "src/figma-helpers.ts"() {
      "use strict";
    }
  });

  // src/google-translate-client.ts
  async function translateText(text, targetLang) {
    if (!text.trim()) {
      return text;
    }
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${targetLang}&dt=t&q=${encodeURIComponent(text)}`;
    try {
      const response = await fetch(url);
      if (!response.ok) {
        let errorText = `HTTP error ${response.status}`;
        try {
          const errorData = await response.text();
          if (errorData.length > 0 && errorData.length < 500) {
            errorText = `${errorText}: ${errorData}`;
          }
        } catch (e) {
        }
        throw new Error(errorText);
      }
      const data = await response.json();
      if (Array.isArray(data) && Array.isArray(data[0]) && Array.isArray(data[0][0]) && typeof data[0][0][0] === "string") {
        const translated = data[0].map((segment) => segment[0]).join("");
        return translated;
      } else {
        console.error("Unexpected response structure from Google Translate API:", data);
        throw new Error("Could not parse translation response.");
      }
    } catch (error) {
      console.error("Google Translate API request failed:", error);
      throw new Error(`Translation failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  var init_google_translate_client = __esm({
    "src/google-translate-client.ts"() {
      "use strict";
    }
  });

  // src/libre-translate-client.ts
  async function translateTextLibre(text, targetLang, sourceLang = "auto") {
    if (!text.trim()) {
      return text;
    }
    const libreTranslateUrl = "https://libretranslate.de/translate";
    try {
      const response = await fetch(libreTranslateUrl, {
        method: "POST",
        body: JSON.stringify({
          q: text,
          source: sourceLang,
          target: targetLang,
          format: "text"
          // Request plain text translation
        }),
        headers: {
          "Content-Type": "application/json"
        }
      });
      if (!response.ok) {
        let errorText = `LibreTranslate API error ${response.status}`;
        try {
          const errorData = await response.json();
          errorText = `${errorText}: ${errorData && errorData.error ? errorData.error : response.statusText}`;
        } catch (e) {
          errorText = `${errorText}: ${response.statusText}`;
        }
        throw new Error(errorText);
      }
      const data = await response.json();
      if (data && typeof data.translatedText === "string") {
        return data.translatedText;
      } else {
        console.error("Unexpected response structure from LibreTranslate API:", data);
        throw new Error("Could not parse LibreTranslate response.");
      }
    } catch (error) {
      console.error("LibreTranslate API request failed:", error);
      let detailMessage = "Unknown error";
      if (error instanceof Error) {
        detailMessage = error.message;
      } else if (typeof error === "object" && error !== null && "message" in error && typeof error.message === "string") {
        detailMessage = error.message;
      } else {
        detailMessage = String(error);
      }
      throw new Error(`Translation failed (LibreTranslate): ${detailMessage}`);
    }
  }
  var init_libre_translate_client = __esm({
    "src/libre-translate-client.ts"() {
      "use strict";
    }
  });

  // src/my-memory-client.ts
  async function translateTextMyMemory(text, targetLang, sourceLang = "auto") {
    if (!text.trim()) {
      return text;
    }
    const langPair = `${sourceLang}|${targetLang}`;
    const apiUrl = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${langPair}`;
    try {
      const response = await fetch(apiUrl);
      if (!response.ok) {
        throw new Error(`MyMemory API HTTP error ${response.status}: ${response.statusText}`);
      }
      const data = await response.json();
      if (data && data.responseData && data.responseData.translatedText) {
        if (data.responseStatus && data.responseStatus !== 200) {
          const details = data.responseDetails || "No details provided";
          console.warn(`MyMemory API reported status ${data.responseStatus}: ${details}`);
        }
        return data.responseData.translatedText;
      } else if (data && data.responseStatus && data.responseStatus !== 200) {
        throw new Error(`MyMemory API error: ${data.responseDetails || `Status ${data.responseStatus}`}`);
      } else {
        console.error("Unexpected response structure from MyMemory API:", data);
        throw new Error("Could not parse MyMemory response or find translatedText.");
      }
    } catch (error) {
      console.error("MyMemory API request failed:", error);
      throw new Error(`Translation failed (MyMemory): ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  var init_my_memory_client = __esm({
    "src/my-memory-client.ts"() {
      "use strict";
    }
  });

  // src/style-restorer.ts
  async function restoreStylesForSegments(node, originalSegments, settledResults, fallbackMap = {}) {
    console.log("[restoreStyles] Starting style restoration...");
    console.log("[restoreStyles] Original Segments:", JSON.parse(JSON.stringify(originalSegments)));
    console.log("[restoreStyles] Settled Results:", JSON.parse(JSON.stringify(settledResults)));
    if (originalSegments.length > 0) {
      const firstSegmentFill = originalSegments[0].fills;
      if (firstSegmentFill && typeof firstSegmentFill !== "symbol") {
        try {
          console.log(`[restoreStyles] Pre-applying first segment fill to [0, ${node.characters.length}]`);
          await node.setRangeFills(0, node.characters.length, firstSegmentFill);
        } catch (preFillError) {
          console.error(`[restoreStyles] Error pre-applying fill:`, preFillError.message);
        }
      }
    }
    let currentPosition = 0;
    for (let i = 0; i < originalSegments.length; i++) {
      const originalSegment = originalSegments[i];
      const result = settledResults[i];
      let translatedSegmentLength = 0;
      if (result.status === "fulfilled") {
        translatedSegmentLength = result.value.text.length;
      } else {
        translatedSegmentLength = originalSegment.characters.length;
        console.warn(`[restoreStyles] Segment ${i} translation failed or was skipped, using original length ${translatedSegmentLength}`);
      }
      console.log(`[restoreStyles] Calculated length for segment ${i}: ${translatedSegmentLength}`);
      const start = currentPosition;
      const end = currentPosition + translatedSegmentLength;
      console.log(`[restoreStyles] Applying styles for segment ${i}: range [${start}, ${end}]`);
      if (start === end) {
        console.log(`[restoreStyles] Skipping segment ${i} because length is 0.`);
        continue;
      }
      try {
        console.log(`  -> Font: ${JSON.stringify(originalSegment.fontName)}, Size: ${originalSegment.fontSize}`);
        let fontToApply = originalSegment.fontName;
        if (typeof originalSegment.fontName !== "symbol") {
          const desired = originalSegment.fontName;
          const desiredKey = `${desired.family}__${desired.style}`;
          const fb = fallbackMap[desiredKey];
          if (fb) {
            console.log(`  -> Using fallback font for segment ${i}: ${fb.family} ${fb.style}`);
            fontToApply = fb;
          }
        }
        await node.setRangeFontName(start, end, fontToApply);
        if (originalSegment.fontSize) await node.setRangeFontSize(start, end, originalSegment.fontSize);
        if (i > 0 && originalSegment.fills) {
          if (typeof originalSegment.fills !== "symbol") {
            console.log(`  -> Applying Fill for segment ${i}: ${JSON.stringify(originalSegment.fills)}`);
            await node.setRangeFills(start, end, originalSegment.fills);
          } else {
            console.warn(`[restoreStyles] Skipping mixed fills for segment ${i}`);
          }
        } else if (i === 0) {
          console.log(`  -> Skipping Fill for segment 0 (already pre-applied).`);
        }
        if (originalSegment.letterSpacing) await node.setRangeLetterSpacing(start, end, originalSegment.letterSpacing);
        if (originalSegment.lineHeight) await node.setRangeLineHeight(start, end, originalSegment.lineHeight);
        if (originalSegment.textCase) await node.setRangeTextCase(start, end, originalSegment.textCase);
        if (originalSegment.textDecoration) await node.setRangeTextDecoration(start, end, originalSegment.textDecoration);
        if (originalSegment.hyperlink) await node.setRangeHyperlink(start, end, originalSegment.hyperlink);
        if (originalSegment.listOptions) await node.setRangeListOptions(start, end, originalSegment.listOptions);
        if (originalSegment.indentation) await node.setRangeIndentation(start, end, originalSegment.indentation);
        if (originalSegment.paragraphIndent) await node.setRangeParagraphIndent(start, end, originalSegment.paragraphIndent);
        if (originalSegment.paragraphSpacing) await node.setRangeParagraphSpacing(start, end, originalSegment.paragraphSpacing);
      } catch (styleError) {
        console.error(`[restoreStyles] Error applying style for segment ${i} [${start}, ${end}]:`, styleError.message);
      }
      currentPosition = end;
    }
    console.log("[restoreStyles] Style restoration finished.");
  }
  var init_style_restorer = __esm({
    "src/style-restorer.ts"() {
      "use strict";
    }
  });

  // src/exchange-rates.ts
  var exchange_rates_exports = {};
  __export(exchange_rates_exports, {
    getUsdBaseRates: () => getUsdBaseRates,
    getUsdPerUnit: () => getUsdPerUnit,
    invalidateRatesCache: () => invalidateRatesCache,
    refreshRates: () => refreshRates
  });
  async function getUsdBaseRates() {
    const now = Date.now();
    if (cachedRates && cachedAt && now - cachedAt < CACHE_TTL_MS) {
      return cachedRates;
    }
    try {
      const res = await fetch("https://api.exchangerate.host/latest?base=USD");
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (!data || !data.rates) throw new Error("Invalid response");
      cachedRates = data.rates;
      cachedAt = now;
      return cachedRates;
    } catch (e) {
      console.error("[exchange-rates] Failed to fetch rates:", e);
      const fallback = { EUR: 0.85, GBP: 0.75, RUB: 90, KZT: 520, USD: 1 };
      cachedRates = fallback;
      cachedAt = now;
      return cachedRates;
    }
  }
  async function getUsdPerUnit() {
    const rates = await getUsdBaseRates();
    const out = {};
    for (const [code, rate] of Object.entries(rates)) {
      if (rate && typeof rate === "number" && rate > 0) {
        out[code.toLowerCase()] = 1 / rate;
      }
    }
    out["usd"] = 1;
    return out;
  }
  function invalidateRatesCache() {
    cachedRates = null;
    cachedAt = null;
  }
  async function refreshRates() {
    invalidateRatesCache();
    return await getUsdBaseRates();
  }
  var CACHE_TTL_MS, cachedAt, cachedRates;
  var init_exchange_rates = __esm({
    "src/exchange-rates.ts"() {
      "use strict";
      CACHE_TTL_MS = 1e3 * 60 * 60;
      cachedAt = null;
      cachedRates = null;
    }
  });

  // src/heuristics.ts
  function restoreCaseIfOnlyCaseOrSpaceChanged(originalSegmentText, translatedText) {
    const originalNormalized = originalSegmentText.toLowerCase().replace(/\s+/g, "");
    const translatedNormalized = translatedText.toLowerCase().replace(/\s+/g, "");
    if (originalNormalized === translatedNormalized && originalNormalized.length > 0) {
      console.log(`  [Heuristic 1] Case/space mismatch detected. Using original: '${originalSegmentText}'`);
      return originalSegmentText;
    }
    return null;
  }
  function restoreCapitalization(originalText, translatedText) {
    const regex = new RegExp(`\\b([A-Z]+[a-z]+[A-Z][A-Za-z]*)\\b|\\b([A-Z]{2,})\\b|(?<!^|\\.\\s+|\\s-|\\s"|\\s'|\\s\\()([A-Z][a-z]+(?:\\b|(?=\\s)))(?!\\s*\\.)`, "g");
    let match;
    const potentialProperNouns = /* @__PURE__ */ new Set();
    while ((match = regex.exec(originalText)) !== null) {
      potentialProperNouns.add(match[1] || match[2] || match[3]);
    }
    if (potentialProperNouns.size === 0) {
      return translatedText;
    }
    console.log(`  [Heuristic 2] Potential proper nouns in '${originalText}':`, Array.from(potentialProperNouns));
    let correctedText = translatedText;
    potentialProperNouns.forEach((origWord) => {
      const lowerOrigWord = origWord.toLowerCase();
      const escapedLowerOrigWord = lowerOrigWord.replace(/[-\/\\^$*+?.()|[\]{}]/g, "\\$&");
      const searchRegex = new RegExp(`\\b${escapedLowerOrigWord}\\b`, "gi");
      let replaced = false;
      correctedText = correctedText.replace(searchRegex, (foundMatch) => {
        if (foundMatch.toLowerCase() === lowerOrigWord) {
          console.log(`  [Heuristic 2] Restoring case: Replacing '${foundMatch}' with '${origWord}'`);
          replaced = true;
          return origWord;
        }
        return foundMatch;
      });
      if (!replaced) {
        console.log(`  [Heuristic 2] Word '${lowerOrigWord}' not found as whole word in '${correctedText}', skipping replacement for '${origWord}'.`);
      }
    });
    return correctedText;
  }
  async function convertCurrenciesInText(originalText, targetLang) {
    const currencyRegex = /(\d{1,3}(?:[,\s\u00A0]?\d{3})*(?:[.,]\d{1,2})?)\s*(₽|руб|р|rub|usd|\$|eur|€|gbp|£|₸|kzt|тг\.?|тенге)/gi;
    let hasConversions = false;
    let result = originalText;
    const parts = [];
    let lastIndex = 0;
    let m;
    currencyRegex.lastIndex = 0;
    while ((m = currencyRegex.exec(originalText)) !== null) {
      const idx = m.index;
      const pre = originalText.slice(lastIndex, idx);
      parts.push(pre);
      const amountRaw = m[1];
      const currencyRaw = m[2];
      const numeric = parseFloat(amountRaw.replace(/\s/g, "").replace(",", "."));
      try {
        const converted = await convertCurrency(numeric, currencyRaw.toLowerCase(), targetLang);
        if (converted) {
          hasConversions = true;
          parts.push(converted);
        } else {
          parts.push(m[0]);
        }
      } catch (e) {
        console.error("[Currency] conversion error for", m[0], e);
        parts.push(m[0]);
      }
      lastIndex = currencyRegex.lastIndex;
    }
    parts.push(originalText.slice(lastIndex));
    result = parts.join("");
    return hasConversions ? result : null;
  }
  async function convertCurrency(amount, sourceCurrency, targetLang) {
    var _a;
    try {
      const usdPerUnit = await getUsdPerUnit();
      const src = sourceCurrency.toLowerCase();
      let sourceKey = null;
      if (["$", "usd", "us$", "dollar"].includes(src)) sourceKey = "usd";
      else if (["\u20AC", "eur", "euro"].includes(src)) sourceKey = "eur";
      else if (["\xA3", "gbp", "pound"].includes(src)) sourceKey = "gbp";
      else if (["\u20BD", "\u0440\u0443\u0431", "\u0440", "rub"].includes(src)) sourceKey = "rub";
      else if (["\u20B8", "kzt", "\u0442\u0433", "\u0442\u0433.", "\u0442\u0435\u043D\u0433\u0435"].includes(src)) sourceKey = "kzt";
      else if (usdPerUnit[src]) sourceKey = src;
      if (!sourceKey) return null;
      const sourceRateUSD = usdPerUnit[sourceKey];
      const targetLangNorm = targetLang.toLowerCase().split("-")[0];
      let targetCurrencyCode = "USD";
      switch (targetLangNorm) {
        case "ru":
        case "rus":
          targetCurrencyCode = "RUB";
          break;
        case "en":
        case "eng":
          targetCurrencyCode = "USD";
          break;
        case "de":
        case "ger":
          targetCurrencyCode = "EUR";
          break;
        case "fr":
        case "fre":
          targetCurrencyCode = "EUR";
          break;
        case "es":
        case "spa":
          targetCurrencyCode = "EUR";
          break;
        case "it":
        case "ita":
          targetCurrencyCode = "EUR";
          break;
        case "et":
        case "est":
          targetCurrencyCode = "EUR";
          break;
        case "gb":
        case "gbr":
          targetCurrencyCode = "GBP";
          break;
        case "kk":
        case "kaz":
          targetCurrencyCode = "KZT";
          break;
        default:
          targetCurrencyCode = "USD";
      }
      const targetKey = targetCurrencyCode.toLowerCase();
      const targetRateUSD = (_a = usdPerUnit[targetKey]) != null ? _a : usdPerUnit["usd"];
      const amountInUSD = amount * sourceRateUSD;
      const amountInTarget = amountInUSD / targetRateUSD;
      const localeByLang = {
        ru: "ru-RU",
        en: "en-US",
        de: "de-DE",
        fr: "fr-FR",
        es: "es-ES",
        it: "it-IT",
        gb: "en-GB",
        et: "et-EE",
        kk: "kk-KZ"
      };
      const locale = localeByLang[targetLangNorm] || "en-US";
      let formatted;
      try {
        if (typeof Intl !== "undefined" && Intl.NumberFormat) {
          const formatter = new Intl.NumberFormat(locale, { style: "currency", currency: targetCurrencyCode, maximumFractionDigits: 0 });
          formatted = formatter.format(Math.round(amountInTarget));
        } else {
          throw new Error("Intl not available");
        }
      } catch (e) {
        const rounded = Math.round(amountInTarget);
        const formattedNumber = rounded.toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");
        const symbolMap = { USD: "$", EUR: "\u20AC", GBP: "\xA3", RUB: "\u20BD", KZT: "\u20B8" };
        const symbol = symbolMap[targetCurrencyCode] || targetCurrencyCode;
        if (targetCurrencyCode === "USD" || targetCurrencyCode === "EUR" || targetCurrencyCode === "GBP") {
          formatted = `${symbol}${formattedNumber}`;
        } else {
          formatted = `${formattedNumber} ${symbol}`;
        }
      }
      console.log(`  [Currency] Converted ${amount} ${sourceCurrency.toUpperCase()} -> ${formatted} for lang ${targetLang}`);
      return formatted;
    } catch (err) {
      console.error("[Currency] convertCurrency failed:", err);
      return null;
    }
  }
  var init_heuristics = __esm({
    "src/heuristics.ts"() {
      "use strict";
      init_exchange_rates();
    }
  });

  // src/dictionary-storage.ts
  function generateSimpleId(prefix = "id") {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 9)}`;
  }
  async function ensureStorageIsRead() {
    if (localDictionaryData !== null) {
      return;
    }
    if (storageReadPromise) {
      return storageReadPromise;
    }
    storageReadPromise = (async () => {
      try {
        console.log("[DictionaryStorage] Reading data from clientStorage...");
        const storedData = await figma.clientStorage.getAsync(STORAGE_KEY);
        if (typeof storedData === "object" && storedData !== null) {
          localDictionaryData = storedData;
          console.log(`[DictionaryStorage] Data read successfully, ${Object.keys(localDictionaryData).length} libraries found.`);
        } else {
          localDictionaryData = {};
          console.log("[DictionaryStorage] No valid data found, initializing empty storage.");
        }
      } catch (e) {
        console.error("[DictionaryStorage] Error reading data from clientStorage:", e);
        if (e.message && e.message.includes("Cannot access client storage without a plugin ID")) {
          console.warn('[DictionaryStorage] Caught "Cannot access client storage" error. Initializing empty storage as a fallback.');
          localDictionaryData = {};
        } else {
          localDictionaryData = {};
        }
      }
    })();
    await storageReadPromise;
    storageReadPromise = null;
  }
  async function debouncedSaveDataToStorage() {
    if (saveTimeoutId !== null) {
      clearTimeout(saveTimeoutId);
      console.log("[DictionaryStorage] Debounce: Clearing previous save timeout.");
    }
    saveTimeoutId = setTimeout(async () => {
      if (localDictionaryData === null) {
        console.error("[DictionaryStorage] Debounce: Attempted to save when data is not loaded.");
        saveTimeoutId = null;
        return;
      }
      try {
        console.log(`[DictionaryStorage] Debounce: Saving data after ${SAVE_DEBOUNCE_DELAY}ms delay...`);
        await figma.clientStorage.setAsync(STORAGE_KEY, localDictionaryData);
        console.log("[DictionaryStorage] Debounce: Data saved successfully.");
      } catch (e) {
        console.error("[DictionaryStorage] Debounce: Error saving data to clientStorage:", e);
      }
      saveTimeoutId = null;
    }, SAVE_DEBOUNCE_DELAY);
  }
  async function getLibraryNameInternal(libraryId) {
    await ensureStorageIsRead();
    if (!localDictionaryData) {
      console.warn(`[getLibraryNameInternal] localDictionaryData is null.`);
      return null;
    }
    const libraryNamesSection = localDictionaryData["_library_names_"];
    if (!libraryNamesSection) {
      console.warn(`[getLibraryNameInternal] _library_names_ section not found.`);
      return null;
    }
    const nameEntry = libraryNamesSection[libraryId];
    if (!nameEntry) {
      console.warn(`[getLibraryNameInternal] Entry for libraryId "${libraryId}" not found in _library_names_.`);
      return null;
    }
    if (typeof nameEntry === "object" && nameEntry !== null && typeof nameEntry.name === "string") {
      console.log(`[getLibraryNameInternal] Found name for "${libraryId}": "${nameEntry.name}"`);
      return nameEntry.name || null;
    } else {
      console.warn(`[getLibraryNameInternal] Unexpected structure for library name entry "${libraryId}":`, nameEntry);
      return null;
    }
  }
  async function getLibraryIds() {
    await ensureMetadataIsRead();
    if (!localMetadata) return [];
    return Object.keys(localMetadata);
  }
  async function getLibraryData(libraryId) {
    await ensureStorageIsRead();
    if (!localDictionaryData || !localDictionaryData[libraryId]) {
      return null;
    }
    return localDictionaryData[libraryId];
  }
  async function deleteLibrary(libraryId) {
    await ensureMetadataIsRead();
    await ensureConceptDataIsRead();
    if (!localMetadata || !localConceptData) {
      console.error("[DictionaryStorage] Cannot delete library, storage not initialized.");
      return false;
    }
    if (!localMetadata[libraryId]) {
      console.warn(`[DictionaryStorage] Library metadata "${libraryId}" not found for deletion.`);
      if (!localConceptData[libraryId]) {
        console.warn(`[DictionaryStorage] Library concept data "${libraryId}" also not found.`);
      }
      return false;
    }
    if (libraryId === "__auto_cached__") {
      console.warn("[DictionaryStorage] Attempted to delete the __auto_cached__ library. Operation aborted.");
      return false;
    }
    let metadataDeleted = false;
    let conceptDataDeleted = false;
    if (localMetadata[libraryId]) {
      delete localMetadata[libraryId];
      metadataDeleted = true;
      console.log(`[DictionaryStorage] Library metadata "${libraryId}" deleted locally.`);
    }
    if (localConceptData[libraryId]) {
      delete localConceptData[libraryId];
      conceptDataDeleted = true;
      console.log(`[DictionaryStorage] Library concept data "${libraryId}" deleted locally.`);
    }
    if (metadataDeleted) {
      await debouncedSaveMetadataToStorage();
    }
    if (conceptDataDeleted) {
      await debouncedSaveConceptDataToStorage();
    }
    return metadataDeleted || conceptDataDeleted;
  }
  async function addLibrary(name) {
    await ensureMetadataIsRead();
    await ensureConceptDataIsRead();
    if (!localMetadata || !localConceptData) {
      console.error("[DictionaryStorage] Cannot add library, storage not initialized.");
      return null;
    }
    const trimmedName = name.trim();
    if (!trimmedName) {
      console.error("[DictionaryStorage] Library name cannot be empty.");
      return null;
    }
    const existingLibrary = Object.entries(localMetadata).find(([, meta]) => meta.name === trimmedName);
    if (existingLibrary) {
      console.warn(`[DictionaryStorage] Library with name "${trimmedName}" already exists (ID: ${existingLibrary[0]}). Returning existing ID.`);
      return existingLibrary[0];
    }
    const newLibraryId = generateSimpleId("lib");
    localMetadata[newLibraryId] = { name: trimmedName };
    localConceptData[newLibraryId] = { concepts: {} };
    console.log(`[DictionaryStorage] Library "${trimmedName}" (ID: ${newLibraryId}) added locally.`);
    await debouncedSaveMetadataToStorage();
    await debouncedSaveConceptDataToStorage();
    return newLibraryId;
  }
  async function updateTranslation(libraryId, sourceTextKey, langCode, translation) {
    await ensureStorageIsRead();
    if (!localDictionaryData) {
      console.error("[DictionaryStorage] Cannot update translation, storage not initialized.");
      return;
    }
    if (!localDictionaryData[libraryId]) {
      localDictionaryData[libraryId] = {};
      console.log(`[DictionaryStorage] Initialized new library data for "${libraryId}".`);
    }
    if (!localDictionaryData[libraryId][sourceTextKey]) {
      localDictionaryData[libraryId][sourceTextKey] = {};
      console.log(`[DictionaryStorage] Initialized new key entry for "${sourceTextKey}" in library "${libraryId}".`);
    }
    if (localDictionaryData[libraryId][sourceTextKey][langCode] === translation) {
      return;
    }
    localDictionaryData[libraryId][sourceTextKey][langCode] = translation;
    console.log(`[DictionaryStorage] Translation updated for "${sourceTextKey}" [${langCode}] in library "${libraryId}".`);
    await debouncedSaveDataToStorage();
  }
  async function getTranslationsByKey(libraryId, sourceTextKey) {
    await ensureStorageIsRead();
    const libraryData = await getLibraryData(libraryId);
    if (!libraryData || !libraryData[sourceTextKey]) {
      return null;
    }
    return libraryData[sourceTextKey];
  }
  async function getKeysForLibrary(libraryId) {
    await ensureStorageIsRead();
    const libraryData = await getLibraryData(libraryId);
    if (!libraryData) {
      return [];
    }
    return Object.keys(libraryData);
  }
  async function addKeyToLibrary(libraryId, sourceTextKey) {
    await ensureStorageIsRead();
    if (!localDictionaryData) {
      console.error("[DictionaryStorage] Cannot add key, storage not initialized.");
      return false;
    }
    if (!localDictionaryData[libraryId]) {
      localDictionaryData[libraryId] = {};
    }
    if (localDictionaryData[libraryId][sourceTextKey]) {
      console.warn(`[DictionaryStorage] Key "${sourceTextKey}" already exists in library "${libraryId}".`);
      return false;
    }
    localDictionaryData[libraryId][sourceTextKey] = {};
    console.log(`[DictionaryStorage] Key "${sourceTextKey}" added to library "${libraryId}".`);
    await debouncedSaveDataToStorage();
    return true;
  }
  async function deleteKeyFromLibrary(libraryId, sourceTextKey) {
    await ensureStorageIsRead();
    if (!localDictionaryData || !localDictionaryData[libraryId] || !localDictionaryData[libraryId][sourceTextKey]) {
      console.warn(`[DictionaryStorage] Key "${sourceTextKey}" not found in library "${libraryId}" for deletion.`);
      return false;
    }
    delete localDictionaryData[libraryId][sourceTextKey];
    console.log(`[DictionaryStorage] Key "${sourceTextKey}" deleted from library "${libraryId}".`);
    await debouncedSaveDataToStorage();
    return true;
  }
  async function addLanguageToLibrary(libraryId, langCode) {
    await ensureMetadataIsRead();
    if (!localMetadata) {
      console.error("[DictionaryStorage] Cannot add language, metadata not initialized.");
      return false;
    }
    if (!localMetadata[libraryId]) {
      console.warn(`[DictionaryStorage] Library metadata not found for ID: ${libraryId}. Cannot add language.`);
      return false;
    }
    if (!localMetadata[libraryId].activeLanguages) {
      localMetadata[libraryId].activeLanguages = [];
    }
    if (!localMetadata[libraryId].activeLanguages.includes(langCode)) {
      localMetadata[libraryId].activeLanguages.push(langCode);
      console.log(`[DictionaryStorage] Added language '${langCode}' to active list for library '${libraryId}'.`);
      await debouncedSaveMetadataToStorage();
      return true;
    } else {
      console.log(`[DictionaryStorage] Language '${langCode}' already exists in active list for library '${libraryId}'.`);
      return true;
    }
  }
  async function deleteLanguageFromLibrary(libraryId, langCodeToDelete) {
    await ensureConceptDataIsRead();
    if (!localConceptData) {
      console.error("[deleteLanguageFromLibrary] Concept data storage not initialized.");
      return false;
    }
    if (!localConceptData[libraryId]) {
      console.warn(`[deleteLanguageFromLibrary] Library "${libraryId}" not found for deletion of language "${langCodeToDelete}". No action taken.`);
      return false;
    } else if (!localConceptData[libraryId].concepts) {
      console.warn(`[deleteLanguageFromLibrary] Library "${libraryId}" has no concepts object. No action taken for language "${langCodeToDelete}".`);
      return false;
    }
    const concepts = localConceptData[libraryId].concepts;
    let changed = false;
    for (const conceptUUID in concepts) {
      if (Object.prototype.hasOwnProperty.call(concepts, conceptUUID)) {
        const translations = concepts[conceptUUID];
        if (Object.prototype.hasOwnProperty.call(translations, langCodeToDelete)) {
          delete translations[langCodeToDelete];
          console.log(`[deleteLanguageFromLibrary] Deleted lang "${langCodeToDelete}" from concept ${conceptUUID}`);
          changed = true;
        }
      }
    }
    if (changed) {
      await debouncedSaveConceptDataToStorage();
      console.log(`[deleteLanguageFromLibrary] Saved changes after deleting language "${langCodeToDelete}" from library ${libraryId}.`);
      return true;
    } else {
      console.warn(`[deleteLanguageFromLibrary] Language "${langCodeToDelete}" not found in any concept within library ${libraryId}. No changes made.`);
      return false;
    }
  }
  async function ensureMetadataIsRead() {
    if (localMetadata !== null) return;
    if (metadataReadPromise) return metadataReadPromise;
    metadataReadPromise = (async () => {
      try {
        console.log("[DictionaryStorage] Reading metadata from clientStorage...");
        const storedData = await figma.clientStorage.getAsync(METADATA_STORAGE_KEY);
        if (typeof storedData === "object" && storedData !== null) {
          localMetadata = storedData;
          console.log(`[DictionaryStorage] Metadata read successfully, ${Object.keys(localMetadata).length} libraries found.`);
        } else {
          localMetadata = {};
          console.log("[DictionaryStorage] No valid metadata found, initializing empty metadata storage.");
        }
      } catch (e) {
        console.error("[DictionaryStorage] Error reading metadata:", e);
        localMetadata = {};
      }
    })();
    await metadataReadPromise;
    metadataReadPromise = null;
    if (localMetadata) {
      if (localMetadata["__auto_cached__"] === void 0) {
        console.log("[DictionaryStorage] Auto-cached library metadata missing. Creating it...");
        const defaultMeta = {
          name: "Auto-Cached",
          activeLanguages: []
        };
        localMetadata["__auto_cached__"] = defaultMeta;
        await debouncedSaveMetadataToStorage();
      }
    }
  }
  async function ensureConceptDataIsRead() {
    if (localConceptData !== null) return;
    if (conceptDataReadPromise) return conceptDataReadPromise;
    conceptDataReadPromise = (async () => {
      try {
        console.log("[DictionaryStorage] Reading concept data from clientStorage...");
        const storedData = await figma.clientStorage.getAsync(CONCEPT_STORAGE_KEY);
        if (typeof storedData === "object" && storedData !== null) {
          localConceptData = storedData;
          console.log(`[DictionaryStorage] Concept data read successfully.`);
        } else {
          localConceptData = {};
          console.log("[DictionaryStorage] No valid concept data found, initializing empty concept storage.");
        }
      } catch (e) {
        console.error("[DictionaryStorage] Error reading concept data:", e);
        localConceptData = {};
      }
    })();
    await conceptDataReadPromise;
    conceptDataReadPromise = null;
  }
  async function debouncedSaveMetadataToStorage() {
    if (metadataSaveTimeoutId !== null) {
      clearTimeout(metadataSaveTimeoutId);
    }
    metadataSaveTimeoutId = setTimeout(async () => {
      if (localMetadata === null) {
        console.error("[DictionaryStorage] Debounce Meta: Attempted to save when metadata is not loaded.");
        metadataSaveTimeoutId = null;
        return;
      }
      try {
        console.log(`[DictionaryStorage] Debounce Meta: Saving metadata after ${SAVE_DEBOUNCE_DELAY}ms delay...`);
        await figma.clientStorage.setAsync(METADATA_STORAGE_KEY, localMetadata);
        console.log("[DictionaryStorage] Debounce Meta: Metadata saved successfully.");
      } catch (e) {
        console.error("[DictionaryStorage] Debounce Meta: Error saving metadata:", e);
      }
      metadataSaveTimeoutId = null;
    }, SAVE_DEBOUNCE_DELAY);
  }
  async function debouncedSaveConceptDataToStorage() {
    if (conceptSaveTimeoutId !== null) {
      clearTimeout(conceptSaveTimeoutId);
    }
    conceptSaveTimeoutId = setTimeout(async () => {
      if (localConceptData === null) {
        console.error("[DictionaryStorage] Debounce Concept: Attempted to save when concept data is not loaded.");
        conceptSaveTimeoutId = null;
        return;
      }
      try {
        console.log(`[DictionaryStorage] Debounce Concept: Saving concept data after ${SAVE_DEBOUNCE_DELAY}ms delay...`);
        await figma.clientStorage.setAsync(CONCEPT_STORAGE_KEY, localConceptData);
        console.log("[DictionaryStorage] Debounce Concept: Concept data saved successfully.");
      } catch (e) {
        console.error("[DictionaryStorage] Debounce Concept: Error saving concept data:", e);
      }
      conceptSaveTimeoutId = null;
    }, SAVE_DEBOUNCE_DELAY);
  }
  async function getLibraryMetadata(libraryId) {
    var _a;
    await ensureMetadataIsRead();
    return (_a = localMetadata == null ? void 0 : localMetadata[libraryId]) != null ? _a : null;
  }
  async function findConceptByText(libraryId, langCode, text) {
    var _a;
    await ensureConceptDataIsRead();
    if (!localConceptData || !((_a = localConceptData[libraryId]) == null ? void 0 : _a.concepts)) {
      return null;
    }
    const concepts = localConceptData[libraryId].concepts;
    for (const conceptUUID in concepts) {
      if (Object.prototype.hasOwnProperty.call(concepts, conceptUUID)) {
        const translations = concepts[conceptUUID];
        if (translations && typeof translations === "object" && translations[langCode] === text) {
          return { conceptUUID, translations };
        }
      }
    }
    return null;
  }
  async function addOrUpdateConcept(libraryId, langCodeA, textA, langCodeB, textB) {
    await ensureConceptDataIsRead();
    await ensureMetadataIsRead();
    if (!localConceptData || !localMetadata) {
      console.error("[addOrUpdateConcept] Storage or metadata not initialized.");
      return null;
    }
    if (libraryId !== "__auto_cached__" && !localMetadata[libraryId]) {
      console.warn(`[addOrUpdateConcept] Library metadata for ID "${libraryId}" does not exist.`);
      return null;
    }
    if (!localConceptData[libraryId]) {
      localConceptData[libraryId] = { concepts: {} };
      console.log(`[addOrUpdateConcept] Initialized concept data for library "${libraryId}".`);
    } else if (!localConceptData[libraryId].concepts) {
      localConceptData[libraryId].concepts = {};
      console.log(`[addOrUpdateConcept] Initialized empty concepts object for library "${libraryId}".`);
    }
    const existingConceptData = await findConceptByText(libraryId, langCodeA, textA) || await findConceptByText(libraryId, langCodeB, textB);
    if (!textA && !textB && !existingConceptData) {
      const newConceptUUID = generateSimpleId("cpt");
      console.log(`[addOrUpdateConcept] Creating a new EMPTY concept with UUID: ${newConceptUUID} in library ${libraryId}`);
      if (!localConceptData[libraryId].concepts) {
        localConceptData[libraryId].concepts = {};
      }
      localConceptData[libraryId].concepts[newConceptUUID] = {};
      await debouncedSaveConceptDataToStorage();
      return newConceptUUID;
    }
    if (existingConceptData) {
      const conceptUUID = existingConceptData.conceptUUID;
      let needsSave = false;
      if (textA) {
        const conceptData = localConceptData[libraryId].concepts[conceptUUID];
        if (!conceptData) {
          console.error(`[addOrUpdateConcept] Concept data for UUID ${conceptUUID} unexpectedly not found after find!`);
          return null;
        }
        if (textA && conceptData[langCodeA] !== textA) {
          conceptData[langCodeA] = textA;
          console.log(`[addOrUpdateConcept] Updated lang "${langCodeA}" for concept ${conceptUUID} in library "${libraryId}".`);
          needsSave = true;
        }
      }
      if (textB) {
        const conceptData = localConceptData[libraryId].concepts[conceptUUID];
        if (!conceptData) {
          console.error(`[addOrUpdateConcept] Concept data for UUID ${conceptUUID} unexpectedly not found after find!`);
          return null;
        }
        if (textB && conceptData[langCodeB] !== textB) {
          conceptData[langCodeB] = textB;
          console.log(`[addOrUpdateConcept] Updated lang "${langCodeB}" for concept ${conceptUUID} in library "${libraryId}".`);
          needsSave = true;
        }
      }
      if (needsSave) {
        await debouncedSaveConceptDataToStorage();
      } else {
      }
      return conceptUUID;
    } else {
      const newConceptUUID = generateSimpleId("cpt");
      const newTranslations = {};
      if (textA) newTranslations[langCodeA] = textA;
      if (textB) newTranslations[langCodeB] = textB;
      if (Object.keys(newTranslations).length === 0) {
        console.warn(`[addOrUpdateConcept] Attempted to create a concept with no text in library "${libraryId}". Aborting.`);
        return null;
      }
      localConceptData[libraryId].concepts[newConceptUUID] = newTranslations;
      console.log(`[addOrUpdateConcept] Created new concept ${newConceptUUID} in library "${libraryId}" with texts for "${langCodeA}" and "${langCodeB}".`);
      await debouncedSaveConceptDataToStorage();
      return newConceptUUID;
    }
  }
  async function getConceptsForLibrary(libraryId) {
    var _a;
    await ensureConceptDataIsRead();
    if (!localConceptData || !((_a = localConceptData[libraryId]) == null ? void 0 : _a.concepts)) {
      return {};
    }
    return localConceptData[libraryId].concepts;
  }
  async function updateTranslationInConcept(libraryId, conceptUUID, langCode, translation) {
    var _a, _b;
    await ensureConceptDataIsRead();
    if (!((_b = (_a = localConceptData == null ? void 0 : localConceptData[libraryId]) == null ? void 0 : _a.concepts) == null ? void 0 : _b[conceptUUID])) {
      console.warn(`[updateTranslationInConcept] Concept ${conceptUUID} not found in library ${libraryId}.`);
      return false;
    }
    if (translation === void 0 || translation === null) {
      console.warn(`[updateTranslationInConcept] Translation cannot be undefined or null for concept ${conceptUUID}, lang ${langCode}.`);
      return false;
    }
    const conceptTranslations = localConceptData[libraryId].concepts[conceptUUID];
    if (conceptTranslations[langCode] === translation) {
      return true;
    }
    conceptTranslations[langCode] = translation;
    console.log(`[updateTranslationInConcept] Updated lang "${langCode}" to "${translation}" for concept ${conceptUUID} in library ${libraryId}.`);
    await debouncedSaveConceptDataToStorage();
    return true;
  }
  async function deleteConcept(libraryId, conceptUUID) {
    var _a, _b;
    await ensureConceptDataIsRead();
    if (!((_b = (_a = localConceptData == null ? void 0 : localConceptData[libraryId]) == null ? void 0 : _a.concepts) == null ? void 0 : _b[conceptUUID])) {
      console.warn(`[deleteConcept] Concept ${conceptUUID} not found in library ${libraryId} for deletion.`);
      return false;
    }
    delete localConceptData[libraryId].concepts[conceptUUID];
    console.log(`[deleteConcept] Deleted concept ${conceptUUID} from library ${libraryId}.`);
    await debouncedSaveConceptDataToStorage();
    return true;
  }
  async function getLanguagesForLibrary(libraryId) {
    await ensureConceptDataIsRead();
    await ensureMetadataIsRead();
    const languages = /* @__PURE__ */ new Set();
    if (localConceptData && localConceptData[libraryId] && localConceptData[libraryId].concepts) {
      const concepts = localConceptData[libraryId].concepts;
      for (const conceptUUID in concepts) {
        if (concepts.hasOwnProperty(conceptUUID)) {
          const translations = concepts[conceptUUID];
          for (const langCode in translations) {
            if (translations.hasOwnProperty(langCode)) {
              languages.add(langCode);
            }
          }
        }
      }
    } else {
      console.warn(`[getLanguagesForLibrary] No concept data found for library ${libraryId}`);
    }
    if (localMetadata && localMetadata[libraryId] && localMetadata[libraryId].activeLanguages) {
      localMetadata[libraryId].activeLanguages.forEach((langCode) => {
        languages.add(langCode);
      });
    } else {
      console.warn(`[getLanguagesForLibrary] No metadata or activeLanguages found for library ${libraryId}`);
    }
    const uniqueLangs = Array.from(languages);
    console.log(`[getLanguagesForLibrary] Combined languages for library ${libraryId}:`, uniqueLangs);
    return uniqueLangs;
  }
  var STORAGE_KEY, METADATA_STORAGE_KEY, CONCEPT_STORAGE_KEY, localDictionaryData, localConceptData, localMetadata, storageReadPromise, metadataReadPromise, conceptDataReadPromise, saveTimeoutId, metadataSaveTimeoutId, conceptSaveTimeoutId, SAVE_DEBOUNCE_DELAY;
  var init_dictionary_storage = __esm({
    "src/dictionary-storage.ts"() {
      "use strict";
      STORAGE_KEY = "dictionaryStorage_v1";
      METADATA_STORAGE_KEY = "dictionaryMetadata_v1";
      CONCEPT_STORAGE_KEY = "dictionaryConceptStorage_v1";
      localDictionaryData = null;
      localConceptData = null;
      localMetadata = null;
      storageReadPromise = null;
      metadataReadPromise = null;
      conceptDataReadPromise = null;
      saveTimeoutId = null;
      metadataSaveTimeoutId = null;
      conceptSaveTimeoutId = null;
      SAVE_DEBOUNCE_DELAY = 500;
    }
  });

  // src/translation-manager.ts
  async function callTranslateAPI(text, targetLang, sourceLang = "auto") {
    switch (DEV_API_CHOICE) {
      case "libre":
        console.log(`  [API Switch] Using LibreTranslate (source: ${sourceLang})`);
        return translateTextLibre(text, targetLang, sourceLang);
      case "mymemory":
        console.log(`  [API Switch] Using MyMemory (source: ${sourceLang})`);
        return translateTextMyMemory(text, targetLang, sourceLang);
      case "google":
      default:
        console.log(`  [API Switch] Using Google Translate (source: auto)`);
        return translateText(text, targetLang);
    }
  }
  async function startSingleTranslation(nodeInfo, targetLang, sourceLangForAPI = "auto", targetLibraryId = null) {
    console.log(`Starting single translation for node: ${nodeInfo.name} to ${targetLang}. Save target: ${targetLibraryId !== null ? targetLibraryId : "__auto_cached__"}`);
    const baseNode = figma.getNodeById(nodeInfo.id);
    if (!baseNode) {
      figma.notify(`Error: Could not find node ${nodeInfo.name}`, { error: true });
      figma.ui.postMessage({ type: "translationError", error: `Node ${nodeInfo.name} not found.` });
      return;
    }
    let mainNode;
    if (baseNode.type === "TEXT") {
      mainNode = baseNode;
    } else if ("children" in baseNode) {
      mainNode = baseNode;
    } else {
      figma.notify(`Selected node ${nodeInfo.name} cannot contain text layers.`, { error: true });
      figma.ui.postMessage({ type: "translationError", error: `Selected node type does not support text.` });
      return;
    }
    try {
      const textNodesToTranslate = mainNode.type === "TEXT" ? [mainNode] : findAllTextNodes([mainNode]);
      const totalNodes = textNodesToTranslate.length;
      if (totalNodes === 0) {
        figma.notify("No text layers found in the selection.");
        figma.ui.postMessage({ type: "translationComplete" });
        return;
      }
      console.log(`Found ${totalNodes} text nodes to translate.`);
      figma.ui.postMessage({ type: "progressUpdate", payload: { processed: 0, total: totalNodes } });
      const uniqueFonts = collectUniqueFontsFromNodes(textNodesToTranslate);
      console.log(`Found ${uniqueFonts.length} unique fonts/styles to load.`);
      let fallbackMap = {};
      if (uniqueFonts.length > 0) {
        const preload = await preloadFonts(uniqueFonts);
        fallbackMap = preload.fallbackMap || {};
        if (preload.failed.length > 0) {
          console.warn("[Translation] Some fonts are unavailable and have no fallback:", preload.failed.map((f) => `${f.family} ${f.style}`).join(", "));
        }
      }
      let translatedCount = 0;
      let skippedCount = 0;
      let errors = [];
      for (let i = 0; i < textNodesToTranslate.length; i++) {
        const node = textNodesToTranslate[i];
        figma.ui.postMessage({ type: "progressUpdate", payload: { processed: i, total: totalNodes } });
        console.log(` -> Processing text node ${i + 1}/${totalNodes}: ${node.name}`);
        try {
          console.log(` -> Processing segments for node ${node.name} (always).`);
          const segments = node.getStyledTextSegments([
            "fontName",
            "fontSize",
            "fontWeight",
            "textDecoration",
            "textCase",
            "lineHeight",
            "letterSpacing",
            "fills",
            "fillStyleId",
            "listOptions",
            "indentation",
            "hyperlink",
            "paragraphIndent",
            "paragraphSpacing"
          ]);
          let segmentErrors = [];
          let skippedSegments = 0;
          const originalFullText = node.characters;
          const segmentPromises = segments.map(async (segment, segmentIndex) => {
            const originalSegmentText = segment.characters;
            console.log(`  [Segment ${segmentIndex}] Original: '${originalSegmentText}' (len: ${originalSegmentText.length}, start: ${segment.start}, end: ${segment.end})`);
            const leadingSpaceMatch = originalSegmentText.match(/^( +)/);
            const trailingSpaceMatch = originalSegmentText.match(/( +)$/);
            const leadingSpace = leadingSpaceMatch ? leadingSpaceMatch[1] : "";
            const trailingSpace = trailingSpaceMatch ? trailingSpaceMatch[1] : "";
            const textToTranslate = originalSegmentText.trim();
            if (!textToTranslate) {
              console.log(`  [Segment ${segmentIndex}] Skipped (empty after trim).`);
              return { index: segmentIndex, text: originalSegmentText, skipped: true };
            }
            try {
              let translated;
              let finalText;
              const libraryIdForCache = targetLibraryId !== null ? targetLibraryId : "__auto_cached__";
              const sourceLangForLookup = sourceLangForAPI !== "auto" ? sourceLangForAPI : null;
              let foundConcept = null;
              if (sourceLangForLookup) {
                foundConcept = await findConceptByText(libraryIdForCache, sourceLangForLookup, textToTranslate);
              }
              const translationFromDictionary = foundConcept == null ? void 0 : foundConcept.translations[targetLang];
              if (translationFromDictionary !== void 0 && translationFromDictionary !== null) {
                translated = translationFromDictionary;
                console.log(`  [Segment ${segmentIndex}] Using dictionary concept translation: '${translated}' (Concept: ${foundConcept == null ? void 0 : foundConcept.conceptUUID})`);
                finalText = leadingSpace + translated + trailingSpace;
              } else {
                console.log(`  [Segment ${segmentIndex}] Sending to API: '${textToTranslate}'`);
                translated = await callTranslateAPI(textToTranslate, targetLang, sourceLangForAPI);
                finalText = restoreCaseIfOnlyCaseOrSpaceChanged(originalSegmentText, translated);
                if (finalText === null) {
                  finalText = leadingSpace + translated + trailingSpace;
                }
                if (finalText !== null) {
                  finalText = restoreCapitalization(originalSegmentText, finalText);
                }
                const finalTranslatedText = finalText !== null ? finalText : translated;
                const currencyConvertedAfter = await convertCurrenciesInText(finalTranslatedText, targetLang);
                if (currencyConvertedAfter !== null) {
                  console.log(`  [Segment ${segmentIndex}] Currency conversion applied to translated text: '${finalTranslatedText}' -> '${currencyConvertedAfter}'`);
                  finalText = currencyConvertedAfter;
                }
                console.log(`  [Segment ${segmentIndex}] API Raw: '${translated}', Final after heuristics: '${finalText !== null ? finalText : translated}'`);
                if (finalText !== null) {
                  const sourceLangToSave = sourceLangForAPI !== "auto" ? sourceLangForAPI : "";
                  await addOrUpdateConcept(
                    libraryIdForCache,
                    sourceLangToSave,
                    textToTranslate,
                    targetLang,
                    finalText
                  );
                  console.log(`  [Segment ${segmentIndex}] Concept updated/created in library '${libraryIdForCache}'.`);
                }
              }
              return { index: segmentIndex, text: finalText !== null ? finalText : originalSegmentText, skipped: false };
            } catch (segmentError) {
              const segmentErrorMessage = segmentError instanceof Error ? segmentError.message : String(segmentError);
              console.error(` -> Error translating segment ${segmentIndex} for node ${node.id}:`, segmentErrorMessage, segmentError);
              segmentErrors.push(`Seg ${segmentIndex}: ${segmentErrorMessage}`);
              console.log(`  [Segment ${segmentIndex}] Translation Error. Using original.`);
              return { index: segmentIndex, text: originalSegmentText, skipped: true };
            }
          });
          const settledSegments = await Promise.allSettled(segmentPromises);
          const finalTranslatedTextParts = [];
          const resultsForRestorer = [];
          for (let k = 0; k < segments.length; k++) {
            const originalSegment = segments[k];
            const result = settledSegments[k];
            let segmentTextToAppend = "";
            if (result.status === "fulfilled") {
              segmentTextToAppend = result.value.text;
              if (result.value.skipped) skippedSegments++;
              resultsForRestorer.push(result);
            } else {
              segmentTextToAppend = originalSegment.characters;
              segmentErrors.push(`Unexpected segment error for index ${k}`);
              skippedSegments++;
              resultsForRestorer.push(result);
              console.error(` -> Unexpected error processing segment promise ${k}:`, result.reason);
            }
            finalTranslatedTextParts.push(segmentTextToAppend);
            if (k < segments.length - 1) {
              const gapStart = originalSegment.end;
              const gapEnd = segments[k + 1].start;
              if (gapStart < gapEnd) {
                let gapString = originalFullText.substring(gapStart, gapEnd);
                console.log(`  [Gap after segment ${k}] Found: '${gapString}', Codes: ${JSON.stringify(gapString.split("").map((c) => c.charCodeAt(0)))}`);
                finalTranslatedTextParts.push(gapString);
              }
            }
          }
          const fullTranslatedText = finalTranslatedTextParts.join("");
          if (segmentErrors.length > 0) {
            errors.push(`Node ${node.name.substring(0, 15)}: ${segmentErrors.join("; ")}`);
          }
          if (skippedSegments === segments.length && segments.length > 0) {
            skippedCount++;
            console.log(` -> All segments skipped or failed for node ${node.id}`);
          } else {
            console.log(` -> Applying translated text (len ${fullTranslatedText.length}).`);
            node.characters = fullTranslatedText;
            if (node.characters.length > 0) {
              try {
                await restoreStylesForSegments(node, segments, resultsForRestorer, fallbackMap);
                translatedCount++;
              } catch (restoreError) {
                console.error(` -> Failed to restore styles for node ${node.id}:`, restoreError);
                errors.push(`Style restore error for ${node.name.substring(0, 15)}: ${restoreError.message}`);
              }
            } else {
              if (segments.length > 0) skippedCount++;
            }
          }
        } catch (error) {
          const errorMsg = `Error processing node ${node.name.substring(0, 20)}: ${error.message}`;
          console.error(errorMsg, error);
          errors.push(errorMsg);
          skippedCount++;
          if (error.message.includes("HTTP error 429")) {
            errors.push("Rate limit likely exceeded. Stopping.");
            break;
          }
        }
      }
      figma.ui.postMessage({ type: "progressUpdate", payload: { processed: totalNodes, total: totalNodes } });
      let notifyMessage = "";
      let notifyOptions = {};
      if (translatedCount > 0) {
        notifyMessage = `Translated ${translatedCount} layer(s).`;
        if (skippedCount > 0) notifyMessage += ` Skipped ${skippedCount}.`;
      } else if (skippedCount > 0) {
        notifyMessage = `Skipped ${skippedCount} layer(s). ${errors.length > 0 ? errors[0] : "Check console."}`;
        notifyOptions = { error: true };
      } else {
        notifyMessage = "No translatable text found in the selection.";
      }
      figma.notify(notifyMessage, notifyOptions);
      if (errors.length > 0) {
        figma.ui.postMessage({ type: "translationError", error: errors.join("\n") });
      } else {
        figma.ui.postMessage({ type: "translationComplete" });
      }
    } catch (error) {
      const errorMsg = `Translation failed: ${error.message || "Unknown error"}`;
      console.error(errorMsg, error);
      figma.notify(errorMsg, { error: true });
      figma.ui.postMessage({ type: "translationError", error: errorMsg });
    }
  }
  async function startMultiTranslation(nodes, sourceLangForAPI = "auto", targetLibraryId = null) {
    console.log(`Starting multi translation for ${nodes.length} nodes. Save target: ${targetLibraryId !== null ? targetLibraryId : "__auto_cached__"}`);
    const totalMainNodes = nodes.length;
    let processedMainNodes = 0;
    let overallTranslated = 0;
    let overallSkipped = 0;
    let overallErrors = [];
    const allTextNodesMap = /* @__PURE__ */ new Map();
    let allTextNodesFlat = [];
    const validMainNodes = [];
    const nodeTargetLanguageMap = /* @__PURE__ */ new Map();
    for (const nodeInfo of nodes) {
      const baseNode = figma.getNodeById(nodeInfo.id);
      if (!baseNode || !("children" in baseNode) || !nodeInfo.langCode) {
        overallSkipped++;
        overallErrors.push(`Skipping invalid node: ${nodeInfo.name} (not found, cannot contain text, or missing target language /XX/)`);
        continue;
      }
      validMainNodes.push(baseNode);
      nodeTargetLanguageMap.set(nodeInfo.id, nodeInfo.langCode);
    }
    if (validMainNodes.length === 0) {
      figma.notify("No valid nodes found for multi-translation (check names for /XX/ target language).", { error: true });
      figma.ui.postMessage({ type: "translationComplete" });
      return;
    }
    try {
      for (const mainNode of validMainNodes) {
        const textNodes = findAllTextNodes([mainNode]);
        allTextNodesMap.set(mainNode.id, textNodes);
        allTextNodesFlat.push(...textNodes);
      }
      const totalTextNodes = allTextNodesFlat.length;
      if (totalTextNodes === 0) {
        figma.notify("No text layers found within the valid selection.");
        figma.ui.postMessage({ type: "translationComplete" });
        return;
      }
      console.log(`Found ${totalTextNodes} total text nodes across ${validMainNodes.length} valid items.`);
      const uniqueFonts = collectUniqueFontsFromNodes(allTextNodesFlat);
      console.log(`Found ${uniqueFonts.length} unique fonts/styles to load for all items.`);
      let globalFallbackMap = {};
      if (uniqueFonts.length > 0) {
        const preload = await preloadFonts(uniqueFonts);
        globalFallbackMap = preload.fallbackMap || {};
        if (preload.failed.length > 0) {
          console.warn("[Translation][Multi] Some fonts are unavailable and have no fallback:", preload.failed.map((f) => `${f.family} ${f.style}`).join(", "));
        }
      }
      figma.ui.postMessage({ type: "multiProgressUpdate", payload: { mainProcessed: 0, mainTotal: totalMainNodes } });
      for (const mainNode of validMainNodes) {
        const nodeInfo = nodes.find((n) => n.id === mainNode.id);
        processedMainNodes++;
        const targetLang = nodeTargetLanguageMap.get(mainNode.id);
        if (!targetLang) continue;
        const textNodesForThisItem = allTextNodesMap.get(mainNode.id) || [];
        console.log(`Processing main node ${processedMainNodes}/${totalMainNodes}: ${mainNode.name} (Target: ${targetLang})`);
        figma.ui.postMessage({ type: "multiProgressUpdate", payload: { mainProcessed: processedMainNodes - 1, mainTotal: totalMainNodes, currentNodeName: nodeInfo ? nodeInfo.name : void 0 } });
        let itemTranslated = 0;
        let itemSkipped = 0;
        let itemErrors = [];
        for (const node of textNodesForThisItem) {
          console.log(`  -> Processing sub-node ${node.name}`);
          try {
            console.log(`  -> Processing segments for node ${node.name} (always).`);
            const segments = node.getStyledTextSegments([
              "fontName",
              "fontSize",
              "fontWeight",
              "textDecoration",
              "textCase",
              "lineHeight",
              "letterSpacing",
              "fills",
              "fillStyleId",
              "listOptions",
              "indentation",
              "hyperlink",
              "paragraphIndent",
              "paragraphSpacing"
            ]);
            let segmentErrors = [];
            let skippedSegments = 0;
            const originalFullText = node.characters;
            const segmentPromises = segments.map(async (segment, segmentIndex) => {
              const originalSegmentText = segment.characters;
              console.log(`   [Segment ${segmentIndex}] Original: '${originalSegmentText}'`);
              const leadingSpaceMatch = originalSegmentText.match(/^( +)/);
              const trailingSpaceMatch = originalSegmentText.match(/( +)$/);
              const leadingSpace = leadingSpaceMatch ? leadingSpaceMatch[1] : "";
              const trailingSpace = trailingSpaceMatch ? trailingSpaceMatch[1] : "";
              const textToTranslate = originalSegmentText.trim();
              if (!textToTranslate) {
                console.log(`   [Segment ${segmentIndex}] Skipped (empty after trim).`);
                return { index: segmentIndex, text: originalSegmentText, skipped: true };
              }
              try {
                let translated;
                let finalText;
                const libraryIdForCache = targetLibraryId !== null ? targetLibraryId : "__auto_cached__";
                const sourceLangForLookup = sourceLangForAPI !== "auto" ? sourceLangForAPI : null;
                let foundConcept = null;
                if (sourceLangForLookup) {
                  foundConcept = await findConceptByText(libraryIdForCache, sourceLangForLookup, textToTranslate);
                }
                const translationFromDictionary = foundConcept == null ? void 0 : foundConcept.translations[targetLang];
                if (translationFromDictionary !== void 0 && translationFromDictionary !== null) {
                  translated = translationFromDictionary;
                  console.log(`   [Multi][Segment ${segmentIndex}] Using dictionary concept translation: '${translated}' (Concept: ${foundConcept == null ? void 0 : foundConcept.conceptUUID})`);
                  finalText = leadingSpace + translated + trailingSpace;
                } else {
                  console.log(`   [Multi][Segment ${segmentIndex}] Sending to API: '${textToTranslate}' (Target: ${targetLang})`);
                  translated = await callTranslateAPI(textToTranslate, targetLang, sourceLangForAPI);
                  finalText = restoreCaseIfOnlyCaseOrSpaceChanged(originalSegmentText, translated);
                  if (finalText === null) {
                    finalText = leadingSpace + translated + trailingSpace;
                  }
                  if (finalText !== null) {
                    finalText = restoreCapitalization(originalSegmentText, finalText);
                  }
                  console.log(`   [Multi][Segment ${segmentIndex}] API Raw: '${translated}', Final after heuristics: '${finalText !== null ? finalText : translated}'`);
                  if (finalText !== null) {
                    const sourceLangToSave = sourceLangForAPI !== "auto" ? sourceLangForAPI : "";
                    await addOrUpdateConcept(
                      libraryIdForCache,
                      sourceLangToSave,
                      textToTranslate,
                      targetLang,
                      finalText
                    );
                    console.log(`   [Multi][Segment ${segmentIndex}] Concept updated/created in library '${libraryIdForCache}'.`);
                  }
                }
                return { index: segmentIndex, text: finalText !== null ? finalText : originalSegmentText, skipped: false };
              } catch (segmentError) {
                const segmentErrorMessage = segmentError instanceof Error ? segmentError.message : String(segmentError);
                console.error(`    -> Error translating segment ${segmentIndex} for node ${node.id}:`, segmentErrorMessage, segmentError);
                segmentErrors.push(`Seg ${segmentIndex}: ${segmentErrorMessage}`);
                console.log(`   [Segment ${segmentIndex}] Translation Error. Using original.`);
                return { index: segmentIndex, text: originalSegmentText, skipped: true };
              }
            });
            const settledSegments = await Promise.allSettled(segmentPromises);
            const finalTranslatedTextParts = [];
            const resultsForRestorer = [];
            for (let k = 0; k < segments.length; k++) {
              const originalSegment = segments[k];
              const result = settledSegments[k];
              let segmentTextToAppend = "";
              if (result.status === "fulfilled") {
                segmentTextToAppend = result.value.text;
                if (result.value.skipped) skippedSegments++;
                resultsForRestorer.push(result);
              } else {
                segmentTextToAppend = originalSegment.characters;
                segmentErrors.push(`Unexpected segment error for index ${k}`);
                skippedSegments++;
                resultsForRestorer.push(result);
                console.error(`    -> Unexpected error processing segment promise ${k}:`, result.reason);
              }
              finalTranslatedTextParts.push(segmentTextToAppend);
              if (k < segments.length - 1) {
                const gapStart = originalSegment.end;
                const gapEnd = segments[k + 1].start;
                if (gapStart < gapEnd) {
                  let gapString = originalFullText.substring(gapStart, gapEnd);
                  finalTranslatedTextParts.push(gapString);
                }
              }
            }
            const fullTranslatedText = finalTranslatedTextParts.join("");
            if (segmentErrors.length > 0) {
              itemErrors.push(`Sub-node ${node.name.substring(0, 10)}: ${segmentErrors.join("; ")}`);
            }
            if (skippedSegments === segments.length && segments.length > 0) {
              itemSkipped++;
            } else {
              console.log(`  -> Applying translated text (len ${fullTranslatedText.length}).`);
              node.characters = fullTranslatedText;
              if (node.characters.length > 0) {
                try {
                  await restoreStylesForSegments(node, segments, resultsForRestorer, globalFallbackMap);
                  itemTranslated++;
                } catch (restoreError) {
                  console.error(`    -> Failed to restore styles for node ${node.id}:`, restoreError);
                  itemErrors.push(`Style restore error for ${node.name.substring(0, 10)}: ${restoreError.message}`);
                }
              } else {
                if (segments.length > 0) itemSkipped++;
              }
            }
          } catch (error) {
            const errorMsg = `Error processing sub-node ${node.name.substring(0, 15)}: ${error.message}`;
            console.error(errorMsg, error);
            itemErrors.push(errorMsg);
            itemSkipped++;
            if (error.message.includes("HTTP error 429")) {
              itemErrors.push("Rate limit likely exceeded. Stopping this item.");
              break;
            }
          }
        }
        overallTranslated += itemTranslated;
        overallSkipped += itemSkipped;
        if (itemErrors.length > 0) {
          overallErrors.push(`Item ${mainNode.name.substring(0, 15)}: ${itemErrors.join("\n  ")}`);
        }
        figma.ui.postMessage({ type: "multiProgressUpdate", payload: { mainProcessed: processedMainNodes, mainTotal: totalMainNodes } });
      }
      let notifyMessage = "";
      let notifyOptions = {};
      if (overallTranslated > 0) {
        notifyMessage = `Multi-translated ${overallTranslated} sub-layer(s) across ${processedMainNodes} item(s).`;
        if (overallSkipped > 0) notifyMessage += ` Skipped ${overallSkipped} sub-layer(s).`;
      } else if (overallSkipped > 0) {
        notifyMessage = `Multi-skipped ${overallSkipped} sub-layer(s). ${overallErrors.length > 0 ? "Errors occurred." : "Check console."}`;
        notifyOptions = { error: true };
      } else {
        notifyMessage = "No translatable text found in the selection.";
      }
      figma.notify(notifyMessage, notifyOptions);
      if (overallErrors.length > 0) {
        figma.ui.postMessage({ type: "translationError", error: overallErrors.join("\n-----\n") });
      } else {
        figma.ui.postMessage({ type: "translationComplete" });
      }
    } catch (error) {
      const errorMsg = `Multi-translation failed: ${error.message || "Unknown error"}`;
      console.error(errorMsg, error);
      figma.notify(errorMsg, { error: true });
      figma.ui.postMessage({ type: "translationError", error: errorMsg });
    }
  }
  var DEV_API_CHOICE;
  var init_translation_manager = __esm({
    "src/translation-manager.ts"() {
      "use strict";
      init_figma_helpers();
      init_google_translate_client();
      init_libre_translate_client();
      init_my_memory_client();
      init_style_restorer();
      init_heuristics();
      init_dictionary_storage();
      DEV_API_CHOICE = "google";
    }
  });

  // src/ui-sizes.ts
  var TRANSLATOR_UI_SIZE;
  var init_ui_sizes = __esm({
    "src/ui-sizes.ts"() {
      "use strict";
      TRANSLATOR_UI_SIZE = { width: 340, height: 340 };
    }
  });

  // src/code.ts
  var require_code = __commonJS({
    "src/code.ts"() {
      init_selection_handler();
      init_translation_manager();
      init_ui_sizes();
      init_dictionary_storage();
      var AUTO_CACHED_LIBRARY_ROW = { id: "__auto_cached__", name: "Auto-Cached" };
      function excludeReservedLibraryIds(ids) {
        return ids.filter((id) => id !== "__auto_cached__" && id !== "_library_names_");
      }
      function excludeAutoCachedId(ids) {
        return ids.filter((id) => id !== "__auto_cached__");
      }
      async function resolveLibraryDisplayNameByInternalLookup(id) {
        const name = await getLibraryNameInternal(id);
        if (!name) {
          console.warn(`[Code] Name not found for ID ${id}, using ID as fallback.`);
        }
        return name || id;
      }
      async function buildSortedLibraryRowsWithInternalNames(ids) {
        const rows = await Promise.all(
          ids.map(async (id) => ({ id, name: await resolveLibraryDisplayNameByInternalLookup(id) }))
        );
        rows.sort((a, b) => a.name.localeCompare(b.name));
        return rows;
      }
      async function buildSortedLibraryRowsWithMetadata(ids) {
        const rows = await Promise.all(
          ids.map(async (id) => {
            var _a;
            return { id, name: ((_a = await getLibraryMetadata(id)) == null ? void 0 : _a.name) || id };
          })
        );
        rows.sort((a, b) => a.name.localeCompare(b.name));
        return rows;
      }
      async function computeSuggestedTargetLang(selectionInfo) {
        var _a;
        let targetLang = "en";
        let savedLang;
        try {
          savedLang = await figma.clientStorage.getAsync("lastTargetLanguage");
          if (savedLang) {
            targetLang = savedLang;
          }
        } catch (e) {
          console.error("[Code] Error getting saved language:", e);
        }
        if (!savedLang && selectionInfo.mode === "single" && ((_a = selectionInfo.nodes[0]) == null ? void 0 : _a.langCode)) {
          const nodeLang = selectionInfo.nodes[0].langCode.toLowerCase();
          if (nodeLang === "ru") targetLang = "en";
          else if (nodeLang === "en") targetLang = "ru";
          console.log(`[Code] Single selection with lang '${nodeLang}', suggesting UI target: ${targetLang}`);
        }
        return targetLang;
      }
      async function deliverSelectionStateToUI() {
        const selectionInfo = await analyzeSelection(figma.currentPage.selection);
        const targetLang = await computeSuggestedTargetLang(selectionInfo);
        sendUIState(selectionInfo, targetLang, DEV_API_CHOICE);
      }
      figma.showUI(__html__, { width: TRANSLATOR_UI_SIZE.width, height: TRANSLATOR_UI_SIZE.height });
      var selectionAnalysisTimer = null;
      var ANALYSIS_DELAY = 300;
      var analyzeAndSendState = () => {
        if (selectionAnalysisTimer) {
          clearTimeout(selectionAnalysisTimer);
        }
        selectionAnalysisTimer = setTimeout(async () => {
          console.log("[Code] Analyzing selection after delay...");
          await deliverSelectionStateToUI();
          selectionAnalysisTimer = null;
        }, ANALYSIS_DELAY);
      };
      var analyzeAndSendStateNow = async () => {
        if (selectionAnalysisTimer) {
          clearTimeout(selectionAnalysisTimer);
          selectionAnalysisTimer = null;
        }
        console.log("[Code] Analyzing selection immediately...");
        await deliverSelectionStateToUI();
      };
      figma.on("selectionchange", analyzeAndSendState);
      figma.ui.onmessage = async (msg) => {
        console.log("[Code] Received message:", msg.type, msg.payload);
        switch (msg.type) {
          case "uiReady":
            setTimeout(async () => {
              console.log("[Code] Handling uiReady after delay...");
              await analyzeAndSendStateNow();
              try {
                const lastLang = await figma.clientStorage.getAsync("lastTargetLanguage");
                if (lastLang) {
                  console.log("[Code] Found last saved language:", lastLang);
                } else {
                  console.log("[Code] No saved language found.");
                }
              } catch (e) {
                console.error("[Code] Error during uiReady storage operations:", e);
              }
            }, 100);
            break;
          case "refreshExchangeRates":
            console.log("[Code] Received request to refresh exchange rates from UI");
            try {
              const ratesModule = await Promise.resolve().then(() => (init_exchange_rates(), exchange_rates_exports));
              await ratesModule.refreshRates();
              figma.ui.postMessage({ type: "exchangeRatesRefreshed", payload: { success: true } });
              console.log("[Code] Exchange rates refreshed successfully");
            } catch (e) {
              console.error("[Code] Failed to refresh exchange rates:", e);
              figma.ui.postMessage({ type: "exchangeRatesRefreshed", payload: { success: false, error: String(e) } });
            }
            break;
          case "saveLastLanguage":
            if (msg.payload && msg.payload.payload) {
              try {
                await figma.clientStorage.setAsync("lastTargetLanguage", msg.payload.payload);
                console.log(`[Code] Saved last language: ${msg.payload.payload}`);
              } catch (e) {
                console.error("Error saving last language:", e);
              }
            }
            break;
          case "getLastActiveLibraryId":
            const reqIdLastActive = msg.requestId;
            const lastActiveKey = msg.key;
            if (lastActiveKey) {
              try {
                const lastId = await figma.clientStorage.getAsync(lastActiveKey);
                console.log(`[Code] Retrieved value for key ${lastActiveKey}:`, lastId);
                figma.ui.postMessage({ type: "lastActiveLibraryIdResponse", value: lastId, requestId: reqIdLastActive });
              } catch (e) {
                console.error(`[Code] Error getting clientStorage key ${lastActiveKey}:`, e);
                figma.ui.postMessage({ type: "lastActiveLibraryIdResponse", value: null, error: "Failed to read setting", requestId: reqIdLastActive });
              }
            } else {
              console.error("[Code] Missing key in getLastActiveLibraryId message");
              figma.ui.postMessage({ type: "lastActiveLibraryIdResponse", value: null, error: "Missing key in request", requestId: reqIdLastActive });
            }
            break;
          case "saveLastActiveLibraryId":
            const saveKey = msg.key;
            const saveValue = msg.value;
            if (saveKey && saveValue !== void 0) {
              try {
                await figma.clientStorage.setAsync(saveKey, saveValue);
                console.log(`[Code] Saved value for key ${saveKey}:`, saveValue);
              } catch (e) {
                console.error(`[Code] Error setting clientStorage key ${saveKey}:`, e);
              }
            } else {
              console.error("[Code] Missing key or value in saveLastActiveLibraryId message");
            }
            break;
          case "translateSingle":
            const singlePayload = msg.payload;
            if (singlePayload && singlePayload.nodeInfo && singlePayload.targetLang) {
              const sourceLangAPI = singlePayload.sourceLang || "auto";
              const targetLibId = singlePayload.targetLibraryId || null;
              const useLiveRatesFlag = singlePayload.useLiveRates;
              try {
                await figma.clientStorage.setAsync("useLiveRates", !!useLiveRatesFlag);
              } catch (e) {
                console.error("[Code] Failed to persist useLiveRates flag:", e);
              }
              await startSingleTranslation(singlePayload.nodeInfo, singlePayload.targetLang, sourceLangAPI, targetLibId);
            } else {
              console.error("[Code] Invalid payload for translateSingle:", msg.payload);
              figma.notify("Internal error: Invalid data for single translation.", { error: true });
            }
            break;
          case "translateMulti":
            const multiPayload = msg.payload;
            if (multiPayload && multiPayload.nodes) {
              const targetLibId = multiPayload.targetLibraryId || null;
              const useLiveRatesFlagMulti = multiPayload.useLiveRates;
              try {
                await figma.clientStorage.setAsync("useLiveRates", !!useLiveRatesFlagMulti);
              } catch (e) {
                console.error("[Code] Failed to persist useLiveRates flag (multi):", e);
              }
              await startMultiTranslation(multiPayload.nodes, "auto", targetLibId);
            } else {
              console.error("[Code] Invalid payload for translateMulti:", msg.payload);
              figma.notify("Internal error: Invalid data for multi translation.", { error: true });
            }
            break;
          case "getLibraryList":
            try {
              console.log("[Code] Received getLibraryList");
              await ensureStorageIsRead();
              const ids = await getLibraryIds();
              const existingLibraries = await buildSortedLibraryRowsWithInternalNames(excludeReservedLibraryIds(ids));
              const libraryListPayload = [AUTO_CACHED_LIBRARY_ROW, ...existingLibraries];
              figma.ui.postMessage({ type: "libraryListUpdate", payload: libraryListPayload });
              console.log("[Code] Sent libraryListUpdate:", libraryListPayload);
            } catch (error) {
              console.error("[Code] Error getting library list:", error);
              figma.ui.postMessage({ type: "dictionaryError", payload: "Failed to load library list." });
            }
            break;
          case "getLibraryData":
            console.log(`[Code] Raw getLibraryData message received:`, msg);
            if (!msg.libraryId) {
              console.error("[Code] Invalid message for getLibraryData (missing libraryId): ", msg);
              figma.ui.postMessage({ type: "dictionaryError", payload: "Missing library ID in message." });
              break;
            }
            const libraryId = msg.libraryId;
            try {
              console.log(`[Code] Processing getLibraryData for ${libraryId}`);
              await ensureStorageIsRead();
              const keys = await getKeysForLibrary(libraryId);
              const langs = await getLanguagesForLibrary(libraryId);
              const tableData = [];
              for (const key of keys) {
                const translations = await getTranslationsByKey(libraryId, key);
                tableData.push({
                  key,
                  translations: translations || {}
                });
              }
              tableData.sort((a, b) => a.key.localeCompare(b.key));
              const libraryDataPayload = { libraryId, keys, langs, tableData };
              figma.ui.postMessage({ type: "libraryDataUpdate", payload: libraryDataPayload });
              console.log(`[Code] Sent libraryDataUpdate for ${libraryId}`);
            } catch (error) {
              console.error(`[Code] Error getting data for library ${libraryId}:`, error);
              figma.ui.postMessage({ type: "dictionaryError", payload: `Failed to load data for library ${libraryId}.` });
            }
            break;
          case "resizeUI":
            if (msg.payload && typeof msg.payload.width === "number" && typeof msg.payload.height === "number") {
              console.log(`[Code] Resizing UI to ${msg.payload.width}x${msg.payload.height}`);
              try {
                figma.ui.resize(msg.payload.width, msg.payload.height);
              } catch (e) {
                console.error("[Code] Error resizing UI:", e);
              }
            } else {
              console.error("[Code] Invalid payload for resizeUI:", msg.payload);
            }
            break;
          case "addDictionaryKey":
            const addKeyLibraryId = msg.libraryId;
            const keyToAdd = msg.key;
            if (addKeyLibraryId && keyToAdd) {
              console.log(`[Code] Handling addDictionaryKey: "${keyToAdd}" to library ${addKeyLibraryId}`);
              try {
                await ensureStorageIsRead();
                const success = await addKeyToLibrary(addKeyLibraryId, keyToAdd);
                if (success) {
                  console.log("[Code] Key added successfully.");
                  await sendLibraryData(addKeyLibraryId);
                } else {
                  console.warn("[Code] Failed to add key (maybe exists?).");
                  figma.notify("Failed to add key. It might already exist.", { error: true });
                }
              } catch (error) {
                console.error("[Code] Error adding dictionary key:", error);
                figma.notify("Error adding key: " + error.message, { error: true });
              }
            } else {
              console.error("[Code] Invalid payload for addDictionaryKey:", msg);
              figma.notify("Internal error: Invalid data for adding key.", { error: true });
            }
            break;
          case "deleteDictionaryKey":
            const deleteKeyLibraryId = msg.libraryId;
            const keyToDelete = msg.key;
            if (deleteKeyLibraryId && keyToDelete) {
              console.log(`[Code] Handling deleteDictionaryKey: "${keyToDelete}" from library ${deleteKeyLibraryId}`);
              try {
                await ensureStorageIsRead();
                const success = await deleteKeyFromLibrary(deleteKeyLibraryId, keyToDelete);
                if (success) {
                  console.log("[Code] Key deleted successfully.");
                  await sendLibraryData(deleteKeyLibraryId);
                } else {
                  console.warn("[Code] Failed to delete key (maybe not found?).");
                  figma.notify("Failed to delete key.", { error: true });
                }
              } catch (error) {
                console.error("[Code] Error deleting dictionary key:", error);
                figma.notify("Error deleting key: " + error.message, { error: true });
              }
            } else {
              console.error("[Code] Invalid payload for deleteDictionaryKey:", msg);
              figma.notify("Internal error: Invalid data for deleting key.", { error: true });
            }
            break;
          case "addDictionaryLanguage": {
            const libraryId2 = msg.libraryId;
            const langCode2 = msg.langCode;
            if (libraryId2 && langCode2) {
              console.log(`[Code] Handling addDictionaryLanguage: Lang=${langCode2} to Lib=${libraryId2}`);
              try {
                const success = await addLanguageToLibrary(libraryId2, langCode2);
                if (success) {
                  console.log(`[Code] Language ${langCode2} added to metadata for ${libraryId2}. Refetching data...`);
                  const updatedLangs = await getLanguagesForLibrary(libraryId2);
                  const updatedConcepts = await getConceptsForLibrary(libraryId2);
                  console.log(`[Code] Sending updated languages: [${updatedLangs.join(", ")}]`);
                  figma.ui.postMessage({
                    type: "dictionaryLanguagesResponse",
                    libraryId: libraryId2,
                    languages: updatedLangs
                  });
                  console.log(`[Code] Sending updated concepts: ${Object.keys(updatedConcepts || {}).length} entries`);
                  figma.ui.postMessage({
                    type: "dictionaryConceptsResponse",
                    libraryId: libraryId2,
                    concepts: updatedConcepts
                  });
                  figma.ui.postMessage({
                    type: "dictionaryUpdateResponse",
                    success: true
                  });
                } else {
                  console.warn(`[Code] Failed to add language (maybe exists or metadata missing?).`);
                  figma.ui.postMessage({
                    type: "dictionaryUpdateResponse",
                    success: false,
                    error: "Failed to add language column"
                  });
                }
              } catch (e) {
                console.error(`[Code] Error adding language ${langCode2} to library ${libraryId2}:`, e);
                figma.ui.postMessage({
                  type: "dictionaryError",
                  payload: { error: "Error adding language column: " + e.message }
                });
              }
            } else {
              console.error("[Code] Invalid data in addDictionaryLanguage message:", msg);
              figma.ui.postMessage({
                type: "dictionaryError",
                payload: { error: "Internal error adding language column." }
              });
            }
            break;
          }
          case "updateDictionaryTranslation":
            const updateLibId = msg.libraryId;
            const updateKey = msg.key;
            const updateLangCode = msg.langCode;
            const updateValue = msg.translation;
            if (updateLibId && updateKey && updateLangCode && typeof updateValue === "string") {
              console.log(`[Code] Handling updateDictionaryTranslation: Lib=${updateLibId}, Key="${updateKey}", Lang=${updateLangCode}, Value="${updateValue}"`);
              try {
                await ensureStorageIsRead();
                await updateTranslation(updateLibId, updateKey, updateLangCode, updateValue);
                console.log("[Code] Translation updated successfully.");
                await sendLibraryData(updateLibId);
              } catch (error) {
                console.error("[Code] Error updating dictionary translation:", error);
                figma.notify("Error updating translation: " + error.message, { error: true });
              }
            } else {
              console.error("[Code] Invalid payload for updateDictionaryTranslation:", msg);
              figma.notify("Internal error: Invalid data for updating translation.", { error: true });
            }
            break;
          case "updateLibraryList": {
            const librariesToUpdate = msg.libraries;
            if (!Array.isArray(librariesToUpdate)) {
              console.error("[Code] Invalid payload for updateLibraryList (libraries is not an array):", msg);
              break;
            }
            console.log("[Code] Received request to update library list (TODO: implement saving):");
            console.log(librariesToUpdate);
            figma.ui.postMessage({ type: "libraryListUpdate", payload: librariesToUpdate });
            break;
          }
          case "deleteLibrary": {
            const libraryIdToDelete = msg.libraryId;
            if (libraryIdToDelete) {
              console.log(`[Code] Handling deleteLibrary: ${libraryIdToDelete}`);
              try {
                await ensureStorageIsRead();
                const success = await deleteLibrary(libraryIdToDelete);
                if (success) {
                  console.log("[Code] Library deleted successfully.");
                  const ids = await getLibraryIds();
                  const rows = await buildSortedLibraryRowsWithInternalNames(excludeReservedLibraryIds(ids));
                  figma.ui.postMessage({ type: "libraryListUpdate", payload: [AUTO_CACHED_LIBRARY_ROW, ...rows] });
                } else {
                  console.warn("[Code] Failed to delete library (maybe not found or protected?).");
                  figma.notify("Failed to delete library.", { error: true });
                }
              } catch (error) {
                console.error("[Code] Error deleting library:", error);
                figma.notify("Error deleting library: " + error.message, { error: true });
              }
            } else {
              console.error("[Code] Invalid payload for deleteLibrary:", msg);
              figma.notify("Internal error: Invalid data for deleting library.", { error: true });
            }
            break;
          }
          case "getLibraryListSimple": {
            try {
              console.log("[Code] Received getLibraryListSimple");
              const ids = await getLibraryIds();
              const libraryListPromises = ids.map(async (id) => {
                const metadata = await getLibraryMetadata(id);
                return {
                  id,
                  // Если имя не найдено в метаданных, используем ID
                  name: (metadata == null ? void 0 : metadata.name) || id
                };
              });
              let simpleLibraryList = await Promise.all(libraryListPromises);
              simpleLibraryList.sort((a, b) => a.name.localeCompare(b.name));
              figma.ui.postMessage({ type: "libraryListSimpleUpdate", payload: simpleLibraryList });
              console.log("[Code] Sent libraryListSimpleUpdate:", simpleLibraryList);
            } catch (error) {
              console.error("[Code] Error getting simple library list:", error);
              figma.ui.postMessage({ type: "libraryListSimpleUpdate", payload: [] });
            }
            break;
          }
          case "addLibrary": {
            const libraryName = msg.name;
            if (libraryName) {
              console.log(`[Code] Handling addLibrary with name: "${libraryName}"`);
              try {
                const newLibraryId = await addLibrary(libraryName);
                if (newLibraryId) {
                  console.log(`[Code] Library added successfully with ID: ${newLibraryId}.`);
                  const ids = await getLibraryIds();
                  const libraries = await buildSortedLibraryRowsWithMetadata(excludeReservedLibraryIds(ids));
                  figma.ui.postMessage({ type: "dictionaryLibrariesResponse", libraries });
                  figma.ui.postMessage({ type: "libraryListSimpleUpdate", payload: libraries });
                } else {
                  console.warn("[Code] Failed to add library (maybe name exists?).");
                  figma.notify("Failed to add library. A library with this name might already exist.", { error: true });
                }
              } catch (error) {
                console.error("[Code] Error adding library:", error);
                figma.notify("Error adding library: " + error.message, { error: true });
              }
            } else {
              console.error("[Code] Invalid payload for addLibrary (missing name):", msg);
            }
            break;
          }
          case "getDictionaryLibraries": {
            console.log(`[Code] Received getDictionaryLibraries request.`);
            const requestId = msg.requestId;
            try {
              const normalLibraryIds = await getLibraryIds();
              const libraries = await buildSortedLibraryRowsWithMetadata(excludeAutoCachedId(normalLibraryIds));
              await ensureConceptDataIsRead();
              let finalLibraryList = libraries;
              const autoCachedConcepts = await getConceptsForLibrary("__auto_cached__");
              if (autoCachedConcepts !== null && typeof autoCachedConcepts === "object") {
                console.log("[Code getDictionaryLibraries] Found __auto_cached__ library, adding to list.");
                finalLibraryList = [AUTO_CACHED_LIBRARY_ROW, ...libraries];
              } else {
                console.log("[Code getDictionaryLibraries] __auto_cached__ data not found.");
              }
              figma.ui.postMessage({ type: "dictionaryLibrariesResponse", libraries: finalLibraryList, requestId });
              console.log(`[Code] Sent dictionaryLibrariesResponse with ${finalLibraryList.length} libraries for request ${requestId}.`);
            } catch (error) {
              console.error("[Code] Error getting dictionary libraries:", error);
              figma.ui.postMessage({ type: "dictionaryError", payload: "Failed to load libraries for dictionary view.", requestId });
            }
            break;
          }
          case "getDictionaryConcepts":
            const conceptsLibraryId = msg.libraryId;
            if (conceptsLibraryId) {
              console.log(`[Code] Handling getDictionaryConcepts for library: ${conceptsLibraryId}`);
              try {
                const concepts = await getConceptsForLibrary(conceptsLibraryId);
                console.log(`[Code] Sending dictionaryConceptsResponse for ${conceptsLibraryId} with ${Object.keys(concepts || {}).length} concepts.`);
                figma.ui.postMessage({ type: "dictionaryConceptsResponse", libraryId: conceptsLibraryId, concepts });
              } catch (error) {
                console.error(`[Code] Error getting concepts for library ${conceptsLibraryId}:`, error);
                figma.ui.postMessage({ type: "dictionaryError", libraryId: conceptsLibraryId, error: `Failed to get concepts for library ${conceptsLibraryId}` });
              }
            } else {
              console.error("[Code] Missing libraryId in getDictionaryConcepts message");
            }
            break;
          case "getDictionaryLanguages":
            const langsLibraryId = msg.libraryId;
            if (langsLibraryId) {
              console.log(`[Code] Handling getDictionaryLanguages for library: ${langsLibraryId}`);
              try {
                const languages = await getLanguagesForLibrary(langsLibraryId);
                console.log(`[Code] Sending dictionaryLanguagesResponse for ${langsLibraryId} with languages: [${languages.join(", ")}]`);
                figma.ui.postMessage({ type: "dictionaryLanguagesResponse", libraryId: langsLibraryId, languages });
              } catch (error) {
                console.error(`[Code] Error getting languages for library ${langsLibraryId}:`, error);
                figma.ui.postMessage({ type: "dictionaryError", libraryId: langsLibraryId, error: `Failed to get languages for library ${langsLibraryId}` });
              }
            } else {
              console.error("[Code] Missing libraryId in getDictionaryLanguages message");
            }
            break;
          case "addOrUpdateConcept": {
            const conceptLibId = msg.libraryId;
            const langCodeA = msg.langCodeA;
            const textA = msg.textA;
            const langCodeB = msg.langCodeB;
            const textB = msg.textB;
            if (conceptLibId) {
              console.log(`[Code] Handling addOrUpdateConcept for library ${conceptLibId}.`);
              try {
                const conceptUUID = await addOrUpdateConcept(
                  conceptLibId,
                  langCodeA || "",
                  // Передаем пустые строки, если не задано
                  textA || "",
                  langCodeB || "",
                  textB || ""
                );
                if (conceptUUID) {
                  console.log(`[Code] Concept ${conceptUUID} added/updated successfully.`);
                  figma.ui.postMessage({ type: "dictionaryUpdateResponse", success: true });
                } else {
                  console.warn("[Code] Failed to add/update concept (returned null).");
                  figma.ui.postMessage({ type: "dictionaryError", payload: "Failed to create or update concept." });
                }
              } catch (error) {
                console.error("[Code] Error in addOrUpdateConcept:", error);
                figma.ui.postMessage({ type: "dictionaryError", payload: "Error creating/updating concept: " + error.message });
              }
            } else {
              console.error("[Code] Invalid payload for addOrUpdateConcept (missing libraryId):", msg);
            }
            break;
          }
          case "updateTranslationInConcept": {
            const libId2 = msg.libraryId;
            const conceptUUID = msg.conceptUUID;
            const langCode2 = msg.langCode;
            const translation = msg.translation;
            if (libId2 && conceptUUID && langCode2 && typeof translation === "string") {
              console.log(`[Code] Handling updateTranslationInConcept: Lib=${libId2}, Concept=${conceptUUID}, Lang=${langCode2}`);
              try {
                const success = await updateTranslationInConcept(libId2, conceptUUID, langCode2, translation);
                if (success) {
                  console.log("[Code] Translation in concept updated successfully.");
                  figma.ui.postMessage({ type: "dictionaryUpdateResponse", success: true });
                } else {
                  console.warn("[Code] Failed to update translation in concept.");
                  figma.ui.postMessage({ type: "dictionaryError", payload: "Failed to update translation." });
                }
              } catch (error) {
                console.error("[Code] Error updating translation in concept:", error);
                figma.ui.postMessage({ type: "dictionaryError", payload: "Error updating translation: " + error.message });
              }
            } else {
              console.error("[Code] Invalid payload for updateTranslationInConcept:", msg);
              figma.ui.postMessage({ type: "dictionaryError", payload: "Invalid data for updating translation." });
            }
            break;
          }
          case "deleteDictionaryConcept": {
            const libId2 = msg.libraryId;
            const conceptUUID = msg.conceptUUID;
            if (libId2 && conceptUUID) {
              console.log(`[Code] Handling deleteDictionaryConcept: Concept=${conceptUUID} from Lib=${libId2}`);
              try {
                const success = await deleteConcept(libId2, conceptUUID);
                if (success) {
                  console.log("[Code] Concept deleted successfully.");
                  figma.ui.postMessage({ type: "dictionaryUpdateResponse", success: true });
                } else {
                  console.warn("[Code] Failed to delete concept.");
                  figma.ui.postMessage({ type: "dictionaryError", payload: "Failed to delete concept." });
                }
              } catch (error) {
                console.error("[Code] Error deleting concept:", error);
                figma.ui.postMessage({ type: "dictionaryError", payload: "Error deleting concept: " + error.message });
              }
            } else {
              console.error("[Code] Invalid payload for deleteDictionaryConcept:", msg);
              figma.ui.postMessage({ type: "dictionaryError", payload: "Invalid data for deleting concept." });
            }
            break;
          }
          case "deleteDictionaryLanguage":
            const libId = msg.libraryId;
            const langCode = msg.langCode;
            if (libId && langCode) {
              await handleDeleteDictionaryLanguage(libId, langCode);
            } else {
              console.error(`[Code] Invalid payload for deleteDictionaryLanguage. Received msg object: ${JSON.stringify(msg)}`);
              figma.ui.postMessage({ type: "dictionaryError", payload: "Invalid data for language deletion." });
            }
            break;
          default:
            console.warn(`[Code] Unknown message type received: ${msg.type}`);
        }
      };
      async function sendLibraryData(libraryId) {
        try {
          console.log(`[Code: sendLibraryData] Sending concepts and langs for library: ${libraryId}`);
          await ensureConceptDataIsRead();
          const concepts = await getConceptsForLibrary(libraryId);
          const langs = await getLanguagesForLibrary(libraryId);
          const payload = {
            libraryId,
            concepts: concepts || {},
            langs: langs.sort()
          };
          figma.ui.postMessage({ type: "libraryDataUpdate", payload });
          console.log(`[Code: sendLibraryData] Sent libraryDataUpdate with concepts/langs for ${libraryId} inside payload`);
        } catch (error) {
          console.error(`[Code: sendLibraryData] Error getting data for library ${libraryId}:`, error);
          figma.ui.postMessage({ type: "dictionaryError", payload: `Failed to load data for library ${libraryId}.` });
        }
      }
      async function handleDeleteDictionaryLanguage(libraryId, langCode) {
        try {
          console.log(`[Code] Handling delete language request for lang "${langCode}" in library "${libraryId}"...`);
          const success = await deleteLanguageFromLibrary(libraryId, langCode);
          if (success) {
            console.log(`[Code] Language "${langCode}" deleted successfully from library "${libraryId}". Sending update to UI...`);
            await sendLibraryData(libraryId);
          } else {
            console.warn(`[Code] Failed to delete language "${langCode}" from library "${libraryId}" (likely not found).`);
            figma.ui.postMessage({ type: "dictionaryError", payload: `Language "${langCode}" not found in the library.` });
          }
        } catch (error) {
          console.error(`[Code] Error deleting language "${langCode}" from library "${libraryId}":`, error);
          figma.ui.postMessage({ type: "dictionaryError", payload: "Failed to delete language." });
        }
      }
    }
  });
  return require_code();
})();
