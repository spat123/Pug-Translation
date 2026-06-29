"use strict";
var figmaPluginCode = (() => {
  var __defProp = Object.defineProperty;
  var __defProps = Object.defineProperties;
  var __getOwnPropDescs = Object.getOwnPropertyDescriptors;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __getOwnPropSymbols = Object.getOwnPropertySymbols;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __propIsEnum = Object.prototype.propertyIsEnumerable;
  var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
  var __spreadValues = (a, b) => {
    for (var prop in b || (b = {}))
      if (__hasOwnProp.call(b, prop))
        __defNormalProp(a, prop, b[prop]);
    if (__getOwnPropSymbols)
      for (var prop of __getOwnPropSymbols(b)) {
        if (__propIsEnum.call(b, prop))
          __defNormalProp(a, prop, b[prop]);
      }
    return a;
  };
  var __spreadProps = (a, b) => __defProps(a, __getOwnPropDescs(b));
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

  // src/config/ui-sizes.ts
  var TRANSLATOR_UI_SIZE;
  var init_ui_sizes = __esm({
    "src/config/ui-sizes.ts"() {
      "use strict";
      TRANSLATOR_UI_SIZE = { width: 340, height: 480 };
    }
  });

  // src/selection-handler.ts
  function extractLangCode(name) {
    const langMatch = name.match(/\/([a-zA-Z]{2}(?:-[a-zA-Z]{2})?)\/$/);
    return langMatch ? langMatch[1].toLowerCase() : null;
  }
  function isTranslatableRoot(node) {
    if (node.type === "TEXT") return true;
    if (NON_TRANSLATABLE_TYPES.has(node.type)) return false;
    return "children" in node;
  }
  function toNodeInfo(node) {
    const langCode = extractLangCode(node.name);
    return {
      id: node.id,
      name: node.name,
      langCode: langCode !== null ? langCode : void 0
    };
  }
  function analyzeSelection(selection) {
    if (selection.length === 0) {
      return { mode: "none", nodes: [], reason: "No layers selected." };
    }
    if (selection.length === 1) {
      const node = selection[0];
      if (!isTranslatableRoot(node)) {
        return {
          mode: "invalid",
          nodes: [],
          reason: "Selected layer cannot contain text."
        };
      }
      const state = { mode: "single", nodes: [toNodeInfo(node)] };
      console.log("[analyzeSelection] Result:", state.mode);
      return state;
    }
    const translatableNodes = [];
    let nodesWithLangCode = 0;
    for (const node of selection) {
      if (!isTranslatableRoot(node)) continue;
      const info = toNodeInfo(node);
      translatableNodes.push(info);
      if (info.langCode) nodesWithLangCode++;
    }
    if (translatableNodes.length < 2) {
      if (translatableNodes.length === 1) {
        return { mode: "single", nodes: translatableNodes };
      }
      return {
        mode: "invalid",
        nodes: [],
        reason: "Selection does not contain translatable layers (text or frames with text)."
      };
    }
    if (nodesWithLangCode === translatableNodes.length) {
      console.log("[analyzeSelection] Result: multi");
      return { mode: "multi", nodes: translatableNodes };
    }
    console.log("[analyzeSelection] Result: batch");
    return { mode: "batch", nodes: translatableNodes };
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
  var NON_TRANSLATABLE_TYPES;
  var init_selection_handler = __esm({
    "src/selection-handler.ts"() {
      "use strict";
      NON_TRANSLATABLE_TYPES = /* @__PURE__ */ new Set([
        "RECTANGLE",
        "ELLIPSE",
        "LINE",
        "POLYGON",
        "STAR",
        "VECTOR",
        "BOOLEAN_OPERATION"
      ]);
    }
  });

  // src/messages.ts
  function isTranslationApiChoice(value) {
    return value === "google" || value === "azure" || value === "libre" || value === "mymemory";
  }
  var DEFAULT_TRANSLATION_API, TRANSLATION_API_STORAGE_KEY;
  var init_messages = __esm({
    "src/messages.ts"() {
      "use strict";
      DEFAULT_TRANSLATION_API = "google";
      TRANSLATION_API_STORAGE_KEY = "translationApiChoice";
    }
  });

  // src/config/azure-storage.ts
  var AZURE_KEY_STORAGE, AZURE_REGION_STORAGE;
  var init_azure_storage = __esm({
    "src/config/azure-storage.ts"() {
      "use strict";
      AZURE_KEY_STORAGE = "azureTranslatorKey";
      AZURE_REGION_STORAGE = "azureTranslatorRegion";
    }
  });

  // src/config/azure-credentials.ts
  async function getAzureCredentials() {
    try {
      const [key, region] = await Promise.all([
        figma.clientStorage.getAsync(AZURE_KEY_STORAGE),
        figma.clientStorage.getAsync(AZURE_REGION_STORAGE)
      ]);
      return {
        key: typeof key === "string" ? key : "",
        region: typeof region === "string" ? region : ""
      };
    } catch (e) {
      console.error("[Azure] Error reading credentials:", e);
      return { key: "", region: "" };
    }
  }
  async function saveAzureCredentials(key, region) {
    await Promise.all([
      figma.clientStorage.setAsync(AZURE_KEY_STORAGE, key.trim()),
      figma.clientStorage.setAsync(AZURE_REGION_STORAGE, region.trim())
    ]);
  }
  function maskAzureKey(key) {
    if (!key) return "";
    if (key.length <= 4) return "****";
    return `${"*".repeat(Math.min(key.length - 4, 8))}${key.slice(-4)}`;
  }
  var init_azure_credentials = __esm({
    "src/config/azure-credentials.ts"() {
      "use strict";
      init_azure_storage();
    }
  });

  // src/config/libre-storage.ts
  var LIBRE_API_KEY_STORAGE, LIBRE_BASE_URL_STORAGE, DEFAULT_LIBRE_BASE_URL;
  var init_libre_storage = __esm({
    "src/config/libre-storage.ts"() {
      "use strict";
      LIBRE_API_KEY_STORAGE = "libreTranslateApiKey";
      LIBRE_BASE_URL_STORAGE = "libreTranslateBaseUrl";
      DEFAULT_LIBRE_BASE_URL = "https://libretranslate.de";
    }
  });

  // src/config/libre-credentials.ts
  async function getLibreCredentials() {
    try {
      const [apiKey, baseUrl] = await Promise.all([
        figma.clientStorage.getAsync(LIBRE_API_KEY_STORAGE),
        figma.clientStorage.getAsync(LIBRE_BASE_URL_STORAGE)
      ]);
      return {
        apiKey: typeof apiKey === "string" ? apiKey : "",
        baseUrl: typeof baseUrl === "string" && baseUrl.trim() ? baseUrl.trim().replace(/\/$/, "") : DEFAULT_LIBRE_BASE_URL
      };
    } catch (e) {
      console.error("[Libre] Error reading credentials:", e);
      return { apiKey: "", baseUrl: DEFAULT_LIBRE_BASE_URL };
    }
  }
  async function saveLibreCredentials(apiKey, baseUrl) {
    const normalizedUrl = baseUrl.trim().replace(/\/$/, "") || DEFAULT_LIBRE_BASE_URL;
    await Promise.all([
      figma.clientStorage.setAsync(LIBRE_API_KEY_STORAGE, apiKey.trim()),
      figma.clientStorage.setAsync(LIBRE_BASE_URL_STORAGE, normalizedUrl)
    ]);
  }
  function maskLibreKey(key) {
    if (!key) return "";
    if (key.length <= 4) return "****";
    return `${"*".repeat(Math.min(key.length - 4, 8))}${key.slice(-4)}`;
  }
  var init_libre_credentials = __esm({
    "src/config/libre-credentials.ts"() {
      "use strict";
      init_libre_storage();
    }
  });

  // src/config/mymemory-storage.ts
  async function getMyMemoryEmail() {
    try {
      const email = await figma.clientStorage.getAsync(MYMEMORY_EMAIL_STORAGE);
      return typeof email === "string" ? email.trim() : "";
    } catch (e) {
      console.error("[MyMemory] Error reading email:", e);
      return "";
    }
  }
  async function saveMyMemoryEmail(email) {
    await figma.clientStorage.setAsync(MYMEMORY_EMAIL_STORAGE, email.trim());
  }
  var MYMEMORY_EMAIL_STORAGE;
  var init_mymemory_storage = __esm({
    "src/config/mymemory-storage.ts"() {
      "use strict";
      MYMEMORY_EMAIL_STORAGE = "myMemoryContactEmail";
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
          console.log(
            `[DictionaryStorage] Data read successfully, ${Object.keys(localDictionaryData).length} libraries found.`
          );
        } else {
          localDictionaryData = {};
          console.log("[DictionaryStorage] No valid data found, initializing empty storage.");
        }
      } catch (e) {
        console.error("[DictionaryStorage] Error reading data from clientStorage:", e);
        if (e.message && e.message.includes("Cannot access client storage without a plugin ID")) {
          console.warn(
            '[DictionaryStorage] Caught "Cannot access client storage" error. Initializing empty storage as a fallback.'
          );
          localDictionaryData = {};
        } else {
          localDictionaryData = {};
        }
      }
    })();
    await storageReadPromise;
    storageReadPromise = null;
  }
  async function getLibraryIds() {
    await ensureMetadataIsRead();
    if (!localMetadata) return [];
    return Object.keys(localMetadata);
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
      console.warn(
        "[DictionaryStorage] Attempted to delete the __auto_cached__ library. Operation aborted."
      );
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
    const existingLibrary = Object.entries(localMetadata).find(
      ([, meta]) => meta.name === trimmedName
    );
    if (existingLibrary) {
      console.warn(
        `[DictionaryStorage] Library with name "${trimmedName}" already exists (ID: ${existingLibrary[0]}). Returning existing ID.`
      );
      return existingLibrary[0];
    }
    const newLibraryId = generateSimpleId("lib");
    localMetadata[newLibraryId] = { name: trimmedName };
    localConceptData[newLibraryId] = { concepts: {} };
    console.log(
      `[DictionaryStorage] Library "${trimmedName}" (ID: ${newLibraryId}) added locally.`
    );
    await debouncedSaveMetadataToStorage();
    await debouncedSaveConceptDataToStorage();
    return newLibraryId;
  }
  async function addLanguageToLibrary(libraryId, langCode) {
    await ensureMetadataIsRead();
    if (!localMetadata) {
      console.error("[DictionaryStorage] Cannot add language, metadata not initialized.");
      return false;
    }
    if (!localMetadata[libraryId]) {
      console.warn(
        `[DictionaryStorage] Library metadata not found for ID: ${libraryId}. Cannot add language.`
      );
      return false;
    }
    if (!localMetadata[libraryId].activeLanguages) {
      localMetadata[libraryId].activeLanguages = [];
    }
    if (!localMetadata[libraryId].activeLanguages.includes(langCode)) {
      localMetadata[libraryId].activeLanguages.push(langCode);
      console.log(
        `[DictionaryStorage] Added language '${langCode}' to active list for library '${libraryId}'.`
      );
      await debouncedSaveMetadataToStorage();
      return true;
    } else {
      console.log(
        `[DictionaryStorage] Language '${langCode}' already exists in active list for library '${libraryId}'.`
      );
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
      console.warn(
        `[deleteLanguageFromLibrary] Library "${libraryId}" not found for deletion of language "${langCodeToDelete}". No action taken.`
      );
      return false;
    } else if (!localConceptData[libraryId].concepts) {
      console.warn(
        `[deleteLanguageFromLibrary] Library "${libraryId}" has no concepts object. No action taken for language "${langCodeToDelete}".`
      );
      return false;
    }
    const concepts = localConceptData[libraryId].concepts;
    let changed = false;
    for (const conceptUUID in concepts) {
      if (Object.prototype.hasOwnProperty.call(concepts, conceptUUID)) {
        const translations = concepts[conceptUUID];
        if (Object.prototype.hasOwnProperty.call(translations, langCodeToDelete)) {
          delete translations[langCodeToDelete];
          console.log(
            `[deleteLanguageFromLibrary] Deleted lang "${langCodeToDelete}" from concept ${conceptUUID}`
          );
          changed = true;
          if (Object.keys(translations).length === 0) {
            delete concepts[conceptUUID];
            console.log(
              `[deleteLanguageFromLibrary] Removed empty concept ${conceptUUID}`
            );
          }
        }
      }
    }
    if (changed) {
      await debouncedSaveConceptDataToStorage();
      console.log(
        `[deleteLanguageFromLibrary] Saved changes after deleting language "${langCodeToDelete}" from library ${libraryId}.`
      );
      return true;
    } else {
      console.warn(
        `[deleteLanguageFromLibrary] Language "${langCodeToDelete}" not found in any concept within library ${libraryId}. No changes made.`
      );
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
          console.log(
            `[DictionaryStorage] Metadata read successfully, ${Object.keys(localMetadata).length} libraries found.`
          );
        } else {
          localMetadata = {};
          console.log(
            "[DictionaryStorage] No valid metadata found, initializing empty metadata storage."
          );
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
          console.log(
            "[DictionaryStorage] No valid concept data found, initializing empty concept storage."
          );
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
        console.error(
          "[DictionaryStorage] Debounce Meta: Attempted to save when metadata is not loaded."
        );
        metadataSaveTimeoutId = null;
        return;
      }
      try {
        console.log(
          `[DictionaryStorage] Debounce Meta: Saving metadata after ${SAVE_DEBOUNCE_DELAY}ms delay...`
        );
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
        console.error(
          "[DictionaryStorage] Debounce Concept: Attempted to save when concept data is not loaded."
        );
        conceptSaveTimeoutId = null;
        return;
      }
      try {
        console.log(
          `[DictionaryStorage] Debounce Concept: Saving concept data after ${SAVE_DEBOUNCE_DELAY}ms delay...`
        );
        await figma.clientStorage.setAsync(CONCEPT_STORAGE_KEY, localConceptData);
        console.log("[DictionaryStorage] Debounce Concept: Concept data saved successfully.");
      } catch (e) {
        console.error("[DictionaryStorage] Debounce Concept: Error saving concept data:", e);
      }
      conceptSaveTimeoutId = null;
    }, SAVE_DEBOUNCE_DELAY);
  }
  function pruneAutoCachedConceptsIfNeeded() {
    var _a;
    if (!((_a = localConceptData == null ? void 0 : localConceptData[AUTO_CACHED_LIBRARY_ID]) == null ? void 0 : _a.concepts) || !localMetadata) return;
    const concepts = localConceptData[AUTO_CACHED_LIBRARY_ID].concepts;
    const uuids = Object.keys(concepts);
    if (uuids.length <= AUTO_CACHED_MAX_CONCEPTS) return;
    const meta = localMetadata[AUTO_CACHED_LIBRARY_ID];
    if (!meta) return;
    if (!meta.autoCachedLru) {
      meta.autoCachedLru = [...uuids];
    }
    const lru = meta.autoCachedLru.filter((id) => concepts[id]);
    for (const id of uuids) {
      if (!lru.includes(id)) lru.push(id);
    }
    meta.autoCachedLru = lru;
    const excess = lru.length - AUTO_CACHED_MAX_CONCEPTS;
    for (let i = 0; i < excess; i++) {
      const oldest = lru.shift();
      if (oldest) delete concepts[oldest];
    }
    console.log(
      `[DictionaryStorage] LRU pruned ${excess} concept(s) from ${AUTO_CACHED_LIBRARY_ID} (limit ${AUTO_CACHED_MAX_CONCEPTS}).`
    );
  }
  function touchAutoCachedConcept(conceptUUID) {
    if (!(localMetadata == null ? void 0 : localMetadata[AUTO_CACHED_LIBRARY_ID])) return;
    const meta = localMetadata[AUTO_CACHED_LIBRARY_ID];
    if (!meta.autoCachedLru) meta.autoCachedLru = [];
    meta.autoCachedLru = meta.autoCachedLru.filter((id) => id !== conceptUUID);
    meta.autoCachedLru.push(conceptUUID);
  }
  function noteAutoCachedConceptAccess(libraryId, conceptUUID) {
    if (libraryId !== AUTO_CACHED_LIBRARY_ID) return;
    touchAutoCachedConcept(conceptUUID);
  }
  async function flushAllStorage() {
    if (saveTimeoutId !== null) {
      clearTimeout(saveTimeoutId);
      saveTimeoutId = null;
    }
    if (metadataSaveTimeoutId !== null) {
      clearTimeout(metadataSaveTimeoutId);
      metadataSaveTimeoutId = null;
    }
    if (conceptSaveTimeoutId !== null) {
      clearTimeout(conceptSaveTimeoutId);
      conceptSaveTimeoutId = null;
    }
    const writes = [];
    if (localDictionaryData !== null) {
      writes.push(
        figma.clientStorage.setAsync(STORAGE_KEY, localDictionaryData).then(() => void 0)
      );
    }
    if (localMetadata !== null) {
      writes.push(
        figma.clientStorage.setAsync(METADATA_STORAGE_KEY, localMetadata).then(() => void 0)
      );
    }
    if (localConceptData !== null) {
      writes.push(
        figma.clientStorage.setAsync(CONCEPT_STORAGE_KEY, localConceptData).then(() => void 0)
      );
    }
    if (writes.length > 0) {
      await Promise.all(writes);
      console.log("[DictionaryStorage] flushAllStorage: saved pending data.");
    }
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
          noteAutoCachedConceptAccess(libraryId, conceptUUID);
          return { conceptUUID, translations };
        }
      }
    }
    return null;
  }
  async function findConceptByTextInAnyLanguage(libraryId, text) {
    var _a;
    await ensureConceptDataIsRead();
    if (!((_a = localConceptData == null ? void 0 : localConceptData[libraryId]) == null ? void 0 : _a.concepts)) return null;
    const concepts = localConceptData[libraryId].concepts;
    for (const conceptUUID in concepts) {
      if (!Object.prototype.hasOwnProperty.call(concepts, conceptUUID)) continue;
      const translations = concepts[conceptUUID];
      if (!translations || typeof translations !== "object") continue;
      for (const [langCode, value] of Object.entries(translations)) {
        if (value === text) {
          noteAutoCachedConceptAccess(libraryId, conceptUUID);
          return { conceptUUID, translations, matchedLang: langCode };
        }
      }
    }
    return null;
  }
  async function saveSegmentTranslationToDictionary(libraryId, sourceText, sourceLang, targetLang, targetText) {
    const trimmedTarget = targetText.trim();
    if (!trimmedTarget) return;
    const existing = sourceLang !== "auto" ? await findConceptByText(libraryId, sourceLang, sourceText) : await findConceptByTextInAnyLanguage(libraryId, sourceText);
    if (existing) {
      await updateTranslationInConcept(libraryId, existing.conceptUUID, targetLang, trimmedTarget);
      return;
    }
    const sourceLangToSave = sourceLang !== "auto" ? sourceLang : UNDEFINED_SOURCE_LANG;
    await addOrUpdateConcept(
      libraryId,
      sourceLangToSave,
      sourceText,
      targetLang,
      trimmedTarget
    );
  }
  async function renameLibrary(libraryId, newName) {
    await ensureMetadataIsRead();
    if (!(localMetadata == null ? void 0 : localMetadata[libraryId])) return false;
    if (libraryId === "__auto_cached__") return false;
    const trimmed = newName.trim();
    if (!trimmed) return false;
    localMetadata[libraryId].name = trimmed;
    await debouncedSaveMetadataToStorage();
    return true;
  }
  async function applyLibraryListUpdates(libraries) {
    let updated = 0;
    for (const lib of libraries) {
      if (lib.id === "__auto_cached__" || lib.id === "_library_names_") continue;
      const current = await getLibraryMetadata(lib.id);
      if (!current) continue;
      const nextName = lib.name.trim();
      if (!nextName || current.name === nextName) continue;
      if (await renameLibrary(lib.id, nextName)) updated++;
    }
    return updated;
  }
  async function addOrUpdateConcept(libraryId, langCodeA, textA, langCodeB, textB) {
    await ensureConceptDataIsRead();
    await ensureMetadataIsRead();
    if (!localConceptData || !localMetadata) {
      console.error("[addOrUpdateConcept] Storage or metadata not initialized.");
      return null;
    }
    if (libraryId !== "__auto_cached__" && !localMetadata[libraryId]) {
      console.warn(
        `[addOrUpdateConcept] Library metadata for ID "${libraryId}" does not exist.`
      );
      return null;
    }
    if (!localConceptData[libraryId]) {
      localConceptData[libraryId] = { concepts: {} };
      console.log(`[addOrUpdateConcept] Initialized concept data for library "${libraryId}".`);
    } else if (!localConceptData[libraryId].concepts) {
      localConceptData[libraryId].concepts = {};
      console.log(
        `[addOrUpdateConcept] Initialized empty concepts object for library "${libraryId}".`
      );
    }
    const existingConceptData = await findConceptByText(libraryId, langCodeA, textA) || await findConceptByText(libraryId, langCodeB, textB);
    if (!textA && !textB && !existingConceptData) {
      const newConceptUUID = generateSimpleId("cpt");
      console.log(
        `[addOrUpdateConcept] Creating a new EMPTY concept with UUID: ${newConceptUUID} in library ${libraryId}`
      );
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
          console.error(
            `[addOrUpdateConcept] Concept data for UUID ${conceptUUID} unexpectedly not found after find!`
          );
          return null;
        }
        if (textA && conceptData[langCodeA] !== textA) {
          conceptData[langCodeA] = textA;
          console.log(
            `[addOrUpdateConcept] Updated lang "${langCodeA}" for concept ${conceptUUID} in library "${libraryId}".`
          );
          needsSave = true;
        }
      }
      if (textB) {
        const conceptData = localConceptData[libraryId].concepts[conceptUUID];
        if (!conceptData) {
          console.error(
            `[addOrUpdateConcept] Concept data for UUID ${conceptUUID} unexpectedly not found after find!`
          );
          return null;
        }
        if (textB && conceptData[langCodeB] !== textB) {
          conceptData[langCodeB] = textB;
          console.log(
            `[addOrUpdateConcept] Updated lang "${langCodeB}" for concept ${conceptUUID} in library "${libraryId}".`
          );
          needsSave = true;
        }
      }
      if (needsSave) {
        if (libraryId === AUTO_CACHED_LIBRARY_ID) {
          touchAutoCachedConcept(conceptUUID);
          pruneAutoCachedConceptsIfNeeded();
        }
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
        console.warn(
          `[addOrUpdateConcept] Attempted to create a concept with no text in library "${libraryId}". Aborting.`
        );
        return null;
      }
      localConceptData[libraryId].concepts[newConceptUUID] = newTranslations;
      console.log(
        `[addOrUpdateConcept] Created new concept ${newConceptUUID} in library "${libraryId}" with texts for "${langCodeA}" and "${langCodeB}".`
      );
      if (libraryId === AUTO_CACHED_LIBRARY_ID) {
        touchAutoCachedConcept(newConceptUUID);
        pruneAutoCachedConceptsIfNeeded();
      }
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
      console.warn(
        `[updateTranslationInConcept] Concept ${conceptUUID} not found in library ${libraryId}.`
      );
      return false;
    }
    if (translation === void 0 || translation === null) {
      console.warn(
        `[updateTranslationInConcept] Translation cannot be undefined or null for concept ${conceptUUID}, lang ${langCode}.`
      );
      return false;
    }
    const conceptTranslations = localConceptData[libraryId].concepts[conceptUUID];
    if (conceptTranslations[langCode] === translation) {
      return true;
    }
    conceptTranslations[langCode] = translation;
    console.log(
      `[updateTranslationInConcept] Updated lang "${langCode}" to "${translation}" for concept ${conceptUUID} in library ${libraryId}.`
    );
    await debouncedSaveConceptDataToStorage();
    return true;
  }
  async function deleteConcept(libraryId, conceptUUID) {
    var _a, _b;
    await ensureConceptDataIsRead();
    if (!((_b = (_a = localConceptData == null ? void 0 : localConceptData[libraryId]) == null ? void 0 : _a.concepts) == null ? void 0 : _b[conceptUUID])) {
      console.warn(
        `[deleteConcept] Concept ${conceptUUID} not found in library ${libraryId} for deletion.`
      );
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
      console.warn(
        `[getLanguagesForLibrary] No metadata or activeLanguages found for library ${libraryId}`
      );
    }
    const uniqueLangs = Array.from(languages);
    console.log(
      `[getLanguagesForLibrary] Combined languages for library ${libraryId}:`,
      uniqueLangs
    );
    return uniqueLangs;
  }
  async function estimateDictionaryStorageBytes() {
    await ensureStorageIsRead();
    await ensureMetadataIsRead();
    await ensureConceptDataIsRead();
    try {
      const payload = {
        legacy: localDictionaryData,
        concepts: localConceptData,
        metadata: localMetadata
      };
      return JSON.stringify(payload).length;
    } catch (e) {
      return 0;
    }
  }
  async function exportLibrarySnapshot(libraryId) {
    await ensureConceptDataIsRead();
    await ensureMetadataIsRead();
    const concepts = await getConceptsForLibrary(libraryId);
    const languages = await getLanguagesForLibrary(libraryId);
    const metadata = await getLibraryMetadata(libraryId);
    return {
      version: 1,
      exportedAt: (/* @__PURE__ */ new Date()).toISOString(),
      library: {
        id: libraryId,
        name: (metadata == null ? void 0 : metadata.name) || libraryId,
        languages,
        concepts: JSON.parse(JSON.stringify(concepts))
      }
    };
  }
  async function importLibrarySnapshot(data, targetLibraryId) {
    await ensureConceptDataIsRead();
    await ensureMetadataIsRead();
    if (!localConceptData || !localMetadata) {
      return { imported: 0, skipped: 0 };
    }
    if (!localConceptData[targetLibraryId]) {
      localConceptData[targetLibraryId] = { concepts: {} };
    }
    if (!localConceptData[targetLibraryId].concepts) {
      localConceptData[targetLibraryId].concepts = {};
    }
    let imported = 0;
    let skipped = 0;
    const targetConcepts = localConceptData[targetLibraryId].concepts;
    for (const [uuid, translations] of Object.entries(data.library.concepts || {})) {
      const newUuid = targetConcepts[uuid] ? generateSimpleId("cpt") : uuid;
      if (targetConcepts[uuid] && newUuid !== uuid) skipped++;
      targetConcepts[newUuid] = __spreadValues({}, translations);
      imported++;
    }
    for (const lang of data.library.languages || []) {
      if (!localMetadata[targetLibraryId]) {
        localMetadata[targetLibraryId] = { name: data.library.name, activeLanguages: [] };
      }
      const active = localMetadata[targetLibraryId].activeLanguages || [];
      if (!active.includes(lang)) {
        active.push(lang);
        localMetadata[targetLibraryId].activeLanguages = active;
      }
    }
    await flushAllStorage();
    return { imported, skipped };
  }
  var STORAGE_KEY, METADATA_STORAGE_KEY, CONCEPT_STORAGE_KEY, localDictionaryData, localConceptData, localMetadata, storageReadPromise, metadataReadPromise, conceptDataReadPromise, saveTimeoutId, metadataSaveTimeoutId, conceptSaveTimeoutId, SAVE_DEBOUNCE_DELAY, AUTO_CACHED_LIBRARY_ID, AUTO_CACHED_MAX_CONCEPTS, UNDEFINED_SOURCE_LANG, STORAGE_WARN_BYTES;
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
      AUTO_CACHED_LIBRARY_ID = "__auto_cached__";
      AUTO_CACHED_MAX_CONCEPTS = 500;
      UNDEFINED_SOURCE_LANG = "und";
      STORAGE_WARN_BYTES = 8e5;
    }
  });

  // src/handlers/settings-handlers.ts
  async function getSavedApiChoice() {
    try {
      const saved = await figma.clientStorage.getAsync(TRANSLATION_API_STORAGE_KEY);
      if (isTranslationApiChoice(saved)) return saved;
    } catch (e) {
      console.error("[Settings] Error reading translation API choice:", e);
    }
    return DEFAULT_TRANSLATION_API;
  }
  async function computeSuggestedTargetLang(selectionInfo) {
    var _a;
    let targetLang = "en";
    let savedLang;
    try {
      savedLang = await figma.clientStorage.getAsync("lastTargetLanguage");
      if (savedLang) targetLang = savedLang;
    } catch (e) {
      console.error("[Settings] Error getting saved language:", e);
    }
    if (!savedLang && selectionInfo.mode === "single" && ((_a = selectionInfo.nodes[0]) == null ? void 0 : _a.langCode)) {
      const nodeLang = selectionInfo.nodes[0].langCode.toLowerCase();
      if (nodeLang === "ru") targetLang = "en";
      else if (nodeLang === "en") targetLang = "ru";
    }
    return targetLang;
  }
  async function deliverSelectionStateToUI() {
    const selectionInfo = await analyzeSelection(figma.currentPage.selection);
    const targetLang = await computeSuggestedTargetLang(selectionInfo);
    const apiChoice = await getSavedApiChoice();
    sendUIState(selectionInfo, targetLang, apiChoice);
  }
  async function getUseLiveRates() {
    try {
      const saved = await figma.clientStorage.getAsync(USE_LIVE_RATES_STORAGE_KEY);
      if (typeof saved === "boolean") return saved;
    } catch (e) {
      console.error("[Settings] Error reading useLiveRates:", e);
    }
    return true;
  }
  async function postAppSettingsToUI() {
    const useLiveRates = await getUseLiveRates();
    const storageBytes = await estimateDictionaryStorageBytes();
    figma.ui.postMessage({
      type: "appSettingsResponse",
      payload: {
        useLiveRates,
        storageBytes,
        storageWarn: storageBytes >= STORAGE_WARN_BYTES
      }
    });
  }
  async function postMyMemoryEmailToUI() {
    const email = await getMyMemoryEmail();
    figma.ui.postMessage({
      type: "myMemoryEmailResponse",
      payload: { email }
    });
  }
  async function handleSaveMyMemoryEmail(email) {
    if (typeof email !== "string") return;
    try {
      await saveMyMemoryEmail(email);
      await postMyMemoryEmailToUI();
      figma.notify("MyMemory contact email saved.");
    } catch (e) {
      console.error("[Settings] Error saving MyMemory email:", e);
    }
  }
  async function handleSaveUseLiveRates(value) {
    if (typeof value !== "boolean") return;
    try {
      await figma.clientStorage.setAsync(USE_LIVE_RATES_STORAGE_KEY, value);
    } catch (e) {
      console.error("[Settings] Error saving useLiveRates:", e);
    }
  }
  async function handleUiReady() {
    await deliverSelectionStateToUI();
    await postAzureCredentialsToUI();
    await postLibreCredentialsToUI();
    await postAppSettingsToUI();
    await postMyMemoryEmailToUI();
    try {
      const lastLang = await figma.clientStorage.getAsync("lastTargetLanguage");
      console.log("[Settings] uiReady, last language:", lastLang != null ? lastLang : "(none)");
    } catch (e) {
      console.error("[Settings] uiReady storage error:", e);
    }
  }
  async function postAzureCredentialsToUI() {
    const creds = await getAzureCredentials();
    figma.ui.postMessage({
      type: "azureCredentialsResponse",
      payload: {
        region: creds.region,
        keyMasked: maskAzureKey(creds.key),
        configured: Boolean(creds.key && creds.region)
      }
    });
  }
  async function handleSaveAzureCredentials(key, region) {
    if (typeof key !== "string" || typeof region !== "string") return;
    try {
      await saveAzureCredentials(key, region);
      await postAzureCredentialsToUI();
      figma.notify("Azure credentials saved.");
    } catch (e) {
      console.error("[Settings] Error saving Azure credentials:", e);
      figma.notify("Failed to save Azure credentials.", { error: true });
    }
  }
  async function handleGetAzureCredentials() {
    await postAzureCredentialsToUI();
  }
  async function postLibreCredentialsToUI() {
    const creds = await getLibreCredentials();
    figma.ui.postMessage({
      type: "libreCredentialsResponse",
      payload: {
        baseUrl: creds.baseUrl,
        keyMasked: maskLibreKey(creds.apiKey),
        configured: Boolean(creds.apiKey)
      }
    });
  }
  async function handleSaveLibreCredentials(apiKey, baseUrl) {
    if (typeof apiKey !== "string" || typeof baseUrl !== "string") return;
    try {
      await saveLibreCredentials(apiKey, baseUrl);
      await postLibreCredentialsToUI();
      figma.notify("LibreTranslate settings saved.");
    } catch (e) {
      console.error("[Settings] Error saving Libre credentials:", e);
      figma.notify("Failed to save LibreTranslate settings.", { error: true });
    }
  }
  async function handleGetLibreCredentials() {
    await postLibreCredentialsToUI();
  }
  async function handleSaveLastLanguage(payload) {
    if (typeof payload !== "string") return;
    try {
      await figma.clientStorage.setAsync("lastTargetLanguage", payload);
    } catch (e) {
      console.error("[Settings] Error saving last language:", e);
    }
  }
  async function handleSaveTranslationApi(apiChoice) {
    if (!isTranslationApiChoice(apiChoice)) return;
    try {
      await figma.clientStorage.setAsync(TRANSLATION_API_STORAGE_KEY, apiChoice);
      console.log("[Settings] Saved translation API:", apiChoice);
    } catch (e) {
      console.error("[Settings] Error saving translation API:", e);
    }
  }
  async function handleGetLastActiveLibraryId(key, requestId) {
    if (typeof key !== "string") {
      figma.ui.postMessage({
        type: "lastActiveLibraryIdResponse",
        value: null,
        error: "Missing key in request",
        requestId
      });
      return;
    }
    try {
      const lastId = await figma.clientStorage.getAsync(key);
      figma.ui.postMessage({
        type: "lastActiveLibraryIdResponse",
        value: lastId != null ? lastId : null,
        requestId
      });
    } catch (e) {
      figma.ui.postMessage({
        type: "lastActiveLibraryIdResponse",
        value: null,
        error: "Failed to read setting",
        requestId
      });
    }
  }
  async function handleSaveLastActiveLibraryId(key, value) {
    if (typeof key !== "string" || value === void 0) return;
    try {
      await figma.clientStorage.setAsync(key, value);
    } catch (e) {
      console.error("[Settings] Error saving clientStorage key:", key, e);
    }
  }
  function handleResizeUI(payload) {
    if (payload && typeof payload === "object" && typeof payload.width === "number" && typeof payload.height === "number") {
      const { width, height } = payload;
      try {
        figma.ui.resize(width, height);
      } catch (e) {
        console.error("[Settings] Error resizing UI:", e);
      }
    }
  }
  var USE_LIVE_RATES_STORAGE_KEY;
  var init_settings_handlers = __esm({
    "src/handlers/settings-handlers.ts"() {
      "use strict";
      init_selection_handler();
      init_messages();
      init_azure_credentials();
      init_libre_credentials();
      init_mymemory_storage();
      init_dictionary_storage();
      USE_LIVE_RATES_STORAGE_KEY = "useLiveRates";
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
    const now = Date.now();
    if (cachedFontsIndex && now - cachedFontsAt < FONTS_CACHE_TTL_MS) {
      return cachedFontsIndex;
    }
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
    cachedFontsIndex = { availableKeySet, familyToStyles };
    cachedFontsAt = Date.now();
    return cachedFontsIndex;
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
  var cachedFontsIndex, cachedFontsAt, FONTS_CACHE_TTL_MS;
  var init_figma_helpers = __esm({
    "src/figma-helpers.ts"() {
      "use strict";
      cachedFontsIndex = null;
      cachedFontsAt = 0;
      FONTS_CACHE_TTL_MS = 6e4;
    }
  });

  // src/translation/translation-cancel.ts
  function resetTranslationCancel() {
    cancelRequested = false;
    abortController = new AbortController();
  }
  function requestTranslationCancel() {
    cancelRequested = true;
    abortController == null ? void 0 : abortController.abort();
  }
  function getTranslationAbortSignal() {
    return abortController == null ? void 0 : abortController.signal;
  }
  function throwIfTranslationCancelled() {
    if (cancelRequested) {
      throw new TranslationCancelledError();
    }
  }
  var cancelRequested, abortController, TranslationCancelledError;
  var init_translation_cancel = __esm({
    "src/translation/translation-cancel.ts"() {
      "use strict";
      cancelRequested = false;
      abortController = null;
      TranslationCancelledError = class extends Error {
        constructor() {
          super("Translation cancelled.");
          this.name = "TranslationCancelledError";
        }
      };
    }
  });

  // src/utils/fetch-with-retry.ts
  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
  function isAbortError(error) {
    return error instanceof DOMException && error.name === "AbortError";
  }
  async function fetchWithRetry(input, init, options = {}) {
    var _a, _b, _c, _d;
    const maxAttempts = (_a = options.maxAttempts) != null ? _a : 3;
    const baseDelayMs = (_b = options.baseDelayMs) != null ? _b : 400;
    const retryStatuses = (_c = options.retryStatuses) != null ? _c : [429, 502, 503, 504];
    const signal = (_d = options.signal) != null ? _d : init == null ? void 0 : init.signal;
    let lastError;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      if (signal == null ? void 0 : signal.aborted) {
        throw new TranslationCancelledError();
      }
      try {
        const response = await fetch(input, __spreadProps(__spreadValues({}, init), { signal }));
        if (retryStatuses.includes(response.status) && attempt < maxAttempts) {
          await sleep(baseDelayMs * attempt);
          continue;
        }
        return response;
      } catch (error) {
        if (isAbortError(error) || (signal == null ? void 0 : signal.aborted)) {
          throw new TranslationCancelledError();
        }
        lastError = error;
        if (attempt < maxAttempts) {
          await sleep(baseDelayMs * attempt);
        }
      }
    }
    throw lastError instanceof Error ? lastError : new Error(String(lastError));
  }
  var init_fetch_with_retry = __esm({
    "src/utils/fetch-with-retry.ts"() {
      "use strict";
      init_translation_cancel();
    }
  });

  // src/translation/clients/google-translate-client.ts
  async function translateText(text, targetLang, signal) {
    if (!text.trim()) {
      return text;
    }
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${targetLang}&dt=t&q=${encodeURIComponent(text)}`;
    try {
      const response = await fetchWithRetry(url, void 0, { signal });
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
        return data[0].map((segment) => segment[0]).join("");
      }
      console.error("Unexpected response structure from Google Translate API:", data);
      throw new Error("Could not parse translation response.");
    } catch (error) {
      if (error instanceof TranslationCancelledError) throw error;
      console.error("Google Translate API request failed:", error);
      throw new Error(
        `Translation failed: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }
  var init_google_translate_client = __esm({
    "src/translation/clients/google-translate-client.ts"() {
      "use strict";
      init_translation_cancel();
      init_fetch_with_retry();
    }
  });

  // src/config/languages.ts
  function toAzureLanguageCode(code) {
    if (code === "zh-CN") return "zh-Hans";
    if (code === "auto") return "";
    return code;
  }
  function toLibreLanguageCode(code) {
    if (code === "zh-CN") return "zh";
    if (code === "auto") return "auto";
    return code;
  }
  var init_languages = __esm({
    "src/config/languages.ts"() {
      "use strict";
    }
  });

  // src/utils/format-error.ts
  function formatErrorDetail(value) {
    if (value == null) return "";
    if (typeof value === "string") return value;
    if (typeof value === "number" || typeof value === "boolean") return String(value);
    if (value instanceof Error) return value.message;
    if (Array.isArray(value)) {
      return value.map(formatErrorDetail).filter(Boolean).join("; ");
    }
    if (typeof value === "object") {
      const obj = value;
      if (typeof obj.message === "string" && obj.message.trim()) return obj.message;
      if (typeof obj.error === "string" && obj.error.trim()) return obj.error;
      if (obj.error != null) return formatErrorDetail(obj.error);
      if (typeof obj.detail === "string") return obj.detail;
      try {
        const json = JSON.stringify(value);
        if (json && json !== "{}") return json;
      } catch (e) {
      }
    }
    return String(value);
  }
  var init_format_error = __esm({
    "src/utils/format-error.ts"() {
      "use strict";
    }
  });

  // src/translation/clients/libre-translate-client.ts
  async function translateTextLibre(text, targetLang, sourceLang = "auto", signal) {
    var _a;
    if (!text.trim()) {
      return text;
    }
    const { apiKey, baseUrl } = await getLibreCredentials();
    const libreTranslateUrl = `${baseUrl || DEFAULT_LIBRE_BASE_URL}/translate`;
    const libreTarget = toLibreLanguageCode(targetLang);
    const libreSource = toLibreLanguageCode(sourceLang) || "auto";
    const body = {
      q: text,
      source: libreSource,
      target: libreTarget,
      format: "text"
    };
    if (apiKey.trim()) {
      body.api_key = apiKey.trim();
    }
    try {
      const response = await fetchWithRetry(
        libreTranslateUrl,
        {
          method: "POST",
          body: JSON.stringify(body),
          headers: { "Content-Type": "application/json" }
        },
        { retryStatuses: [429, 502, 503, 504], maxAttempts: 3, baseDelayMs: 600, signal }
      );
      if (!response.ok) {
        let detail = response.statusText;
        try {
          const errorData = await response.json();
          detail = formatErrorDetail((_a = errorData == null ? void 0 : errorData.error) != null ? _a : errorData) || detail;
        } catch (e) {
          try {
            const textBody = await response.text();
            if (textBody) detail = textBody.slice(0, 300);
          } catch (e2) {
          }
        }
        if (response.status === 400 && /api key/i.test(detail)) {
          throw new Error(
            `${detail} Get a free key at https://portal.libretranslate.com or use a self-hosted LibreTranslate URL.`
          );
        }
        if (response.status === 429) {
          throw new Error(
            `Rate limit exceeded (429). ${detail} Try Azure/Google or add a LibreTranslate API key.`
          );
        }
        throw new Error(`LibreTranslate HTTP ${response.status}: ${detail}`);
      }
      const data = await response.json();
      if (data && typeof data.translatedText === "string") {
        return data.translatedText;
      }
      console.error("Unexpected response structure from LibreTranslate API:", data);
      throw new Error("Could not parse LibreTranslate response.");
    } catch (error) {
      if (error instanceof TranslationCancelledError) throw error;
      console.error("LibreTranslate API request failed:", error);
      const detailMessage = formatErrorDetail(error);
      throw new Error(`Translation failed (LibreTranslate): ${detailMessage}`);
    }
  }
  var init_libre_translate_client = __esm({
    "src/translation/clients/libre-translate-client.ts"() {
      "use strict";
      init_translation_cancel();
      init_libre_credentials();
      init_libre_storage();
      init_languages();
      init_format_error();
      init_fetch_with_retry();
    }
  });

  // src/translation/clients/my-memory-client.ts
  async function translateTextMyMemory(text, targetLang, sourceLang = "auto", signal) {
    var _a;
    if (!text.trim()) {
      return text;
    }
    const langPair = `${sourceLang}|${targetLang}`;
    let apiUrl = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${langPair}`;
    const email = await getMyMemoryEmail();
    if (email) {
      apiUrl += `&de=${encodeURIComponent(email)}`;
    }
    try {
      const response = await fetchWithRetry(apiUrl, void 0, { signal });
      if (!response.ok) {
        throw new Error(`MyMemory API HTTP error ${response.status}: ${response.statusText}`);
      }
      const data = await response.json();
      if ((_a = data == null ? void 0 : data.responseData) == null ? void 0 : _a.translatedText) {
        if (data.responseStatus && data.responseStatus !== 200) {
          throw new Error(
            `MyMemory API error: ${data.responseDetails || `Status ${data.responseStatus}`}`
          );
        }
        const match = typeof data.responseData.match === "number" ? data.responseData.match : 1;
        if (match < MIN_MATCH_QUALITY) {
          throw new Error(
            `MyMemory low confidence (${Math.round(match * 100)}%). Try another API or set contact email for higher limits.`
          );
        }
        return data.responseData.translatedText;
      }
      if ((data == null ? void 0 : data.responseStatus) && data.responseStatus !== 200) {
        throw new Error(
          `MyMemory API error: ${data.responseDetails || `Status ${data.responseStatus}`}`
        );
      }
      console.error("Unexpected response structure from MyMemory API:", data);
      throw new Error("Could not parse MyMemory response or find translatedText.");
    } catch (error) {
      if (error instanceof TranslationCancelledError) throw error;
      console.error("MyMemory API request failed:", error);
      throw new Error(
        `Translation failed (MyMemory): ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }
  var MIN_MATCH_QUALITY;
  var init_my_memory_client = __esm({
    "src/translation/clients/my-memory-client.ts"() {
      "use strict";
      init_mymemory_storage();
      init_translation_cancel();
      init_fetch_with_retry();
      MIN_MATCH_QUALITY = 0.5;
    }
  });

  // src/translation/clients/azure-translate-client.ts
  async function translateTextAzure(text, targetLang, sourceLang, subscriptionKey, region, signal) {
    var _a, _b, _c, _d;
    if (!text.trim()) return text;
    if (!subscriptionKey.trim() || !region.trim()) {
      throw new Error("Azure API key and region are required. Configure them in the plugin UI.");
    }
    const azureTarget = toAzureLanguageCode(targetLang);
    const azureSource = toAzureLanguageCode(sourceLang);
    const params = new URLSearchParams({ "api-version": "3.0", to: azureTarget });
    if (azureSource) params.set("from", azureSource);
    const url = `${AZURE_TRANSLATE_URL}?${params.toString()}`;
    try {
      const response = await fetchWithRetry(
        url,
        {
          method: "POST",
          headers: {
            "Ocp-Apim-Subscription-Key": subscriptionKey,
            "Ocp-Apim-Subscription-Region": region,
            "Content-Type": "application/json"
          },
          body: JSON.stringify([{ Text: text }])
        },
        { signal }
      );
      if (!response.ok) {
        let detail = `HTTP error ${response.status}`;
        try {
          const errBody = await response.json();
          if ((_a = errBody == null ? void 0 : errBody.error) == null ? void 0 : _a.message) detail = errBody.error.message;
        } catch (e) {
        }
        throw new Error(detail);
      }
      const data = await response.json();
      const translated = (_d = (_c = (_b = data == null ? void 0 : data[0]) == null ? void 0 : _b.translations) == null ? void 0 : _c[0]) == null ? void 0 : _d.text;
      if (typeof translated !== "string") {
        throw new Error("Could not parse Azure Translator response.");
      }
      return translated;
    } catch (error) {
      if (error instanceof TranslationCancelledError) throw error;
      throw error;
    }
  }
  var AZURE_TRANSLATE_URL;
  var init_azure_translate_client = __esm({
    "src/translation/clients/azure-translate-client.ts"() {
      "use strict";
      init_translation_cancel();
      init_fetch_with_retry();
      init_languages();
      AZURE_TRANSLATE_URL = "https://api.cognitive.microsofttranslator.com/translate";
    }
  });

  // src/utils/api-queue.ts
  var ApiQueue, translationApiQueue;
  var init_api_queue = __esm({
    "src/utils/api-queue.ts"() {
      "use strict";
      ApiQueue = class {
        constructor(minGapMs = 120) {
          this.minGapMs = minGapMs;
          this.lastStartMs = 0;
          this.chain = Promise.resolve();
        }
        enqueue(task) {
          const run = async () => {
            const now = Date.now();
            const waitMs = Math.max(0, this.minGapMs - (now - this.lastStartMs));
            if (waitMs > 0) {
              await new Promise((resolve) => setTimeout(resolve, waitMs));
            }
            this.lastStartMs = Date.now();
            return task();
          };
          const result = this.chain.then(run, run);
          this.chain = result.then(
            () => void 0,
            () => void 0
          );
          return result;
        }
      };
      translationApiQueue = new ApiQueue(120);
    }
  });

  // src/translation/translation-api.ts
  async function callTranslateAPI(text, targetLang, sourceLang = "auto", apiChoice = DEFAULT_TRANSLATION_API) {
    const signal = getTranslationAbortSignal();
    return translationApiQueue.enqueue(async () => {
      switch (apiChoice) {
        case "azure": {
          console.log(`  [API] Azure Translator (source: ${sourceLang})`);
          const creds = await getAzureCredentials();
          return translateTextAzure(
            text,
            targetLang,
            sourceLang,
            creds.key,
            creds.region,
            signal
          );
        }
        case "libre":
          console.log(`  [API] LibreTranslate (source: ${sourceLang})`);
          return translateTextLibre(text, targetLang, sourceLang, signal);
        case "mymemory":
          console.log(`  [API] MyMemory (source: ${sourceLang})`);
          return translateTextMyMemory(text, targetLang, sourceLang, signal);
        case "google":
        default:
          console.log(`  [API] Google Translate`);
          return translateText(text, targetLang, signal);
      }
    });
  }
  var DEV_API_CHOICE;
  var init_translation_api = __esm({
    "src/translation/translation-api.ts"() {
      "use strict";
      init_google_translate_client();
      init_libre_translate_client();
      init_my_memory_client();
      init_azure_translate_client();
      init_messages();
      init_azure_credentials();
      init_translation_cancel();
      init_api_queue();
      DEV_API_CHOICE = DEFAULT_TRANSLATION_API;
    }
  });

  // src/style-restorer.ts
  async function restoreStylesForSegments(node, originalSegments, settledResults, fallbackMap = {}) {
    if (originalSegments.length > 0) {
      const firstSegmentFill = originalSegments[0].fills;
      if (firstSegmentFill && typeof firstSegmentFill !== "symbol") {
        try {
          await node.setRangeFills(0, node.characters.length, firstSegmentFill);
        } catch (preFillError) {
          const msg = preFillError instanceof Error ? preFillError.message : String(preFillError);
          console.error(`[restoreStyles] Error pre-applying fill:`, msg);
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
        console.warn(
          `[restoreStyles] Segment ${i} translation failed or was skipped, using original length ${translatedSegmentLength}`
        );
      }
      const start = currentPosition;
      const end = currentPosition + translatedSegmentLength;
      if (start === end) {
        continue;
      }
      try {
        let fontToApply = originalSegment.fontName;
        if (typeof originalSegment.fontName !== "symbol") {
          const desired = originalSegment.fontName;
          const desiredKey = `${desired.family}__${desired.style}`;
          const fb = fallbackMap[desiredKey];
          if (fb) fontToApply = fb;
        }
        await node.setRangeFontName(start, end, fontToApply);
        if (originalSegment.fontSize)
          await node.setRangeFontSize(start, end, originalSegment.fontSize);
        if (i > 0 && originalSegment.fills) {
          if (typeof originalSegment.fills !== "symbol") {
            await node.setRangeFills(start, end, originalSegment.fills);
          } else {
            console.warn(`[restoreStyles] Skipping mixed fills for segment ${i}`);
          }
        }
        if (originalSegment.letterSpacing)
          await node.setRangeLetterSpacing(start, end, originalSegment.letterSpacing);
        if (originalSegment.lineHeight)
          await node.setRangeLineHeight(start, end, originalSegment.lineHeight);
        if (originalSegment.textCase)
          await node.setRangeTextCase(start, end, originalSegment.textCase);
        if (originalSegment.textDecoration)
          await node.setRangeTextDecoration(start, end, originalSegment.textDecoration);
        if (originalSegment.hyperlink)
          await node.setRangeHyperlink(start, end, originalSegment.hyperlink);
        if (originalSegment.listOptions)
          await node.setRangeListOptions(start, end, originalSegment.listOptions);
        if (originalSegment.indentation)
          await node.setRangeIndentation(start, end, originalSegment.indentation);
        if (originalSegment.paragraphIndent)
          await node.setRangeParagraphIndent(start, end, originalSegment.paragraphIndent);
        if (originalSegment.paragraphSpacing)
          await node.setRangeParagraphSpacing(start, end, originalSegment.paragraphSpacing);
      } catch (styleError) {
        const msg = styleError instanceof Error ? styleError.message : String(styleError);
        console.error(
          `[restoreStyles] Error applying style for segment ${i} [${start}, ${end}]:`,
          msg
        );
      }
      currentPosition = end;
    }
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
      console.log(
        `  [Heuristic 1] Case/space mismatch detected. Using original: '${originalSegmentText}'`
      );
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
    console.log(
      `  [Heuristic 2] Potential proper nouns in '${originalText}':`,
      Array.from(potentialProperNouns)
    );
    let correctedText = translatedText;
    potentialProperNouns.forEach((origWord) => {
      const lowerOrigWord = origWord.toLowerCase();
      const escapedLowerOrigWord = lowerOrigWord.replace(/[-\/\\^$*+?.()|[\]{}]/g, "\\$&");
      const searchRegex = new RegExp(`\\b${escapedLowerOrigWord}\\b`, "gi");
      let replaced = false;
      correctedText = correctedText.replace(searchRegex, (foundMatch) => {
        if (foundMatch.toLowerCase() === lowerOrigWord) {
          console.log(
            `  [Heuristic 2] Restoring case: Replacing '${foundMatch}' with '${origWord}'`
          );
          replaced = true;
          return origWord;
        }
        return foundMatch;
      });
      if (!replaced) {
        console.log(
          `  [Heuristic 2] Word '${lowerOrigWord}' not found as whole word in '${correctedText}', skipping replacement for '${origWord}'.`
        );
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
        case "ro":
        case "rum":
          targetCurrencyCode = "RON";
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
        ro: "ro-RO",
        kk: "kk-KZ"
      };
      const locale = localeByLang[targetLangNorm] || "en-US";
      let formatted;
      try {
        if (typeof Intl !== "undefined" && Intl.NumberFormat) {
          const formatter = new Intl.NumberFormat(locale, {
            style: "currency",
            currency: targetCurrencyCode,
            maximumFractionDigits: 0
          });
          formatted = formatter.format(Math.round(amountInTarget));
        } else {
          throw new Error("Intl not available");
        }
      } catch (e) {
        const rounded = Math.round(amountInTarget);
        const formattedNumber = rounded.toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");
        const symbolMap = {
          USD: "$",
          EUR: "\u20AC",
          GBP: "\xA3",
          RUB: "\u20BD",
          KZT: "\u20B8",
          RON: "lei"
        };
        const symbol = symbolMap[targetCurrencyCode] || targetCurrencyCode;
        if (targetCurrencyCode === "USD" || targetCurrencyCode === "EUR" || targetCurrencyCode === "GBP") {
          formatted = `${symbol}${formattedNumber}`;
        } else {
          formatted = `${formattedNumber} ${symbol}`;
        }
      }
      console.log(
        `  [Currency] Converted ${amount} ${sourceCurrency.toUpperCase()} -> ${formatted} for lang ${targetLang}`
      );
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

  // src/config/library-save-target.ts
  function isLibrarySaveEnabled(libraryId) {
    return typeof libraryId === "string" && libraryId.length > 0 && libraryId !== NO_LIBRARY_SAVE_ID;
  }
  var NO_LIBRARY_SAVE_ID;
  var init_library_save_target = __esm({
    "src/config/library-save-target.ts"() {
      "use strict";
      NO_LIBRARY_SAVE_ID = "__no_save__";
    }
  });

  // src/translation/translate-segments.ts
  async function shouldConvertCurrencies() {
    try {
      const flag = await figma.clientStorage.getAsync("useLiveRates");
      return flag !== false;
    } catch (e) {
      return true;
    }
  }
  async function translateTextNodeSegments(node, options, fallbackMap) {
    var _a;
    const { targetLang, sourceLangForAPI, targetLibraryId, apiChoice, logPrefix = "" } = options;
    const result = { translated: 0, skipped: 0, errors: [] };
    const segments = node.getStyledTextSegments([...TEXT_SEGMENT_FIELDS]);
    let segmentErrors = [];
    let skippedSegments = 0;
    const originalFullText = node.characters;
    const saveToLibrary = isLibrarySaveEnabled(targetLibraryId);
    const libraryIdForLookup = saveToLibrary ? targetLibraryId : null;
    const segmentResults = [];
    for (let segmentIndex = 0; segmentIndex < segments.length; segmentIndex++) {
      throwIfTranslationCancelled();
      const segment = segments[segmentIndex];
      const originalSegmentText = segment.characters;
      const leadingSpaceMatch = originalSegmentText.match(/^( +)/);
      const trailingSpaceMatch = originalSegmentText.match(/( +)$/);
      const leadingSpace = leadingSpaceMatch ? leadingSpaceMatch[1] : "";
      const trailingSpace = trailingSpaceMatch ? trailingSpaceMatch[1] : "";
      const textToTranslate = originalSegmentText.trim();
      if (!textToTranslate) {
        segmentResults.push({ index: segmentIndex, text: originalSegmentText, skipped: true });
        continue;
      }
      try {
        let translated;
        let finalText = null;
        let foundConcept = null;
        if (saveToLibrary && libraryIdForLookup) {
          foundConcept = sourceLangForAPI !== "auto" ? await findConceptByText(
            libraryIdForLookup,
            sourceLangForAPI,
            textToTranslate
          ) : await findConceptByTextInAnyLanguage(
            libraryIdForLookup,
            textToTranslate
          );
        }
        const translationFromDictionary = foundConcept == null ? void 0 : foundConcept.translations[targetLang];
        if (translationFromDictionary !== void 0 && translationFromDictionary !== null) {
          translated = translationFromDictionary;
          finalText = leadingSpace + translated + trailingSpace;
        } else {
          translated = await callTranslateAPI(
            textToTranslate,
            targetLang,
            sourceLangForAPI,
            apiChoice
          );
          finalText = restoreCaseIfOnlyCaseOrSpaceChanged(originalSegmentText, translated);
          if (finalText === null) {
            finalText = leadingSpace + translated + trailingSpace;
          }
          if (finalText !== null) {
            finalText = restoreCapitalization(originalSegmentText, finalText);
          }
          if (await shouldConvertCurrencies()) {
            const base = finalText !== null ? finalText : translated;
            const converted = await convertCurrenciesInText(base, targetLang);
            if (converted !== null) {
              finalText = converted;
            }
          }
          if (saveToLibrary && libraryIdForLookup && finalText !== null) {
            await saveSegmentTranslationToDictionary(
              libraryIdForLookup,
              textToTranslate,
              sourceLangForAPI,
              targetLang,
              finalText
            );
          }
        }
        segmentResults.push({
          index: segmentIndex,
          text: finalText !== null ? finalText : originalSegmentText,
          skipped: false
        });
      } catch (segmentError) {
        if (segmentError instanceof TranslationCancelledError) {
          throw segmentError;
        }
        const segmentErrorMessage = segmentError instanceof Error ? segmentError.message : String(segmentError);
        console.error(`${logPrefix} Segment ${segmentIndex} error:`, segmentErrorMessage);
        segmentErrors.push(`Seg ${segmentIndex}: ${segmentErrorMessage}`);
        segmentResults.push({ index: segmentIndex, text: originalSegmentText, skipped: true });
      }
    }
    const resultsForRestorer = segmentResults.map((r) => ({ status: "fulfilled", value: r }));
    const finalTranslatedTextParts = [];
    for (let k = 0; k < segments.length; k++) {
      const originalSegment = segments[k];
      const segmentResult = segmentResults[k];
      const segmentTextToAppend = (_a = segmentResult == null ? void 0 : segmentResult.text) != null ? _a : originalSegment.characters;
      if (segmentResult == null ? void 0 : segmentResult.skipped) skippedSegments++;
      finalTranslatedTextParts.push(segmentTextToAppend);
      if (k < segments.length - 1) {
        const gapStart = originalSegment.end;
        const gapEnd = segments[k + 1].start;
        if (gapStart < gapEnd) {
          finalTranslatedTextParts.push(originalFullText.substring(gapStart, gapEnd));
        }
      }
    }
    const fullTranslatedText = finalTranslatedTextParts.join("");
    if (segmentErrors.length > 0) {
      result.errors.push(`${node.name.substring(0, 15)}: ${segmentErrors.join("; ")}`);
    }
    if (skippedSegments === segments.length && segments.length > 0) {
      result.skipped++;
    } else {
      node.characters = fullTranslatedText;
      if (node.characters.length > 0) {
        try {
          await restoreStylesForSegments(
            node,
            segments,
            resultsForRestorer,
            fallbackMap
          );
          result.translated++;
        } catch (restoreError) {
          const msg = restoreError instanceof Error ? restoreError.message : String(restoreError);
          result.errors.push(`Style restore error for ${node.name.substring(0, 15)}: ${msg}`);
        }
      } else if (segments.length > 0) {
        result.skipped++;
      }
    }
    return result;
  }
  var TEXT_SEGMENT_FIELDS;
  var init_translate_segments = __esm({
    "src/translation/translate-segments.ts"() {
      "use strict";
      init_style_restorer();
      init_heuristics();
      init_dictionary_storage();
      init_translation_api();
      init_library_save_target();
      init_translation_cancel();
      TEXT_SEGMENT_FIELDS = [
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
      ];
    }
  });

  // src/plugin-messages.ts
  function postTranslationError(message) {
    figma.ui.postMessage({ type: "translationError", payload: message });
  }
  function postTranslationComplete() {
    figma.ui.postMessage({ type: "translationComplete" });
  }
  function postProgressUpdate(processed, total) {
    figma.ui.postMessage({ type: "progressUpdate", payload: { processed, total } });
  }
  function postMultiProgressUpdate(mainProcessed, mainTotal, currentNodeName) {
    figma.ui.postMessage({
      type: "multiProgressUpdate",
      payload: { mainProcessed, mainTotal, currentNodeName }
    });
  }
  function postDictionaryError(message, requestId) {
    figma.ui.postMessage(__spreadValues({
      type: "dictionaryError",
      payload: message
    }, requestId !== void 0 ? { requestId } : {}));
  }
  var init_plugin_messages = __esm({
    "src/plugin-messages.ts"() {
      "use strict";
    }
  });

  // src/translation/translation-run-helpers.ts
  function resolveRootNode(nodeInfo) {
    const baseNode = figma.getNodeById(nodeInfo.id);
    if (!baseNode) return null;
    if (baseNode.type === "TEXT") return baseNode;
    if ("children" in baseNode) return baseNode;
    return null;
  }
  function getTextNodesForRoot(root) {
    if (root.type === "TEXT") return [root];
    return findAllTextNodes([root]);
  }
  async function preloadFallbackMapForNodes(textNodes) {
    const uniqueFonts = collectUniqueFontsFromNodes(textNodes);
    if (uniqueFonts.length === 0) return {};
    const preload = await preloadFonts(uniqueFonts);
    return preload.fallbackMap || {};
  }
  async function processTextNodes(textNodes, segmentOptions, fallbackMap, onProgress) {
    let translated = 0;
    let skipped = 0;
    const errors = [];
    const total = textNodes.length;
    for (let i = 0; i < textNodes.length; i++) {
      throwIfTranslationCancelled();
      onProgress == null ? void 0 : onProgress(i, total);
      const node = textNodes[i];
      try {
        const nodeResult = await translateTextNodeSegments(node, segmentOptions, fallbackMap);
        translated += nodeResult.translated;
        skipped += nodeResult.skipped;
        errors.push(...nodeResult.errors);
      } catch (error) {
        if (error instanceof TranslationCancelledError) throw error;
        const msg = error instanceof Error ? error.message : String(error);
        errors.push(`Error processing node ${node.name.substring(0, 20)}: ${msg}`);
        skipped++;
        if (msg.includes("HTTP error 429")) {
          errors.push("Rate limit likely exceeded. Stopping.");
          break;
        }
      }
    }
    onProgress == null ? void 0 : onProgress(total, total);
    return { translated, skipped, errors };
  }
  function finalizeSingleTranslation(translated, skipped, errors) {
    let notifyMessage = "";
    let notifyOptions = {};
    if (translated > 0) {
      notifyMessage = `Translated ${translated} layer(s).`;
      if (skipped > 0) notifyMessage += ` Skipped ${skipped}.`;
    } else if (skipped > 0) {
      notifyMessage = `Skipped ${skipped} layer(s). ${errors.length > 0 ? errors[0] : "Check console."}`;
      notifyOptions = { error: true };
    } else {
      notifyMessage = "No translatable text found in the selection.";
    }
    figma.notify(notifyMessage, notifyOptions);
    if (errors.length > 0) {
      postTranslationError(errors.join("\n"));
    } else {
      postTranslationComplete();
    }
  }
  function finalizeMultiOrBatchTranslation(translated, skipped, errors, successLabel, errorJoiner = "\n-----\n") {
    let notifyMessage = "";
    let notifyOptions = {};
    if (translated > 0) {
      notifyMessage = successLabel;
      if (skipped > 0) notifyMessage += ` Skipped ${skipped}.`;
    } else if (skipped > 0) {
      notifyMessage = `Skipped ${skipped} layer(s). ${errors.length > 0 ? "Errors occurred." : "Check console."}`;
      notifyOptions = { error: true };
    } else {
      notifyMessage = "No translatable text found in the selection.";
    }
    figma.notify(notifyMessage, notifyOptions);
    if (errors.length > 0) {
      postTranslationError(errors.join(errorJoiner));
    } else {
      postTranslationComplete();
    }
  }
  function handleTranslationCancelled() {
    figma.notify("Translation cancelled.");
    postTranslationComplete();
  }
  var init_translation_run_helpers = __esm({
    "src/translation/translation-run-helpers.ts"() {
      "use strict";
      init_figma_helpers();
      init_translate_segments();
      init_plugin_messages();
      init_translation_cancel();
    }
  });

  // src/translation/translation-manager.ts
  async function startSingleTranslation(nodeInfo, targetLang, sourceLangForAPI = "auto", targetLibraryId = null, apiChoice = DEV_API_CHOICE) {
    resetTranslationCancel();
    const mainNode = resolveRootNode(nodeInfo);
    if (!mainNode) {
      figma.notify(`Error: Could not find node ${nodeInfo.name}`, { error: true });
      postTranslationError(`Node ${nodeInfo.name} not found.`);
      return;
    }
    try {
      const textNodes = mainNode.type === "TEXT" ? [mainNode] : findAllTextNodes([mainNode]);
      if (textNodes.length === 0) {
        figma.notify("No text layers found in the selection.");
        postTranslationComplete();
        return;
      }
      postProgressUpdate(0, textNodes.length);
      const fallbackMap = await preloadFallbackMapForNodes(textNodes);
      const result = await processTextNodes(
        textNodes,
        { targetLang, sourceLangForAPI, targetLibraryId, apiChoice },
        fallbackMap,
        (i, total) => postProgressUpdate(i, total)
      );
      finalizeSingleTranslation(result.translated, result.skipped, result.errors);
    } catch (error) {
      if (error instanceof TranslationCancelledError) {
        handleTranslationCancelled();
        return;
      }
      const errorMsg = `Translation failed: ${error instanceof Error ? error.message : "Unknown error"}`;
      figma.notify(errorMsg, { error: true });
      postTranslationError(errorMsg);
    }
  }
  async function startMultiTranslation(nodes, sourceLangForAPI = "auto", targetLibraryId = null, apiChoice = DEV_API_CHOICE) {
    resetTranslationCancel();
    const validMainNodes = [];
    const overallErrors = [];
    let overallSkipped = 0;
    for (const nodeInfo of nodes) {
      const root = resolveRootNode(nodeInfo);
      if (!root || !nodeInfo.langCode) {
        overallSkipped++;
        overallErrors.push(
          `Skipping invalid node: ${nodeInfo.name} (not found, cannot contain text, or missing /XX/)`
        );
        continue;
      }
      validMainNodes.push({ info: nodeInfo, root });
    }
    if (validMainNodes.length === 0) {
      figma.notify(
        "No valid nodes found for multi-translation (check names for /XX/ target language).",
        { error: true }
      );
      postTranslationComplete();
      return;
    }
    try {
      const allTextNodesFlat = validMainNodes.flatMap(({ root }) => getTextNodesForRoot(root));
      if (allTextNodesFlat.length === 0) {
        figma.notify("No text layers found within the valid selection.");
        postTranslationComplete();
        return;
      }
      const globalFallbackMap = await preloadFallbackMapForNodes(allTextNodesFlat);
      let overallTranslated = 0;
      const totalMainNodes = validMainNodes.length;
      let processedMainNodes = 0;
      postMultiProgressUpdate(0, totalMainNodes);
      for (const { info, root } of validMainNodes) {
        throwIfTranslationCancelled();
        processedMainNodes++;
        const targetLang = info.langCode;
        postMultiProgressUpdate(processedMainNodes - 1, totalMainNodes, info.name);
        const textNodes = getTextNodesForRoot(root);
        const itemResult = await processTextNodes(
          textNodes,
          {
            targetLang,
            sourceLangForAPI,
            targetLibraryId,
            apiChoice,
            logPrefix: "[Multi]"
          },
          globalFallbackMap
        );
        overallTranslated += itemResult.translated;
        overallSkipped += itemResult.skipped;
        if (itemResult.errors.length > 0) {
          overallErrors.push(
            `Item ${root.name.substring(0, 15)}: ${itemResult.errors.join("\n  ")}`
          );
        }
        postMultiProgressUpdate(processedMainNodes, totalMainNodes);
      }
      finalizeMultiOrBatchTranslation(
        overallTranslated,
        overallSkipped,
        overallErrors,
        `Multi-translated ${overallTranslated} sub-layer(s) across ${processedMainNodes} item(s).`
      );
    } catch (error) {
      if (error instanceof TranslationCancelledError) {
        handleTranslationCancelled();
        return;
      }
      const errorMsg = `Multi-translation failed: ${error instanceof Error ? error.message : "Unknown error"}`;
      figma.notify(errorMsg, { error: true });
      postTranslationError(errorMsg);
    }
  }
  async function startBatchTranslation(nodes, targetLang, sourceLangForAPI = "auto", targetLibraryId = null, apiChoice = DEV_API_CHOICE) {
    resetTranslationCancel();
    const validRoots = [];
    const overallErrors = [];
    let overallSkipped = 0;
    for (const nodeInfo of nodes) {
      const root = resolveRootNode(nodeInfo);
      if (!root) {
        overallSkipped++;
        overallErrors.push(`Skipping ${nodeInfo.name}: not found or not translatable.`);
        continue;
      }
      validRoots.push({ info: nodeInfo, root });
    }
    if (validRoots.length === 0) {
      figma.notify("No translatable layers in selection.", { error: true });
      postTranslationComplete();
      return;
    }
    try {
      const allTextNodesFlat = validRoots.flatMap(({ root }) => getTextNodesForRoot(root));
      if (allTextNodesFlat.length === 0) {
        figma.notify("No text layers found in selection.");
        postTranslationComplete();
        return;
      }
      const globalFallbackMap = await preloadFallbackMapForNodes(allTextNodesFlat);
      const segmentOptions = {
        targetLang,
        sourceLangForAPI,
        targetLibraryId,
        apiChoice,
        logPrefix: "[Batch]"
      };
      let overallTranslated = 0;
      const totalMainNodes = validRoots.length;
      let processedMainNodes = 0;
      postMultiProgressUpdate(0, totalMainNodes);
      for (const { info, root } of validRoots) {
        throwIfTranslationCancelled();
        processedMainNodes++;
        postMultiProgressUpdate(processedMainNodes - 1, totalMainNodes, info.name);
        const itemResult = await processTextNodes(
          getTextNodesForRoot(root),
          segmentOptions,
          globalFallbackMap
        );
        overallTranslated += itemResult.translated;
        overallSkipped += itemResult.skipped;
        if (itemResult.errors.length > 0) {
          overallErrors.push(`${info.name.substring(0, 15)}: ${itemResult.errors.join("; ")}`);
        }
        postMultiProgressUpdate(processedMainNodes, totalMainNodes);
      }
      finalizeMultiOrBatchTranslation(
        overallTranslated,
        overallSkipped,
        overallErrors,
        `Translated ${overallTranslated} text layer(s) in ${validRoots.length} item(s).`,
        "\n"
      );
    } catch (error) {
      if (error instanceof TranslationCancelledError) {
        handleTranslationCancelled();
        return;
      }
      const errorMsg = `Batch translation failed: ${error instanceof Error ? error.message : "Unknown error"}`;
      figma.notify(errorMsg, { error: true });
      postTranslationError(errorMsg);
    }
  }
  var init_translation_manager = __esm({
    "src/translation/translation-manager.ts"() {
      "use strict";
      init_figma_helpers();
      init_translation_api();
      init_translation_cancel();
      init_translation_run_helpers();
      init_plugin_messages();
    }
  });

  // src/handlers/translation-handlers.ts
  async function persistUseLiveRates(flag) {
    try {
      await figma.clientStorage.setAsync("useLiveRates", !!flag);
    } catch (e) {
      console.error("[Translation] Failed to persist useLiveRates:", e);
    }
  }
  async function resolveApiChoice(explicit) {
    if (isTranslationApiChoice(explicit)) return explicit;
    return getSavedApiChoice();
  }
  async function handleTranslateSingle(payload) {
    if (!payload || typeof payload !== "object") {
      figma.notify("Internal error: Invalid data for single translation.", { error: true });
      return;
    }
    const p = payload;
    if (!p.nodeInfo || !p.targetLang) {
      figma.notify("Internal error: Invalid data for single translation.", { error: true });
      return;
    }
    await persistUseLiveRates(p.useLiveRates);
    const apiChoice = await resolveApiChoice(p.apiChoice);
    await startSingleTranslation(
      p.nodeInfo,
      p.targetLang,
      p.sourceLang || "auto",
      p.targetLibraryId || null,
      apiChoice
    );
  }
  async function handleTranslateMulti(payload) {
    if (!payload || typeof payload !== "object" || !Array.isArray(payload.nodes)) {
      figma.notify("Internal error: Invalid data for multi translation.", { error: true });
      return;
    }
    const p = payload;
    await persistUseLiveRates(p.useLiveRates);
    const apiChoice = await resolveApiChoice(p.apiChoice);
    await startMultiTranslation(
      p.nodes,
      "auto",
      p.targetLibraryId || null,
      apiChoice
    );
  }
  async function handleTranslateBatch(payload) {
    if (!payload || typeof payload !== "object" || !Array.isArray(payload.nodes)) {
      figma.notify("Internal error: Invalid data for batch translation.", { error: true });
      return;
    }
    const p = payload;
    if (!p.targetLang) {
      figma.notify("Internal error: Missing target language.", { error: true });
      return;
    }
    await persistUseLiveRates(p.useLiveRates);
    const apiChoice = await resolveApiChoice(p.apiChoice);
    await startBatchTranslation(
      p.nodes,
      p.targetLang,
      p.sourceLang || "auto",
      p.targetLibraryId || null,
      apiChoice
    );
  }
  async function handleCancelTranslation() {
    requestTranslationCancel();
  }
  async function handleRefreshExchangeRates() {
    try {
      const ratesModule = await Promise.resolve().then(() => (init_exchange_rates(), exchange_rates_exports));
      await ratesModule.refreshRates();
      figma.ui.postMessage({ type: "exchangeRatesRefreshed", payload: { success: true } });
    } catch (e) {
      figma.ui.postMessage({
        type: "exchangeRatesRefreshed",
        payload: { success: false, error: String(e) }
      });
    }
  }
  var init_translation_handlers = __esm({
    "src/handlers/translation-handlers.ts"() {
      "use strict";
      init_translation_manager();
      init_translation_cancel();
      init_messages();
      init_settings_handlers();
    }
  });

  // src/dictionary/validate-export.ts
  function validateDictionaryExportFile(data) {
    if (!data || typeof data !== "object") return false;
    const root = data;
    if (root.version !== 1) return false;
    if (typeof root.exportedAt !== "string") return false;
    const library = root.library;
    if (!library || typeof library !== "object") return false;
    const lib = library;
    if (typeof lib.id !== "string" || typeof lib.name !== "string") return false;
    if (lib.languages !== void 0) {
      if (!Array.isArray(lib.languages)) return false;
      if (!lib.languages.every((l) => typeof l === "string" && l.length > 0)) return false;
    }
    const concepts = lib.concepts;
    if (!concepts || typeof concepts !== "object" || Array.isArray(concepts)) return false;
    const conceptEntries = Object.entries(concepts);
    if (conceptEntries.length > MAX_IMPORT_CONCEPTS) return false;
    for (const [uuid, translations] of conceptEntries) {
      if (typeof uuid !== "string" || !uuid.trim()) return false;
      if (!translations || typeof translations !== "object" || Array.isArray(translations)) {
        return false;
      }
      for (const value of Object.values(translations)) {
        if (typeof value !== "string") return false;
      }
    }
    try {
      const size = JSON.stringify(data).length;
      if (size > MAX_IMPORT_JSON_CHARS) return false;
    } catch (e) {
      return false;
    }
    return true;
  }
  var MAX_IMPORT_CONCEPTS, MAX_IMPORT_JSON_CHARS;
  var init_validate_export = __esm({
    "src/dictionary/validate-export.ts"() {
      "use strict";
      MAX_IMPORT_CONCEPTS = 5e3;
      MAX_IMPORT_JSON_CHARS = 5e6;
    }
  });

  // src/handlers/dictionary-helpers.ts
  function excludeReservedLibraryIds(ids) {
    return ids.filter((id) => id !== "__auto_cached__" && id !== "_library_names_");
  }
  function excludeAutoCachedId(ids) {
    return ids.filter((id) => id !== "__auto_cached__");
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
  async function buildSimpleLibraryList() {
    const ids = await getLibraryIds();
    const rows = await Promise.all(
      ids.map(async (id) => {
        var _a;
        return {
          id,
          name: ((_a = await getLibraryMetadata(id)) == null ? void 0 : _a.name) || id
        };
      })
    );
    rows.sort((a, b) => a.name.localeCompare(b.name));
    return rows;
  }
  var AUTO_CACHED_LIBRARY_ROW;
  var init_dictionary_helpers = __esm({
    "src/handlers/dictionary-helpers.ts"() {
      "use strict";
      init_dictionary_storage();
      AUTO_CACHED_LIBRARY_ROW = { id: "__auto_cached__", name: "Auto-Cached" };
    }
  });

  // src/handlers/dictionary-handlers.ts
  async function sendLibraryData(libraryId) {
    try {
      await ensureConceptDataIsRead();
      const concepts = await getConceptsForLibrary(libraryId);
      const langs = await getLanguagesForLibrary(libraryId);
      figma.ui.postMessage({
        type: "libraryDataUpdate",
        payload: {
          libraryId,
          concepts: concepts || {},
          langs: langs.sort()
        }
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      postDictionaryError(`Failed to load data for library ${libraryId}: ${msg}`);
    }
  }
  async function handleDeleteDictionaryLanguage(libraryId, langCode) {
    try {
      const success = await deleteLanguageFromLibrary(libraryId, langCode);
      if (success) {
        await sendLibraryData(libraryId);
      } else {
        postDictionaryError(`Language "${langCode}" not found in the library.`);
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      postDictionaryError(`Failed to delete language: ${msg}`);
    }
  }
  async function handleGetLibraryListSimple() {
    try {
      const list = await buildSimpleLibraryList();
      figma.ui.postMessage({ type: "libraryListSimpleUpdate", payload: list });
    } catch (e) {
      figma.ui.postMessage({ type: "libraryListSimpleUpdate", payload: [] });
    }
  }
  async function handleAddDictionaryLanguage(libraryId, langCode) {
    if (typeof libraryId !== "string" || typeof langCode !== "string") {
      postDictionaryError("Internal error adding language column.");
      return;
    }
    try {
      const success = await addLanguageToLibrary(libraryId, langCode);
      if (success) {
        const updatedLangs = await getLanguagesForLibrary(libraryId);
        const updatedConcepts = await getConceptsForLibrary(libraryId);
        figma.ui.postMessage({
          type: "dictionaryLanguagesResponse",
          libraryId,
          languages: updatedLangs
        });
        figma.ui.postMessage({
          type: "dictionaryConceptsResponse",
          libraryId,
          concepts: updatedConcepts
        });
        figma.ui.postMessage({ type: "dictionaryUpdateResponse", success: true });
      } else {
        figma.ui.postMessage({
          type: "dictionaryUpdateResponse",
          success: false,
          error: "Failed to add language column"
        });
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      postDictionaryError(`Error adding language column: ${msg}`);
    }
  }
  async function handleUpdateLibraryList(libraries) {
    if (!Array.isArray(libraries)) return;
    try {
      await applyLibraryListUpdates(
        libraries
      );
      const normalIds = excludeReservedLibraryIds(await getLibraryIds());
      const rows = await buildSortedLibraryRowsWithMetadata(normalIds);
      await ensureConceptDataIsRead();
      const autoCachedConcepts = await getConceptsForLibrary("__auto_cached__");
      const payload = autoCachedConcepts !== null && typeof autoCachedConcepts === "object" ? [AUTO_CACHED_LIBRARY_ROW, ...rows] : rows;
      figma.ui.postMessage({ type: "libraryListUpdate", payload });
      figma.ui.postMessage({ type: "libraryListSimpleUpdate", payload: rows });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      postDictionaryError(`Failed to update libraries: ${msg}`);
    }
  }
  async function handleDeleteLibrary(libraryId) {
    if (typeof libraryId !== "string") {
      figma.notify("Internal error: Invalid data for deleting library.", { error: true });
      return;
    }
    try {
      await ensureStorageIsRead();
      const success = await deleteLibrary(libraryId);
      if (success) {
        const ids = await getLibraryIds();
        const rows = await buildSortedLibraryRowsWithMetadata(
          excludeReservedLibraryIds(ids)
        );
        figma.ui.postMessage({
          type: "libraryListUpdate",
          payload: [AUTO_CACHED_LIBRARY_ROW, ...rows]
        });
      } else {
        figma.notify("Failed to delete library.", { error: true });
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      figma.notify(`Error deleting library: ${msg}`, { error: true });
    }
  }
  async function handleAddLibrary(name) {
    if (typeof name !== "string") return;
    try {
      const newLibraryId = await addLibrary(name);
      if (newLibraryId) {
        const ids = await getLibraryIds();
        const libraries = await buildSortedLibraryRowsWithMetadata(
          excludeReservedLibraryIds(ids)
        );
        await ensureConceptDataIsRead();
        const autoCachedConcepts = await getConceptsForLibrary("__auto_cached__");
        const fullList = autoCachedConcepts !== null && typeof autoCachedConcepts === "object" ? [AUTO_CACHED_LIBRARY_ROW, ...libraries] : libraries;
        figma.ui.postMessage({
          type: "dictionaryLibrariesResponse",
          libraries: fullList
        });
        figma.ui.postMessage({ type: "libraryListUpdate", payload: fullList });
        figma.ui.postMessage({ type: "libraryListSimpleUpdate", payload: libraries });
        figma.ui.postMessage({
          type: "libraryAdded",
          payload: { libraryId: newLibraryId, libraries: fullList }
        });
      } else {
        figma.notify("Failed to add library. A library with this name might already exist.", {
          error: true
        });
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      figma.notify(`Error adding library: ${msg}`, { error: true });
    }
  }
  async function handleGetDictionaryLibraries(requestId) {
    try {
      const normalLibraryIds = await getLibraryIds();
      const libraries = await buildSortedLibraryRowsWithMetadata(
        excludeAutoCachedId(normalLibraryIds)
      );
      await ensureConceptDataIsRead();
      const autoCachedConcepts = await getConceptsForLibrary("__auto_cached__");
      const finalLibraryList = autoCachedConcepts !== null && typeof autoCachedConcepts === "object" ? [AUTO_CACHED_LIBRARY_ROW, ...libraries] : libraries;
      figma.ui.postMessage({
        type: "dictionaryLibrariesResponse",
        libraries: finalLibraryList,
        requestId
      });
    } catch (e) {
      postDictionaryError(
        "Failed to load libraries for dictionary view.",
        requestId
      );
    }
  }
  async function handleGetDictionaryConcepts(libraryId) {
    if (typeof libraryId !== "string") return;
    try {
      const concepts = await getConceptsForLibrary(libraryId);
      figma.ui.postMessage({ type: "dictionaryConceptsResponse", libraryId, concepts });
    } catch (e) {
      postDictionaryError(`Failed to get concepts for library ${libraryId}`);
    }
  }
  async function handleGetDictionaryLanguages(libraryId) {
    if (typeof libraryId !== "string") return;
    try {
      const languages = await getLanguagesForLibrary(libraryId);
      figma.ui.postMessage({ type: "dictionaryLanguagesResponse", libraryId, languages });
    } catch (e) {
      postDictionaryError(`Failed to get languages for library ${libraryId}`);
    }
  }
  async function handleAddOrUpdateConcept(msg) {
    const conceptLibId = msg.libraryId;
    if (typeof conceptLibId !== "string") return;
    try {
      const conceptUUID = await addOrUpdateConcept(
        conceptLibId,
        msg.langCodeA || "",
        msg.textA || "",
        msg.langCodeB || "",
        msg.textB || ""
      );
      if (conceptUUID) {
        figma.ui.postMessage({ type: "dictionaryUpdateResponse", success: true });
      } else {
        postDictionaryError("Failed to create or update concept.");
      }
    } catch (error) {
      const msgText = error instanceof Error ? error.message : String(error);
      postDictionaryError(`Error creating/updating concept: ${msgText}`);
    }
  }
  async function handleUpdateTranslationInConcept(msg) {
    const { libraryId, conceptUUID, langCode, translation } = msg;
    if (typeof libraryId !== "string" || typeof conceptUUID !== "string" || typeof langCode !== "string" || typeof translation !== "string") {
      postDictionaryError("Invalid data for updating translation.");
      return;
    }
    try {
      const success = await updateTranslationInConcept(
        libraryId,
        conceptUUID,
        langCode,
        translation
      );
      if (success) {
        figma.ui.postMessage({ type: "dictionaryUpdateResponse", success: true });
      } else {
        postDictionaryError("Failed to update translation.");
      }
    } catch (error) {
      const msgText = error instanceof Error ? error.message : String(error);
      postDictionaryError(`Error updating translation: ${msgText}`);
    }
  }
  async function handleDeleteDictionaryConcept(msg) {
    const { libraryId, conceptUUID } = msg;
    if (typeof libraryId !== "string" || typeof conceptUUID !== "string") {
      postDictionaryError("Invalid data for deleting concept.");
      return;
    }
    try {
      const success = await deleteConcept(libraryId, conceptUUID);
      if (success) {
        figma.ui.postMessage({ type: "dictionaryUpdateResponse", success: true });
      } else {
        postDictionaryError("Failed to delete concept.");
      }
    } catch (error) {
      const msgText = error instanceof Error ? error.message : String(error);
      postDictionaryError(`Error deleting concept: ${msgText}`);
    }
  }
  async function handleDeleteDictionaryLanguageMsg(msg) {
    const { libraryId, langCode } = msg;
    if (typeof libraryId === "string" && typeof langCode === "string") {
      await handleDeleteDictionaryLanguage(libraryId, langCode);
    } else {
      postDictionaryError("Invalid data for language deletion.");
    }
  }
  async function handleExportDictionary(libraryId) {
    if (typeof libraryId !== "string") {
      postDictionaryError("Missing library ID for export.");
      return;
    }
    try {
      const snapshot = await exportLibrarySnapshot(libraryId);
      if (!snapshot) {
        postDictionaryError("Failed to export library.");
        return;
      }
      figma.ui.postMessage({ type: "dictionaryExportData", payload: snapshot });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      postDictionaryError(`Export failed: ${msg}`);
    }
  }
  async function handleImportDictionary(msg) {
    const libraryId = msg.libraryId;
    const data = msg.data;
    if (typeof libraryId !== "string" || !data || typeof data !== "object") {
      postDictionaryError("Invalid import data.");
      return;
    }
    if (!validateDictionaryExportFile(data)) {
      postDictionaryError(
        "Invalid dictionary file: expected version 1 export with valid concepts (max 5000 entries)."
      );
      return;
    }
    try {
      const result = await importLibrarySnapshot(data, libraryId);
      figma.ui.postMessage({
        type: "dictionaryImportResult",
        payload: __spreadProps(__spreadValues({ libraryId }, result), { success: true })
      });
      await handleGetDictionaryConcepts(libraryId);
      await handleGetDictionaryLanguages(libraryId);
    } catch (e) {
      const errMsg = e instanceof Error ? e.message : String(e);
      postDictionaryError(`Import failed: ${errMsg}`);
    }
  }
  var init_dictionary_handlers = __esm({
    "src/handlers/dictionary-handlers.ts"() {
      "use strict";
      init_dictionary_storage();
      init_validate_export();
      init_plugin_messages();
      init_dictionary_helpers();
    }
  });

  // src/handlers/message-router.ts
  async function routePluginMessage(msg) {
    switch (msg.type) {
      case "uiReady":
        setTimeout(() => void handleUiReady(), 100);
        break;
      case "refreshExchangeRates":
        await handleRefreshExchangeRates();
        break;
      case "saveLastLanguage":
        await handleSaveLastLanguage(msg.payload);
        break;
      case "saveTranslationApi":
        await handleSaveTranslationApi(msg.apiChoice);
        break;
      case "saveAzureCredentials":
        await handleSaveAzureCredentials(msg.key, msg.region);
        break;
      case "getAzureCredentials":
        await handleGetAzureCredentials();
        break;
      case "saveLibreCredentials":
        await handleSaveLibreCredentials(msg.apiKey, msg.baseUrl);
        break;
      case "getLibreCredentials":
        await handleGetLibreCredentials();
        break;
      case "saveUseLiveRates":
        await handleSaveUseLiveRates(msg.value);
        break;
      case "saveMyMemoryEmail":
        await handleSaveMyMemoryEmail(msg.email);
        break;
      case "getLastActiveLibraryId":
        await handleGetLastActiveLibraryId(msg.key, msg.requestId);
        break;
      case "saveLastActiveLibraryId":
        await handleSaveLastActiveLibraryId(msg.key, msg.value);
        break;
      case "translateSingle":
        await handleTranslateSingle(msg.payload);
        break;
      case "translateMulti":
        await handleTranslateMulti(msg.payload);
        break;
      case "translateBatch":
        await handleTranslateBatch(msg.payload);
        break;
      case "cancelTranslation":
        await handleCancelTranslation();
        break;
      case "resizeUI":
        handleResizeUI(msg.payload);
        break;
      case "getLibraryListSimple":
        await handleGetLibraryListSimple();
        break;
      case "addDictionaryLanguage":
        await handleAddDictionaryLanguage(msg.libraryId, msg.langCode);
        break;
      case "updateLibraryList":
        await handleUpdateLibraryList(msg.libraries);
        break;
      case "deleteLibrary":
        await handleDeleteLibrary(msg.libraryId);
        break;
      case "addLibrary":
        await handleAddLibrary(msg.name);
        break;
      case "getDictionaryLibraries":
        await handleGetDictionaryLibraries(msg.requestId);
        break;
      case "getDictionaryConcepts":
        await handleGetDictionaryConcepts(msg.libraryId);
        break;
      case "getDictionaryLanguages":
        await handleGetDictionaryLanguages(msg.libraryId);
        break;
      case "addOrUpdateConcept":
        await handleAddOrUpdateConcept(msg);
        break;
      case "updateTranslationInConcept":
        await handleUpdateTranslationInConcept(msg);
        break;
      case "deleteDictionaryConcept":
        await handleDeleteDictionaryConcept(msg);
        break;
      case "deleteDictionaryLanguage":
        await handleDeleteDictionaryLanguageMsg(msg);
        break;
      case "exportDictionary":
        await handleExportDictionary(msg.libraryId);
        break;
      case "importDictionary":
        await handleImportDictionary(msg);
        break;
      default:
        console.warn(`[Code] Unknown message type: ${msg.type}`);
    }
  }
  var init_message_router = __esm({
    "src/handlers/message-router.ts"() {
      "use strict";
      init_settings_handlers();
      init_translation_handlers();
      init_dictionary_handlers();
    }
  });

  // src/code.ts
  var require_code = __commonJS({
    "src/code.ts"() {
      init_ui_sizes();
      init_message_router();
      init_dictionary_storage();
      figma.showUI(__html__, { width: TRANSLATOR_UI_SIZE.width, height: TRANSLATOR_UI_SIZE.height });
      figma.on("close", () => {
        void flushAllStorage();
      });
      var selectionAnalysisTimer = null;
      var ANALYSIS_DELAY = 300;
      var analyzeAndSendState = () => {
        if (selectionAnalysisTimer) clearTimeout(selectionAnalysisTimer);
        selectionAnalysisTimer = setTimeout(async () => {
          await deliverSelectionStateToUI();
          selectionAnalysisTimer = null;
        }, ANALYSIS_DELAY);
      };
      figma.on("selectionchange", analyzeAndSendState);
      figma.ui.onmessage = async (msg) => {
        await routePluginMessage(msg);
      };
    }
  });
  return require_code();
})();
