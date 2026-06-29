import React, { useState, useEffect, useCallback, useRef } from 'react';
import ReactDOM from 'react-dom/client';
import styled from '@emotion/styled';
import { Global, css } from '@emotion/react';
import 'antd/dist/reset.css';
import { Button as AntButton, Alert as AntAlert, ConfigProvider, Select, Input } from 'antd';
import { AntdLanguageDropdown } from './components/LanguageDropdown';
import { ProgressButton } from './components/ProgressButton';
// <<< Импортируем утилиты уведомлений >>>
import { showErrorNotification } from './utils/notifications';
import type { LanguageOption } from './language-types';
import { languageOptions, apiOptions } from './config/languages';
import { extractErrorMessage } from './message-helpers';
import { postMessageLegacy } from './utils/ui-post-message';
import type { TranslationApiChoice } from './messages';
import { NO_LIBRARY_SAVE_ID } from './config/library-save-target';
import { TRANSLATOR_UI_SIZE, DICTIONARY_UI_MEDIUM, DICTIONARY_UI_LARGE } from './config/ui-sizes';
import { DEFAULT_LIBRE_BASE_URL } from './config/libre-storage';
import { isLikelyAllowedLibreOrigin } from './config/libre-domains';
import { DictionaryView } from './components/DictionaryView';
import { SelectedNodeInfo, SelectionMode } from './selection-handler';

const LAST_ACTIVE_LIBRARY_ID_KEY = 'lastActiveDictionaryLibraryId';

function resolveTargetLibraryIdForPayload(selected: string): string | undefined {
    return selected === NO_LIBRARY_SAVE_ID ? undefined : selected;
}

export type { LanguageOption };
export { languageOptions };

// <<< Добавляем типы для библиотек (простой список) >>>
interface SimpleLibraryInfo {
    id: string;
    name: string;
}

// --- Глобальные стили и сброс ---
const globalStyles = css`
    body {
        margin: 0;
        font-family: 'Inter', sans-serif;
        -webkit-font-smoothing: antialiased;
        -moz-osx-font-smoothing: grayscale;
    }
    * {
        box-sizing: border-box;
    }
`;

// <<< Глобальные стили для кастомного скроллбара >>>
const scrollbarStyles = css`
    /* Стиль самого скроллбара */
    ::-webkit-scrollbar {
        width: 8px; /* Ширина */
        height: 8px; /* Высота для горизонтального скролла */
    }

    /* Стиль трека (фона) скроллбара */
    ::-webkit-scrollbar-track {
        background: transparent; /* Прозрачный фон */
    }

    /* Стиль ползунка скроллбара */
    ::-webkit-scrollbar-thumb {
        background-color: rgba(0, 0, 0, 0.2); /* Полупрозрачный темный цвет по умолчанию */
        border-radius: 4px; /* Скругление углов */
        transition: background-color 0.2s ease-in-out; /* Плавный переход цвета */
    }

    /* Стиль ползунка при наведении */
    ::-webkit-scrollbar-thumb:hover {
        background-color: rgba(0, 0, 0, 0.4); /* Чуть темнее при наведении */
    }

    /* Стиль ползунка, когда он должен быть виден (класс на родительском элементе) */
    .scrollbar-visible ::-webkit-scrollbar-thumb {
        background-color: rgba(0, 0, 0, 0.45); /* Непрозрачный (или почти) при активности */
    }
    /* Можно добавить :hover для видимого состояния, если нужно */
    /*
  .scrollbar-visible ::-webkit-scrollbar-thumb:hover {
      background-color: rgba(0, 0, 0, 0.6);
  }
  */
`;

// --- Стилизованные компоненты ---
const Container = styled.div`
    padding: 16px;
    font-size: 10px;
    color: #1f1f1f;
`;

const Label = styled.label`
    display: block;
    margin-bottom: 6px;
    font-weight: 500;
    color: #555;
`;

const NodeList = styled.ul`
    list-style: none;
    padding: 0;
    margin: 5px 0 16px 0; // Увеличил отступ снизу
    max-height: 60px; // Ограничим высоту
    overflow-y: auto;
    font-size: 10px;
    border: 1px solid #eee;
    border-radius: 3px;
    background-color: #f9f9f9; // Немного выделим фон
    /* Добавляем overflow для явного показа скроллбара */
    overflow: auto;
`;

const NodeListItem = styled.li`
    padding: 4px 8px;
    border-bottom: 1px solid #eee;
    display: flex;
    justify-content: space-between;
    align-items: center;
    &:last-child {
        border-bottom: none;
    }
`;

const NodeName = styled.span`
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    max-width: 130px; // Ограничим ширину имени
    display: inline-block;
`;

const LangTag = styled.span`
    background-color: #e0e0e0;
    color: #555;
    padding: 1px 4px;
    border-radius: 3px;
    font-size: 10px;
    font-weight: bold;
`;

// <<< Новый контейнер для основного вида перевода >>>
const TranslationViewContainer = styled.div`
    /* Можно добавить стили, если нужно будет отличать его */
`;

// <<< Определяем кастомную тему для ConfigProvider >>>
const customTheme = {
    components: {
        Notification: {
            colorBgElevated: '#fffbe6', // Светло-желтый фон
            borderRadiusLG: 2, // Небольшое скругление (0 выглядит грубо)
            // Можно добавить другие токены, например:
            // colorSuccess: '#52c41a', // Цвет иконки успеха
            // colorError: '#ff4d4f', // Цвет иконки ошибки
        },
        // Можно настроить и другие компоненты здесь
    },
    // Можно настроить глобальные токены здесь
    // token: {
    //   colorPrimary: '#00b96b',
    // },
};

// <<< Убираем source-lang из грида >>>
const LanguageSelectorsGrid = styled.div`
    display: grid;
    grid-template-areas:
        'target-lang target-lang' // <<< Теперь целевой занимает всю ширину?
        'lib-select lib-select'
        'swap-btn swap-btn'; // Кнопка Swap пока не используется
    grid-template-columns: 1fr 1fr;
    gap: 8px;
    margin-bottom: 16px;
    align-items: end; // Выравниваем элементы по нижнему краю ячейки грида
`;

const LangDropdownContainer = styled.div`
    /* Можно добавить стили, если нужно будет отличать его */
`;

// --- Основной компонент приложения ---
const App: React.FC = () => {
    // --- Состояния ---
    const [selectedTargetLang, setSelectedTargetLang] = useState<string>(languageOptions[0].code); // <<< Храним только код языка
    const [selectedSourceLang, setSelectedSourceLang] = useState<string>('auto'); // <<< Храним только код языка, 'auto' для источника
    const [isLoading, setIsLoading] = useState<boolean>(false);
    const [error, setError] = useState<string | null>(null);
    const [useLiveRates, setUseLiveRates] = useState<boolean>(true);
    const [progress, setProgress] = useState<{ processed: number; total: number } | null>(null);
    const [multiProgressInfo, setMultiProgressInfo] = useState<{
        mainProcessed: number;
        mainTotal: number;
        currentNodeName?: string;
    } | null>(null);

    const [selectionMode, setSelectionMode] = useState<SelectionMode>('none');
    const [selectedNodes, setSelectedNodes] = useState<SelectedNodeInfo[]>([]);
    const [invalidReason, setInvalidReason] = useState<string | null>(null);
    const [selectedApiChoice, setSelectedApiChoice] = useState<TranslationApiChoice>('google');
    const [azureKey, setAzureKey] = useState('');
    const [azureRegion, setAzureRegion] = useState('');
    const [azureKeyMasked, setAzureKeyMasked] = useState('');
    const [azureConfigured, setAzureConfigured] = useState(false);
    const [libreApiKey, setLibreApiKey] = useState('');
    const [libreBaseUrl, setLibreBaseUrl] = useState(DEFAULT_LIBRE_BASE_URL);
    const [libreKeyMasked, setLibreKeyMasked] = useState('');
    const [libreConfigured, setLibreConfigured] = useState(false);
    const [myMemoryEmail, setMyMemoryEmail] = useState('');
    const [storageWarn, setStorageWarn] = useState(false);

    // <<< НОВЫЕ СОСТОЯНИЯ для переключения видов >>>
    type AppView = 'translate' | 'dictionary';
    const [currentView, setCurrentView] = useState<AppView>('translate');

    // Refs для дропдаунов
    // const targetDropdownRef = useRef<HTMLDivElement>(null);
    // const sourceDropdownRef = useRef<HTMLDivElement>(null);

    // <<< Новые состояния для списка и выбора библиотеки >>>
    const [selectableLibraries, setSelectableLibraries] = useState<SimpleLibraryInfo[]>([]);
    const [selectedTargetLibraryId, setSelectedTargetLibraryId] =
        useState<string>(NO_LIBRARY_SAVE_ID);
    // <<< Флаг, что сохраненный ID библиотеки был загружен >>>
    const [loadedSavedLibraryId, setLoadedSavedLibraryId] = useState(false);

    // <<< Ref и таймер для автоскрытия скроллбара NodeList >>>
    const nodeListRef = useRef<HTMLUListElement>(null);
    const nodeListScrollTimeoutRef = useRef<number | null>(null);

    // --- Отправка сообщений в Figma ---
    const postMessage = useCallback((type: string, fields?: Record<string, unknown>) => {
        postMessageLegacy(type, fields);
    }, []);

    // --- Обработчики событий от Figma ---
    useEffect(() => {
        const handleMessage = (event: MessageEvent) => {
            const { type, payload, ...rest } = event.data.pluginMessage || {};
            const messagePayload = payload;

            // Translation events — always handled (even on Dictionary tab)
            switch (type) {
                case 'progressUpdate':
                    setProgress(messagePayload);
                    setError(null);
                    setIsLoading(true);
                    return;
                case 'multiProgressUpdate':
                    setMultiProgressInfo(messagePayload);
                    setError(null);
                    setIsLoading(true);
                    setProgress(null);
                    return;
                case 'translationError':
                    setError(extractErrorMessage(messagePayload, rest));
                    setIsLoading(false);
                    setProgress(null);
                    setMultiProgressInfo(null);
                    return;
                case 'translationComplete':
                    setIsLoading(false);
                    setProgress(null);
                    setMultiProgressInfo(null);
                    setError(null);
                    return;
                case 'azureCredentialsResponse':
                    setAzureRegion(messagePayload?.region || '');
                    setAzureKeyMasked(messagePayload?.keyMasked || '');
                    setAzureConfigured(!!messagePayload?.configured);
                    return;
        case 'libreCredentialsResponse':
          setLibreBaseUrl(messagePayload?.baseUrl || DEFAULT_LIBRE_BASE_URL);
          setLibreKeyMasked(messagePayload?.keyMasked || '');
          setLibreConfigured(!!messagePayload?.configured);
          return;
        case 'appSettingsResponse':
          if (typeof messagePayload?.useLiveRates === 'boolean') {
            setUseLiveRates(messagePayload.useLiveRates);
          }
          if (messagePayload?.storageWarn) {
            setStorageWarn(true);
          }
          return;
        case 'myMemoryEmailResponse':
          setMyMemoryEmail(messagePayload?.email || '');
          return;
      }

            if (currentView !== 'translate') return;

            switch (type) {
                case 'updateState':
                    setSelectedApiChoice(
                        (messagePayload.apiChoice as TranslationApiChoice) || 'google'
                    );
                    setSelectionMode(messagePayload.mode);
                    setSelectedNodes(messagePayload.nodes || []);
                    setInvalidReason(messagePayload.reason || null);
                    setSelectedTargetLang(messagePayload.targetLang || 'en');
                    setSelectedSourceLang('auto');
                    if (!isLoading) {
                        setError(null);
                        setProgress(null);
                        setMultiProgressInfo(null);
                    }
                    break;
                case 'libraryListSimpleUpdate': {
                    const libs = (messagePayload as SimpleLibraryInfo[]) || [];
                    setSelectableLibraries(libs);
                    if (!loadedSavedLibraryId && selectedTargetLibraryId !== NO_LIBRARY_SAVE_ID) {
                        const exists = libs.some((lib) => lib.id === selectedTargetLibraryId);
                        if (!exists) setSelectedTargetLibraryId(NO_LIBRARY_SAVE_ID);
                    }
                    break;
                }
                case 'setLastSelectedLibrary': {
                    const lastSelectedLibId = messagePayload;
                    if (!loadedSavedLibraryId && lastSelectedLibId) {
                        setSelectedTargetLibraryId(lastSelectedLibId);
                    }
                    setLoadedSavedLibraryId(true);
                    break;
                }
                case 'dictionaryError':
                    showErrorNotification(extractErrorMessage(messagePayload, rest));
                    break;
                case 'lastActiveLibraryIdResponse': {
                    const savedLibraryId = typeof rest.value === 'string' ? rest.value : null;
                    if (!loadedSavedLibraryId) {
                        setSelectedTargetLibraryId(
                            savedLibraryId && savedLibraryId !== NO_LIBRARY_SAVE_ID
                                ? savedLibraryId
                                : NO_LIBRARY_SAVE_ID
                        );
                    }
                    setLoadedSavedLibraryId(true);
                    break;
                }
                default:
                    break;
            }
        };

        // Удаляем обработчик клика вне дропдаунов
        // document.addEventListener('mousedown', handleClickOutside);

        window.addEventListener('message', handleMessage);
        // ...
        return () => {
            window.removeEventListener('message', handleMessage);
            // document.removeEventListener('mousedown', handleClickOutside);
        };
    }, [currentView, loadedSavedLibraryId, selectedTargetLibraryId, isLoading]);

    // <<< ДОБАВЛЯЕМ: Отправка uiReady при монтировании >>>
    useEffect(() => {
        console.log('[UI] Component mounted, sending uiReady.');
        postMessage('uiReady');
    }, [postMessage]); // Зависимость от postMessage, чтобы он был определен

    // <<< Запрашиваем список библиотек И сохраненный выбор при монтировании >>>
    useEffect(() => {
        console.log('[UI] Requesting simple library list and last active library ID.');
        postMessage('getLibraryListSimple');
        postMessage('getLastActiveLibraryId', { key: LAST_ACTIVE_LIBRARY_ID_KEY });
    }, [postMessage]);

    // <<< useEffect для автоскрытия скроллбара NodeList >>>
    useEffect(() => {
        const nodeList = nodeListRef.current;
        if (!nodeList) return;

        const showScrollbar = () => {
            if (nodeListScrollTimeoutRef.current !== null) {
                clearTimeout(nodeListScrollTimeoutRef.current);
            }
            nodeList.classList.add('scrollbar-visible');

            nodeListScrollTimeoutRef.current = window.setTimeout(() => {
                nodeList.classList.remove('scrollbar-visible');
                nodeListScrollTimeoutRef.current = null;
            }, 1500); // Скрываем через 1.5 секунды неактивности
        };

        const handleMouseEnter = () => {
            // Показываем при наведении, если есть скролл
            if (nodeList.scrollHeight > nodeList.clientHeight) {
                showScrollbar();
            }
        };

        const handleMouseLeave = () => {
            // Сразу запускаем таймер скрытия при уходе мыши
            if (nodeListScrollTimeoutRef.current !== null) {
                clearTimeout(nodeListScrollTimeoutRef.current);
            }
            nodeListScrollTimeoutRef.current = window.setTimeout(() => {
                nodeList.classList.remove('scrollbar-visible');
                nodeListScrollTimeoutRef.current = null;
            }, 500); // Скрываем чуть быстрее после ухода мыши
        };

        nodeList.addEventListener('scroll', showScrollbar);
        nodeList.addEventListener('mouseenter', handleMouseEnter);
        nodeList.addEventListener('mouseleave', handleMouseLeave);

        // Очистка при размонтировании
        return () => {
            if (nodeListScrollTimeoutRef.current !== null) {
                clearTimeout(nodeListScrollTimeoutRef.current);
            }
            nodeList.removeEventListener('scroll', showScrollbar);
            nodeList.removeEventListener('mouseenter', handleMouseEnter);
            nodeList.removeEventListener('mouseleave', handleMouseLeave);
        };
    }, []); // Пустой массив зависимостей, т.к. ref не меняется

    // --- Обработчики UI ---

    // <<< Переделываем обработчики выбора языка для AntSelect >>>
    const handleApiChoiceSelect = (value: string) => {
        const api = value as TranslationApiChoice;
        setSelectedApiChoice(api);
        postMessage('saveTranslationApi', { apiChoice: api });
    };

    const handleTargetLanguageSelect = (value: string) => {
        setSelectedTargetLang(value); // value - это код языка
        postMessage('saveLastLanguage', { payload: value });
    };

    const handleSourceLanguageSelect = (value: string) => {
        setSelectedSourceLang(value); // value - это код языка
        // Не нужно сохранять исходный язык
    };

    const handleSaveMyMemorySettings = () => {
    postMessage('saveMyMemoryEmail', { email: myMemoryEmail.trim() });
  };

  const libreOriginNeedsManifest =
    selectedApiChoice === 'libre' &&
    libreBaseUrl.trim() &&
    !isLikelyAllowedLibreOrigin(libreBaseUrl);

  const handleSaveLibreSettings = () => {
        postMessage('saveLibreCredentials', {
            apiKey: libreApiKey.trim(),
            baseUrl: libreBaseUrl.trim() || DEFAULT_LIBRE_BASE_URL,
        });
        setLibreApiKey('');
    };

    const handleSaveAzureSettings = () => {
        if (!azureKey.trim() || !azureRegion.trim()) {
            setError('Enter both Azure API key and region.');
            return;
        }
        postMessage('saveAzureCredentials', { key: azureKey.trim(), region: azureRegion.trim() });
        setAzureKey('');
    };

    const handleCancelTranslation = () => {
        postMessage('cancelTranslation');
    };

    const handleTranslate = () => {
        setIsLoading(true);
        setError(null);
        setProgress(null);
        setMultiProgressInfo(null);

        if (selectedApiChoice === 'azure') {
            if (azureKey.trim() && azureRegion.trim()) {
                postMessage('saveAzureCredentials', {
                    key: azureKey.trim(),
                    region: azureRegion.trim(),
                });
                setAzureKey('');
            } else if (!azureConfigured) {
                setError('Configure Azure API key and region (free F0 tier: 2M chars/month).');
                setIsLoading(false);
                return;
            }
        }

        if (selectedApiChoice === 'libre' && libreApiKey.trim()) {
            postMessage('saveLibreCredentials', {
                apiKey: libreApiKey.trim(),
                baseUrl: libreBaseUrl.trim() || DEFAULT_LIBRE_BASE_URL,
            });
            setLibreApiKey('');
        }

        // <<< ИСПРАВЛЕНИЕ: Определяем тип сообщения и payload в зависимости от режима >>>
        if (selectionMode === 'single' && selectedNodes.length > 0) {
            const nodeInfo = selectedNodes[0];
            const payload: {
                nodeInfo: SelectedNodeInfo;
                targetLang: string;
                sourceLang?: string;
                targetLibraryId?: string | undefined;
            } = {
                nodeInfo: nodeInfo,
                targetLang: selectedTargetLang,
                sourceLang: selectedSourceLang,
            };

            if (selectedApiChoice === 'mymemory') {
                if (selectedSourceLang === 'auto') {
                    setError(
                        'MyMemory API requires a specific source language. Please select one.'
                    );
                    setIsLoading(false);
                    return; // Прерываем отправку
                }
                payload.sourceLang = selectedSourceLang;
            }

            console.log(`[UI] Sending translateSingle for node: ${nodeInfo.name}`);
            payload.targetLibraryId = resolveTargetLibraryIdForPayload(selectedTargetLibraryId);
            // Передаём флаг использования конвертера валют
            (payload as Record<string, unknown>).useLiveRates = useLiveRates;
            (payload as Record<string, unknown>).apiChoice = selectedApiChoice;
            postMessage('translateSingle', { payload });
        } else if (selectionMode === 'batch' && selectedNodes.length > 0) {
            const payload: {
                nodes: SelectedNodeInfo[];
                targetLang: string;
                sourceLang?: string;
                targetLibraryId?: string | undefined;
            } = {
                nodes: selectedNodes,
                targetLang: selectedTargetLang,
            };
            if (selectedApiChoice === 'mymemory') {
                if (selectedSourceLang === 'auto') {
                    setError(
                        'MyMemory API requires a specific source language. Please select one.'
                    );
                    setIsLoading(false);
                    return;
                }
                payload.sourceLang = selectedSourceLang;
            }
            payload.targetLibraryId = resolveTargetLibraryIdForPayload(selectedTargetLibraryId);
            (payload as Record<string, unknown>).useLiveRates = useLiveRates;
            (payload as Record<string, unknown>).apiChoice = selectedApiChoice;
            postMessage('translateBatch', { payload });
        } else if (selectionMode === 'multi' && selectedNodes.length > 0) {
            const payload: {
                nodes: SelectedNodeInfo[];
                targetLang: string;
                targetLibraryId?: string | undefined;
            } = {
                nodes: selectedNodes,
                targetLang: selectedTargetLang,
            };
            console.log(`[UI] Sending translateMulti for ${selectedNodes.length} nodes.`);
            payload.targetLibraryId = resolveTargetLibraryIdForPayload(selectedTargetLibraryId);
            (payload as Record<string, unknown>).useLiveRates = useLiveRates;
            (payload as Record<string, unknown>).apiChoice = selectedApiChoice;
            postMessage('translateMulti', { payload });
        } else {
            // Эта ситуация не должна возникать, если кнопка заблокирована правильно,
            // но добавим проверку на всякий случай
            console.error(
                '[UI] handleTranslate called in unexpected state:',
                selectionMode,
                selectedNodes
            );
            setError('Cannot translate in the current state.');
            setIsLoading(false);
        }
    };

    const handleToggleViewClick = () => {
        const nextView = currentView === 'translate' ? 'dictionary' : 'translate';
        setCurrentView(nextView);

        // <<< Изменяем размер и запрашиваем данные для словаря / возвращаем размер для переводчика >>>
        if (nextView === 'dictionary') {
            console.log('[UI] Switched to Dictionary view. Resizing...'); // <<< Убираем & Requesting data...
            postMessage('resizeUI', { payload: { ...DICTIONARY_UI_MEDIUM } });
        } else {
            console.log('[UI] Switched back to Translator view. Resizing...');
            postMessage('resizeUI', { payload: { ...TRANSLATOR_UI_SIZE } });
            // <<< Добавляем запрос на обновление списка библиотек >>>
            console.log('[UI] Requesting updated library list after switching back.');
            postMessage('getLibraryListSimple');
        }
    };

    const handleDictionaryResizeRequest = (sizePreset: 'medium' | 'large') => {
        console.log(`[UI] Received resize request from DictionaryView: ${sizePreset}`);
        let newSize: { width: number; height: number } = { ...DICTIONARY_UI_MEDIUM };
        switch (sizePreset) {
            case 'large':
                newSize = { ...DICTIONARY_UI_LARGE };
                break;
            case 'medium':
                newSize = { ...DICTIONARY_UI_MEDIUM };
                break;
        }
        postMessage('resizeUI', { payload: newSize });
    };

    // --- Логика для рендеринга ---
    const canTranslate =
        selectionMode === 'single' || selectionMode === 'multi' || selectionMode === 'batch';
    const showSourceLanguageSelector =
        (selectedApiChoice === 'mymemory' || selectedApiChoice === 'azure') &&
        (selectionMode === 'single' || selectionMode === 'batch');

    let buttonText = 'Translate';
    if (selectionMode === 'multi' || selectionMode === 'batch') buttonText = 'Translate All';

    let progressPercent = 0;
    if (isLoading) {
        if (multiProgressInfo && multiProgressInfo.mainTotal > 0) {
            const percent = Math.round(
                (multiProgressInfo.mainProcessed / multiProgressInfo.mainTotal) * 100
            );
            progressPercent = percent;
            if (
                multiProgressInfo.currentNodeName &&
                multiProgressInfo.mainProcessed < multiProgressInfo.mainTotal
            ) {
                buttonText = `Item ${multiProgressInfo.mainProcessed + 1}/${multiProgressInfo.mainTotal}: ${multiProgressInfo.currentNodeName.substring(0, 10)}...`;
            } else if (multiProgressInfo.mainProcessed === multiProgressInfo.mainTotal) {
                buttonText = `Finishing...`;
            } else {
                buttonText = `Translating ${multiProgressInfo.mainProcessed}/${multiProgressInfo.mainTotal}... (${percent}%)`;
            }
        } else if (progress && progress.total > 0) {
            const percent = Math.round((progress.processed / progress.total) * 100);
            progressPercent = percent;
            buttonText = `Translating ${progress.processed}/${progress.total}... (${percent}%)`;
        } else {
            buttonText = 'Translating...';
        }
    }

  // --- Рендеринг компонента ---
  return (
        <>
            <Global styles={[globalStyles, scrollbarStyles]} />
            {/* Используем корневой Container или напрямую рендерим виды */}
            {currentView === 'translate' ? (
                // <<< Оборачиваем существующий UI перевода >>>
                <TranslationViewContainer>
                    <Container>
                        {' '}
                        {/* Старый контейнер с паддингами */}
                        {storageWarn && (
                            <AntAlert
                                type="warning"
                                showIcon
                                closable
                                message="Dictionary storage almost full"
                                description="Figma storage limit is ~1 MB. Export and trim large libraries to avoid data loss."
                                style={{ marginBottom: '12px' }}
                                onClose={() => setStorageWarn(false)}
                            />
                        )}
                        <AntAlert
                            type="info"
                            showIcon
                            closable
                            message="Privacy"
                            description="Selected text is sent to the chosen translation service. Azure and self-hosted LibreTranslate offer better privacy."
                            style={{ marginBottom: '12px' }}
                        />
                        {/* <<< ЗАМЕНА: Сообщение об ошибке выбора >>> */}
                        {(selectionMode === 'invalid' || selectionMode === 'none') &&
                            invalidReason && (
                                <AntAlert
                                    message={invalidReason}
                                    type="warning" // Используем warning для невалидного выбора
                                    showIcon
                                    style={{ marginBottom: '16px' }}
                                />
                            )}
                        <div style={{ marginBottom: '16px' }}>
                            <Label htmlFor="api-select">Translation API:</Label>
                            <AntdLanguageDropdown
                                id="api-select"
                                label="Translation API"
                                options={apiOptions}
                                value={selectedApiChoice}
                                onChange={handleApiChoiceSelect}
                                disabled={isLoading}
                                placeholder="Select API"
                            />
                        </div>
                        {selectedApiChoice === 'libre' && (
                            <div
                                style={{
                                    marginBottom: '12px',
                                    padding: '8px',
                                    border: '1px solid #eee',
                                    borderRadius: 4,
                                }}
                            >
                                <Label>LibreTranslate settings</Label>
                                {!libreConfigured && (
                                    <AntAlert
                                        type="warning"
                                        showIcon
                                        message="API key recommended"
                                        description="Public servers often require a free key from portal.libretranslate.com (100k chars/month). Without it you may see rate-limit errors."
                                        style={{ marginBottom: 8, fontSize: 10 }}
                                    />
                                )}
                                {libreConfigured && libreKeyMasked && (
                                    <div style={{ fontSize: 10, color: '#666', marginBottom: 6 }}>
                                        Key saved: {libreKeyMasked}
                                    </div>
                                )}
                                {libreOriginNeedsManifest && (
                                    <AntAlert
                                        type="warning"
                                        showIcon
                                        message="Custom server URL"
                                        description="Add your host to libre-domains.local and run bun run build so manifest.json allows network access."
                                        style={{ marginBottom: 8, fontSize: 10 }}
                                    />
                                )}
                                <div style={{ marginBottom: 6 }}>
                                    <Label htmlFor="libre-url">Server URL</Label>
                                    <Input
                                        id="libre-url"
                                        size="small"
                                        placeholder={DEFAULT_LIBRE_BASE_URL}
                                        value={libreBaseUrl}
                                        onChange={(e) => setLibreBaseUrl(e.target.value)}
                                        disabled={isLoading}
                                    />
                                </div>
                                <div style={{ marginBottom: 6 }}>
                                    <Label htmlFor="libre-key">
                                        API key (optional on self-hosted)
                                    </Label>
                                    <Input.Password
                                        id="libre-key"
                                        size="small"
                                        placeholder="From portal.libretranslate.com"
                                        value={libreApiKey}
                                        onChange={(e) => setLibreApiKey(e.target.value)}
                                        disabled={isLoading}
                                    />
                                </div>
                                <AntButton
                                    size="small"
                                    onClick={handleSaveLibreSettings}
                                    disabled={isLoading}
                                >
                                    Save LibreTranslate settings
                                </AntButton>
                            </div>
                        )}
                        {selectedApiChoice === 'azure' && (
                            <div
                                style={{
                                    marginBottom: '12px',
                                    padding: '8px',
                                    border: '1px solid #eee',
                                    borderRadius: 4,
                                }}
                            >
                                <Label>Azure Translator (F0 free: 2M chars/month)</Label>
                                {azureConfigured && azureKeyMasked && (
                                    <div style={{ fontSize: 10, color: '#666', marginBottom: 6 }}>
                                        Key saved: {azureKeyMasked}
                                    </div>
                                )}
                                <div style={{ marginBottom: 6 }}>
                                    <Label htmlFor="azure-region">Region</Label>
                                    <Input
                                        id="azure-region"
                                        size="small"
                                        placeholder="e.g. westeurope"
                                        value={azureRegion}
                                        onChange={(e) => setAzureRegion(e.target.value)}
                                        disabled={isLoading}
                                    />
                                </div>
                                <div style={{ marginBottom: 6 }}>
                                    <Label htmlFor="azure-key">Subscription key</Label>
                                    <Input.Password
                                        id="azure-key"
                                        size="small"
                                        placeholder="Paste API key"
                                        value={azureKey}
                                        onChange={(e) => setAzureKey(e.target.value)}
                                        disabled={isLoading}
                                    />
                                </div>
                                <AntButton
                                    size="small"
                                    onClick={handleSaveAzureSettings}
                                    disabled={isLoading}
                                >
                                    Save Azure settings
                                </AntButton>
                            </div>
                        )}
                        {selectedApiChoice === 'mymemory' && (
                            <div
                                style={{
                                    marginBottom: '12px',
                                    padding: '8px',
                                    border: '1px solid #eee',
                                    borderRadius: 4,
                                }}
                            >
                                <Label>MyMemory contact email (optional)</Label>
                                <div style={{ fontSize: 10, color: '#666', marginBottom: 6 }}>
                                    Raises free daily limit when set.
                                </div>
                                <Input
                                    id="mymemory-email"
                                    size="small"
                                    type="email"
                                    placeholder="you@example.com"
                                    value={myMemoryEmail}
                                    onChange={(e) => setMyMemoryEmail(e.target.value)}
                                    disabled={isLoading}
                                    style={{ marginBottom: 6 }}
                                />
                                <AntButton
                                    size="small"
                                    onClick={handleSaveMyMemorySettings}
                                    disabled={isLoading}
                                >
                                    Save MyMemory email
                                </AntButton>
                            </div>
                        )}
                        {/* <<< ВОЗВРАЩАЕМ: Условный рендер выбора ЯЗЫКА ИСТОЧНИКА ПЕРЕД гридом >>> */}
                        {selectionMode !== 'multi' && showSourceLanguageSelector && (
                            <div style={{ marginBottom: '16px' }}>
                                <Label htmlFor="source-lang-select">
                                    From Language
                                    {selectedApiChoice === 'mymemory'
                                        ? ' (required)'
                                        : ' (optional)'}
                                    :
                                </Label>
                                <AntdLanguageDropdown
                                    id="source-lang-select"
                                    label="From Language (for MyMemory)" // Передаем для aria-label
                                    options={languageOptions.filter((opt) => opt.code !== 'auto')} // Фильтруем здесь
                                    value={selectedSourceLang}
                                    onChange={handleSourceLanguageSelect}
                                    disabled={isLoading}
                                    placeholder="Select source language"
                                />
                            </div>
                        )}
                        {/* <<< ИЗМЕНЕНИЕ: Показываем грид только если не мульти-режим >>> */}
                        {selectionMode !== 'multi' && (
                            <LanguageSelectorsGrid>
                                {/* <<< Оставляем только выбор ЦЕЛЕВОГО языка и БИБЛИОТЕКИ в гриде >>> */}
                                <LangDropdownContainer style={{ gridArea: 'target-lang' }}>
                                    <Label htmlFor="target-lang-select">Translate to:</Label>
                                    <AntdLanguageDropdown
                                        id="target-lang-select"
                                        label="Translate to" // Передаем для aria-label
                                        options={languageOptions} // Передаем все опции
                                        value={selectedTargetLang}
                                        onChange={handleTargetLanguageSelect}
                                        disabled={isLoading}
                                        placeholder="Select target language"
                                    />
                                </LangDropdownContainer>

                                {/* <<< Добавляем выбор библиотеки для сохранения >>> */}
                                <LangDropdownContainer style={{ gridArea: 'lib-select' }}>
                                    <Label htmlFor="target-library-select">Save to library:</Label>
                                    <Select
                                        id="target-library-select"
                                        value={selectedTargetLibraryId}
                                        onChange={(value) => {
                                            const next = value ?? NO_LIBRARY_SAVE_ID;
                                            setSelectedTargetLibraryId(next);
                                            postMessage('saveLastActiveLibraryId', {
                                                key: LAST_ACTIVE_LIBRARY_ID_KEY,
                                                value: next,
                                            });
                                        }}
                                        style={{ width: '100%' }}
                                        placeholder="Don't save"
                                        disabled={isLoading}
                                        options={[
                                            { label: "Don't save", value: NO_LIBRARY_SAVE_ID },
                                            ...selectableLibraries.map((lib) => ({
                                                label: lib.name,
                                                value: lib.id,
                                            })),
                                        ]}
                                        aria-label="Target dictionary library"
                                    />
                                </LangDropdownContainer>
                                <LangDropdownContainer style={{ gridArea: 'swap-btn' }}>
                                    <Label htmlFor="exchange-rates-toggle">
                                        Currency converter
                                    </Label>
                                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                                        <input
                                            id="exchange-rates-toggle"
                                            type="checkbox"
                                          checked={useLiveRates}
                                          onChange={(e) => {
                                              const next = e.target.checked;
                                              setUseLiveRates(next);
                                              postMessage('saveUseLiveRates', { value: next });
                                          }}
                                        />
                                        <span style={{ fontSize: 11 }}>
                                            {useLiveRates ? 'Live rates ON' : 'Converter OFF'}
                                        </span>
                                        <button
                                            disabled={!useLiveRates}
                                            onClick={() => postMessage('refreshExchangeRates')}
                                            style={{ marginLeft: '8px' }}
                                        >
                                            Refresh rates
                                        </button>
                                    </div>
                                </LangDropdownContainer>
                            </LanguageSelectorsGrid>
                        )}
                        {selectionMode === 'batch' && (
                            <div style={{ marginBottom: '16px' }}>
                                <Label>
                                    Translate {selectedNodes.length} layers to{' '}
                                    {selectedTargetLang.toUpperCase()}:
                                </Label>
                                <NodeList ref={nodeListRef}>
                                    {selectedNodes.map((node) => (
                                        <NodeListItem key={node.id}>
                                            <NodeName title={node.name}>{node.name}</NodeName>
                                        </NodeListItem>
                                    ))}
                                </NodeList>
                            </div>
                        )}
                        {selectionMode === 'multi' && (
                            <AntAlert
                                type="info"
                                showIcon
                                message="Per-layer target language"
                                description="Each selected frame or group must end with a language code in its name, e.g. Button/en/ or Card/ru/. All layers will translate to their own target language."
                                style={{ marginBottom: '16px' }}
                            />
                        )}
                        {/* Секция информации для multi mode */}
                        {selectionMode === 'multi' && (
                            <div>
                                <Label>
                                    Translate {selectedNodes.length} items to languages from layer
                                    names (/XX/):
                                </Label>
                                <NodeList ref={nodeListRef}>
                                    {selectedNodes.map((node) => (
                                        <NodeListItem key={node.id}>
                                            <NodeName title={node.name}>{node.name}</NodeName>
                                            {node.langCode && (
                                                <LangTag>{node.langCode.toUpperCase()}</LangTag>
                                            )}
                                        </NodeListItem>
                                    ))}
                                </NodeList>
                            </div>
                        )}
                        {/* Основная ошибка перевода (если не ошибка выбора) */}
                        {error && selectionMode !== 'invalid' && selectionMode !== 'none' && (
                            <AntAlert
                                message="Translation Error"
                                description={error} // Помещаем детальное сообщение в description
                                type="error"
                                showIcon
                                closable // Позволяем закрыть сообщение об ошибке
                                onClose={() => setError(null)} // Сбрасываем ошибку при закрытии
                                style={{ marginBottom: '16px' }}
                            />
                        )}
                        {/* <<< ЗАМЕНА: Используем ProgressButton >>> */}
                        <ProgressButton
                            type="primary"
                            onClick={handleTranslate}
                            disabled={!canTranslate || isLoading}
                            loading={isLoading}
                            progress={progressPercent}
                            block
                            style={{ marginBottom: isLoading ? '8px' : '8px' }}
                        >
                            {buttonText}
                        </ProgressButton>
                        {isLoading && (
                            <AntButton
                                block
                                onClick={handleCancelTranslation}
                                style={{ marginBottom: '8px' }}
                            >
                                Cancel translation
                            </AntButton>
                        )}
                        {/* <<< ЗАМЕНЯЕМ КНОПКУ ПЕРЕКЛЮЧЕНИЯ ВИДА >>> */}
                        <AntButton onClick={handleToggleViewClick} block>
                            View Dictionary
                        </AntButton>
                    </Container>
                </TranslationViewContainer>
            ) : (
                // <<< Рендерим новый вид Словаря >>>
                <DictionaryView
                    onBackClick={handleToggleViewClick}
                    onResizeRequest={handleDictionaryResizeRequest}
                    isTranslating={isLoading}
                />
            )}
        </>
    );
};

// Используем новый API React 18
const container = document.getElementById('react-page');
if (container) {
    const root = ReactDOM.createRoot(container);
    root.render(
        <React.StrictMode>
            {/* <<< Оборачиваем App в ConfigProvider с темой >>> */}
            <ConfigProvider theme={customTheme}>
                <App />
            </ConfigProvider>
        </React.StrictMode>
    );
} else {
    console.error("Target container 'react-page' not found.");
}
