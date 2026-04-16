import React, { useState, useEffect, useCallback, useRef } from 'react';
import ReactDOM from 'react-dom/client';
import styled from '@emotion/styled';
import { Global, css } from '@emotion/react';
import 'antd/dist/reset.css';
import { Button as AntButton, Alert as AntAlert, ConfigProvider, Select } from 'antd';
import { AntdLanguageDropdown } from './components/LanguageDropdown';
import { ProgressButton } from './components/ProgressButton';
// <<< Импортируем утилиты уведомлений >>>
import { showErrorNotification } from './utils/notifications';
import type { LanguageOption } from './language-types';
import { TRANSLATOR_UI_SIZE, DICTIONARY_UI_MEDIUM, DICTIONARY_UI_LARGE } from './ui-sizes';
import { DictionaryView } from './components/DictionaryView';
import { SelectedNodeInfo, SelectionMode } from './selection-handler';

export type { LanguageOption };

export const languageOptions: LanguageOption[] = [
    { name: 'English', code: 'en' },
    { name: 'Russian', code: 'ru' },
    { name: 'Estonian', code: 'et' },
    { name: 'German', code: 'de' },
    { name: 'French', code: 'fr' },
    { name: 'Spanish', code: 'es' },
    { name: 'Italian', code: 'it' },
    { name: 'Portuguese', code: 'pt' },
    { name: 'Japanese', code: 'ja' },
    { name: 'Kazakh', code: 'kk' },
    { name: 'Korean', code: 'ko' },
    { name: 'Chinese (Simp)', code: 'zh-CN' },
    { name: 'Polish', code: 'pl' },
    { name: 'Turkish', code: 'tr' },
    { name: 'Ukrainian', code: 'uk' },
    // Добавьте другие языки по мере необходимости
];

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
      borderRadiusLG: 2,         // Небольшое скругление (0 выглядит грубо)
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
        "target-lang target-lang" // <<< Теперь целевой занимает всю ширину?
        "lib-select lib-select"
        "swap-btn swap-btn"; // Кнопка Swap пока не используется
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
  const [multiProgressInfo, setMultiProgressInfo] = useState<{ mainProcessed: number; mainTotal: number; currentNodeName?: string } | null>(null);

  const [selectionMode, setSelectionMode] = useState<SelectionMode>('none');
  const [selectedNodes, setSelectedNodes] = useState<SelectedNodeInfo[]>([]);
  const [invalidReason, setInvalidReason] = useState<string | null>(null);
  const [activeApiChoice, setActiveApiChoice] = useState<string>('google'); // Добавили состояние для API
  
  // <<< НОВЫЕ СОСТОЯНИЯ для переключения видов >>>
  type AppView = 'translate' | 'dictionary';
  const [currentView, setCurrentView] = useState<AppView>('translate');

  // Refs для дропдаунов
  // const targetDropdownRef = useRef<HTMLDivElement>(null); 
  // const sourceDropdownRef = useRef<HTMLDivElement>(null); 

  // <<< Новые состояния для списка и выбора библиотеки >>>
  const [selectableLibraries, setSelectableLibraries] = useState<SimpleLibraryInfo[]>([]);
  const [selectedTargetLibraryId, setSelectedTargetLibraryId] = useState<string | null>(null);
  // <<< Флаг, что сохраненный ID библиотеки был загружен >>>
  const [loadedSavedLibraryId, setLoadedSavedLibraryId] = useState(false);

  // <<< Ref и таймер для автоскрытия скроллбара NodeList >>>
  const nodeListRef = useRef<HTMLUListElement>(null);
  const nodeListScrollTimeoutRef = useRef<number | null>(null);

  // --- Отправка сообщений в Figma --- 
  const postMessage = useCallback((type: string, payload?: any) => {
    parent.postMessage({ pluginMessage: { type, ...payload } }, '*');
  }, []);

  // --- Обработчики событий от Figma --- 
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      const { type, payload, ...rest } = event.data.pluginMessage || {}; // <<< Деструктурируем payload
      console.log('[UI] Received message:', type, payload, rest); // <<< Логируем payload

      // --- ДОБАВЛЯЕМ ПРОВЕРКУ ---
      // Обрабатываем сообщения только если активен вид \'translate\'
      if (currentView === 'translate') {
          const messagePayload = payload; // Используем payload для консистентности

          switch (type) {
        case 'updateState':
              console.log(`[UI updateState] Received mode: ${messagePayload.mode}, API: ${messagePayload.apiChoice}`, messagePayload); 
          // Обновляем выбор API
              setActiveApiChoice(messagePayload.apiChoice || 'google');
              setSelectionMode(messagePayload.mode);
              setSelectedNodes(messagePayload.nodes || []);
              setInvalidReason(messagePayload.reason || null);
          
          // <<< Обновляем выбранный ЦЕЛЕВОЙ язык (только код) >>>
              const newTargetLangCode = messagePayload.targetLang || 'en';
          setSelectedTargetLang(newTargetLangCode);
          // Сбрасываем исходный язык при смене режима
          setSelectedSourceLang('auto'); 
          
          // Сбрасываем состояние загрузки/ошибок/открытых дропдаунов
          setIsLoading(false);
          setError(null);
          setProgress(null);
          setMultiProgressInfo(null);
          break;
        case 'progressUpdate':
              console.log(`[UI progressUpdate] Received:`, messagePayload); // Добавим лог
              setProgress(messagePayload);
          setError(null); // Сбрасываем ошибку при получении прогресса
          setIsLoading(true);
          break;
        case 'multiProgressUpdate': // Новый тип прогресса
                console.log(`[UI multiProgressUpdate] Received:`, messagePayload); // Добавим лог
                setMultiProgressInfo(messagePayload);
            setError(null);
            setIsLoading(true);
            setProgress(null); // Убираем старый прогресс
            break;
        case 'translationError':
              console.log(`[UI translationError] Received:`, messagePayload); // Добавим лог
              setError(messagePayload || 'An unknown error occurred.');
          setIsLoading(false);
          setProgress(null);
          setMultiProgressInfo(null);
          break;
        case 'translationComplete':
          console.log(`[UI translationComplete] Received`); // Добавим лог
          setIsLoading(false);
          setProgress(null);
          setMultiProgressInfo(null);
          setError(null);
          break;
        // <<< Обработчик для простого списка библиотек >>>
        case 'libraryListSimpleUpdate':
                const libs = messagePayload as SimpleLibraryInfo[] || [];
            setSelectableLibraries(libs);
                // <<< Если сохраненный ID еще не загружен, и есть библиотеки, пробуем его установить >>>
                // Проверяем payload, чтобы убедиться, что это массив, перед использованием .some
                if (!loadedSavedLibraryId && Array.isArray(messagePayload) && messagePayload.length > 0 && selectedTargetLibraryId) {
                    const exists = messagePayload.some((lib: SimpleLibraryInfo) => lib.id === selectedTargetLibraryId);
                    if (!exists) {
                        console.log(`[UI] Saved library ID ${selectedTargetLibraryId} not found in updated list. Resetting selection.`);
                        setSelectedTargetLibraryId(null); // Сбрасываем, если сохраненный ID невалиден
            }
        }
        break;
        case 'setLastSelectedLibrary':
                // <<< НОВЫЙ ОБРАБОТЧИК >>>
                const lastSelectedLibId = messagePayload; // <<< Исправлено: messagePayload (payload это сам ID)
                console.log(`[UI] Received last selected library ID: ${lastSelectedLibId}`);
                if (!loadedSavedLibraryId && lastSelectedLibId) { // Устанавливаем только если еще не загрузили/не выбрали вручную и ID не null
                    // Проверяем, есть ли такой ID в уже загруженном списке (на всякий случай)
                    const libraryExists = selectableLibraries.some(lib => lib.id === lastSelectedLibId);
                    if (libraryExists) {
                        setSelectedTargetLibraryId(lastSelectedLibId);
                        console.log(`[UI] Setting last selected library ID from storage: ${lastSelectedLibId}`);
                    } else {
                        // Если ID нет в списке, но он пришел, возможно список еще не загрузился.
                        // Сохраняем ID, чтобы попытаться установить его, когда список обновится.
                        // Важно: Если ID некорректен, он сбросится при обновлении списка выше.
                        setSelectedTargetLibraryId(lastSelectedLibId);
                        console.log(`[UI] Setting potential last selected library ID (will verify on list update): ${lastSelectedLibId}`);
                    }
                }
                // Отмечаем, что пытались загрузить/обработать сохраненный ID
            setLoadedSavedLibraryId(true);
            break;
            case 'dictionaryError':
                // Отображаем ошибку словаря (можно сделать более специфично)
                showErrorNotification(messagePayload || 'Dictionary operation failed'); // <<< Исправлено: messagePayload
                break;
            // --- Конец обработчиков словаря ---
        default:
                 console.log(`[UI Main View] Ignoring message type: ${type}`);
              break;
          }
      // --- ДОБАВЛЯЕМ ELSE ---
      } else {
          // Если вид не 'translate', просто логируем, что сообщение игнорируется здесь
          console.log(`[UI Main Listener] Ignoring message type '${type}' because current view is '${currentView}'.`);
      }
      // --- КОНЕЦ ИЗМЕНЕНИЙ ---
    };

    // Удаляем обработчик клика вне дропдаунов
    // document.addEventListener('mousedown', handleClickOutside);

    window.addEventListener('message', handleMessage);
    // ...
    return () => {
      window.removeEventListener('message', handleMessage);
      // document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [currentView, loadedSavedLibraryId, selectedTargetLibraryId, selectableLibraries]); // Добавляем зависимости

  // <<< ДОБАВЛЯЕМ: Отправка uiReady при монтировании >>>
  useEffect(() => {
      console.log("[UI] Component mounted, sending uiReady.");
      postMessage('uiReady');
  }, [postMessage]); // Зависимость от postMessage, чтобы он был определен

  // <<< Запрашиваем список библиотек И сохраненный выбор при монтировании >>>
  useEffect(() => {
      console.log("[UI] Requesting simple library list AND last selected library ID.");
      postMessage('getLibraryListSimple');
      // postMessage('getLastSelectedLibrary'); // <<< УДАЛЯЕМ старый вызов
      // <<< Вместо этого DictionaryView запросит свой ID сам >>>
  }, []);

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
  const handleTargetLanguageSelect = (value: string) => {
    setSelectedTargetLang(value); // value - это код языка
    postMessage('saveLastLanguage', { payload: value }); // Сохраняем код
  };

  const handleSourceLanguageSelect = (value: string) => {
      setSelectedSourceLang(value); // value - это код языка
      // Не нужно сохранять исходный язык
  };

  const handleTranslate = () => {
    setIsLoading(true);
    setError(null);
    setProgress(null);
    setMultiProgressInfo(null);
    
    // <<< ИСПРАВЛЕНИЕ: Определяем тип сообщения и payload в зависимости от режима >>>
    if (selectionMode === 'single' && selectedNodes.length > 0) {
        const nodeInfo = selectedNodes[0];
        const payload: { nodeInfo: SelectedNodeInfo; targetLang: string; sourceLang?: string; targetLibraryId?: string | undefined } = {
            nodeInfo: nodeInfo,
            targetLang: selectedTargetLang,
            sourceLang: selectedSourceLang,
        };
        
        if (activeApiChoice === 'mymemory') {
            if (selectedSourceLang === 'auto') {
                 setError('MyMemory API requires a specific source language. Please select one.');
                 setIsLoading(false);
                 return; // Прерываем отправку
            }
            payload.sourceLang = selectedSourceLang;
        }
        
        console.log(`[UI] Sending translateSingle for node: ${nodeInfo.name}`);
        payload.targetLibraryId = selectedTargetLibraryId !== null ? selectedTargetLibraryId : undefined;
        // Передаём флаг использования конвертера валют
        (payload as any).useLiveRates = useLiveRates;
        postMessage('translateSingle', { payload }); 
        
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
        payload.targetLibraryId = selectedTargetLibraryId !== null ? selectedTargetLibraryId : undefined;
        (payload as any).useLiveRates = useLiveRates;
        postMessage('translateMulti', { payload });
        
    } else {
        // Эта ситуация не должна возникать, если кнопка заблокирована правильно,
        // но добавим проверку на всякий случай
        console.error('[UI] handleTranslate called in unexpected state:', selectionMode, selectedNodes);
        setError('Cannot translate in the current state.');
        setIsLoading(false);
    }
  };

  const handleToggleViewClick = () => {
      const nextView = currentView === 'translate' ? 'dictionary' : 'translate';
      setCurrentView(nextView);
      
      // <<< Изменяем размер и запрашиваем данные для словаря / возвращаем размер для переводчика >>>
      if (nextView === 'dictionary') {
          console.log("[UI] Switched to Dictionary view. Resizing..."); // <<< Убираем & Requesting data...
          postMessage('resizeUI', { payload: { ...DICTIONARY_UI_MEDIUM } }); 
      } else {
          console.log("[UI] Switched back to Translator view. Resizing...");
          postMessage('resizeUI', { payload: { ...TRANSLATOR_UI_SIZE } });
          // <<< Добавляем запрос на обновление списка библиотек >>>
          console.log("[UI] Requesting updated library list after switching back.");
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
  const canTranslate = selectionMode === 'single' || selectionMode === 'multi';
  const showSourceLanguageSelector = activeApiChoice === 'mymemory' && selectionMode === 'single';
  
  let buttonText = 'Translate';
  if (selectionMode === 'multi') buttonText = 'Translate All';
  
  let progressPercent = 0;
  if (isLoading) {
      if (multiProgressInfo && multiProgressInfo.mainTotal > 0) {
          const percent = Math.round((multiProgressInfo.mainProcessed / multiProgressInfo.mainTotal) * 100);
          progressPercent = percent;
          if (multiProgressInfo.currentNodeName && multiProgressInfo.mainProcessed < multiProgressInfo.mainTotal) {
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
  // ЛОГ 4: Состояние перед рендерингом
  console.log(`[UI Render] Current selectionMode: ${selectionMode}`);

  return (
    <>
      <Global styles={[globalStyles, scrollbarStyles]} />
      {/* Используем корневой Container или напрямую рендерим виды */} 
      {currentView === 'translate' ? (
          // <<< Оборачиваем существующий UI перевода >>>
          <TranslationViewContainer>
              <Container> {/* Старый контейнер с паддингами */} 
                  {/* <<< ЗАМЕНА: Сообщение об ошибке выбора >>> */} 
                  {(selectionMode === 'invalid' || selectionMode === 'none') && invalidReason && (
                      <AntAlert 
                          message={invalidReason} 
                          type="warning" // Используем warning для невалидного выбора
                          showIcon 
                          style={{ marginBottom: '16px' }}
                      />
                  )}

                  {/* <<< ВОЗВРАЩАЕМ: Условный рендер выбора ЯЗЫКА ИСТОЧНИКА ПЕРЕД гридом >>> */}
                  {selectionMode !== 'multi' && showSourceLanguageSelector && (
                      <div style={{ marginBottom: '16px' }}> 
                          <Label htmlFor="source-lang-select">From Language (for MyMemory):</Label>
                          <AntdLanguageDropdown
                              id="source-lang-select"
                              label="From Language (for MyMemory)" // Передаем для aria-label
                              options={languageOptions.filter(opt => opt.code !== 'auto')} // Фильтруем здесь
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
                                  value={selectedTargetLibraryId} // <<< Используем новое состояние
                                  onChange={(value) => {
                                     setSelectedTargetLibraryId(value);
                                     // postMessage('saveLastSelectedLibrary', { libraryId: value }); // <<< УДАЛЯЕМ старый вызов
                                     // <<< Сохраняем новый выбор с помощью нового сообщения >>>
                                     postMessage('saveLastActiveLibraryId', { key: 'lastActiveDictionaryLibraryId', value }); 
                                  }} 
                                  style={{ width: '100%' }}
                                  placeholder="Select library (optional)" // <<< Уточняем плейсхолдер
                                  disabled={isLoading || selectableLibraries.length === 0} // <<< Дизейблим если нет библиотек
                                  options={selectableLibraries.map(lib => ({ label: lib.name, value: lib.id }))}
                                  aria-label="Target dictionary library"
                                  allowClear // <<< Разрешаем сброс значения (будет сохранять в __auto_cached__) >>>
                                  onClear={() => {
                                      setSelectedTargetLibraryId(null);
                                      // postMessage('saveLastSelectedLibrary', { libraryId: null }); // <<< Сохраняем null
                                  }} 
                              />
                          </LangDropdownContainer>
                      <LangDropdownContainer style={{ gridArea: 'swap-btn' }}>
                          <Label htmlFor="exchange-rates-toggle">Currency converter</Label>
                          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                              <input id="exchange-rates-toggle" type="checkbox" checked={useLiveRates} onChange={(e) => setUseLiveRates(e.target.checked)} />
                              <span style={{ fontSize: 11 }}>{useLiveRates ? 'Live rates ON' : 'Converter OFF'}</span>
                              <button disabled={!useLiveRates} onClick={() => postMessage('refreshExchangeRates') } style={{ marginLeft: '8px' }}>Refresh rates</button>
                          </div>
                      </LangDropdownContainer>
                      </LanguageSelectorsGrid>
                  )}

                  {/* Секция информации для multi mode */} 
                  {selectionMode === 'multi' && (
                      <div>
                          <Label>Translate {selectedNodes.length} items to languages from layer names (/XX/):</Label>
                          <NodeList ref={nodeListRef}>
                            {selectedNodes.map(node => (
                              <NodeListItem key={node.id}>
                                <NodeName title={node.name}>{node.name}</NodeName>
                                {node.langCode && <LangTag>{node.langCode.toUpperCase()}</LangTag>}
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
                      loading={isLoading} // Передаем isLoading
                      progress={progressPercent} // <<< Передаем вычисленный процент
                      block // Растягиваем на всю ширину
                      style={{ marginBottom: '8px' }} // Добавляем нижний отступ
                  >
                      {buttonText} {/* Обновляем текст кнопки */} 
                  </ProgressButton>
                  
                  {/* <<< ЗАМЕНЯЕМ КНОПКУ ПЕРЕКЛЮЧЕНИЯ ВИДА >>> */} 
                  <AntButton 
                      onClick={handleToggleViewClick} 
                      disabled={isLoading}
                      block // Растягиваем на всю ширину
                  >
                      View Dictionary 
                  </AntButton>
              </Container>
           </TranslationViewContainer>
      ) : ( 
          // <<< Рендерим новый вид Словаря >>>
          <DictionaryView 
              onBackClick={handleToggleViewClick} 
              onResizeRequest={handleDictionaryResizeRequest}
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