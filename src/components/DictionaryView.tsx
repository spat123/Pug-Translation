import React, { useState, useMemo, useEffect, useRef } from 'react';
import styled from '@emotion/styled';
import { Global, css } from '@emotion/react';
// <<< Импортируем компоненты Ant Design и иконку >>>
import { Table, Button as AntButton, Space, Tag, Typography, Button, Spin, Alert, Radio, Input, Select, Layout, Tooltip, Popconfirm, ConfigProvider, theme } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { ArrowLeftOutlined, SearchOutlined, PlusOutlined, DeleteOutlined, MenuFoldOutlined, MenuUnfoldOutlined } from '@ant-design/icons';
// <<< Импортируем новый компонент и типы >>>
import { LibrarySidebar, LibraryInfo } from './LibrarySidebar';
// <<< Импортируем languageOptions >>>
import { languageOptions } from '../ui';
// <<< Импортируем хук useDebounce >>>
import { useDebounce } from '../utils/useDebounce';
// <<< Импортируем типы из хранилища >>>
import { ConceptEntry } from '../dictionary-storage'; // Импортируем новый тип
// <<< Определяем новые типы для данных таблицы >>>
// Удаляем старый TableRowData
/*
interface TableRowData {
    key: string; // Исходный текст (ключ)
    translations: { [langCode: string]: string };
}
*/

// Новый тип для строки таблицы, представляющей понятие
interface ConceptRowData {
    conceptUUID: string; // Ключ строки
    [langCode: string]: string | undefined; // Динамические поля для языков + UUID
}

// <<< Добавляем тип для координат редактируемой ячейки >>>
interface EditingCellCoords {
    // key: string; // Заменяем key на conceptUUID
    conceptUUID: string;
    langCode: string | 'conceptUUID'; // Используем 'conceptUUID' для идентификации колонки понятия
}

const { Sider, Content } = Layout;

// <<< Функция для отправки сообщений в code.ts >>>
const postMessage = (type: string, payload?: any) => {
    parent.postMessage({ pluginMessage: { type, ...payload } }, '*');
};

// Constant for clientStorage key
const LAST_ACTIVE_LIBRARY_ID_KEY = 'lastActiveDictionaryLibraryId';

// <<< Добавляем тип для пресетов размера >>>
export type DictionarySizePreset = 'medium' | 'large';

// <<< Копируем стили скроллбара из ui.tsx >>>
const scrollbarStyles = css`
  /* Стиль самого скроллбара - Глобальный (НЕ для таблицы antd) */
  ::-webkit-scrollbar {
    width: 9px; /* Чуть шире */
    height: 9px; /* Чуть шире */
  }

  /* Стиль трека (фона) скроллбара - Глобальный (НЕ для таблицы antd) */
  ::-webkit-scrollbar-track {
    background: #f1f1f1; /* Добавляем светлый фон трека */
    border-radius: 5px; /* Скругляем углы трека */
  }

  /* Стиль ползунка скроллбара - Глобальный (НЕ для таблицы antd) */
  ::-webkit-scrollbar-thumb {
    background-color: rgba(0, 0, 0, 0.35); /* Делаем немного заметнее по умолчанию */
    border-radius: 5px; /* Полностью скругленные концы */
    transition: background-color 0.2s ease-in-out; /* Плавный переход цвета */
  }

  /* Стиль ползунка при наведении - Глобальный (НЕ для таблицы antd) */
  ::-webkit-scrollbar-thumb:hover {
    background-color: rgba(0, 0, 0, 0.55); /* Еще темнее при наведении */
  }

  /* --- Стили для скроллбара таблицы Ant Design через стандартные свойства --- */
 
  /* Делаем тонким и задаем цвета по умолчанию */
  .ant-table-wrapper .ant-table-body {
    scrollbar-width: thin;
    /* thumb track - используем цвета, похожие на ::-webkit-scrollbar-thumb */
    /* Трек делаем чуть светлее фона #f1f1f1 */
    scrollbar-color: rgba(0, 0, 0, 0.4) #f9f9f9; 
  }

  /* --- Применяем те же -webkit- стили к скроллбару таблицы Ant Design для единообразия --- */
  .ant-table-wrapper .ant-table-body::-webkit-scrollbar {
    width: 9px;
    height: 9px;
  }

  .ant-table-wrapper .ant-table-body::-webkit-scrollbar-track {
    background: #f1f1f1;
    border-radius: 5px;
  }

  .ant-table-wrapper .ant-table-body::-webkit-scrollbar-thumb {
    background-color: rgba(0, 0, 0, 0.35);
    border-radius: 5px;
    transition: background-color 0.2s ease-in-out;
  }

  .ant-table-wrapper .ant-table-body::-webkit-scrollbar-thumb:hover {
    background-color: rgba(0, 0, 0, 0.55);
  }
  
`;

// Добавим глобальные стили для инпута в редактировании ячейки
const cellEditInputStyles = css`
  .cell-edit-input.ant-input {
    border: none !important;
    box-shadow: none !important;
    background-color: transparent !important;
    padding: 0 !important;
  }
  .cell-edit-input.ant-input:focus {
    border: none !important;
    box-shadow: none !important;
  }
`;

// Настройка стилей ячеек и ховера
const cellStyles = css`
  /* Стили для ячеек таблицы */
  .dictionary-table .ant-table-cell {
    position: relative;
    transition: all 0.2s;
    padding: 4px !important;
  }
  
  /* Ховер на уровне ячейки таблицы */
  .dictionary-table .ant-table-cell:hover {
    outline: 1px solid #1890ff;
    z-index: 20;
  }
  
  /* Стиль ячейки в режиме редактирования */
  .dictionary-table .ant-table-cell.editing {
    outline: 1px solid #1890ff;
    z-index: 2;
  }
  
  /* Стили для внутреннего контейнера содержимого */
  .dictionary-table .cell-wrapper {
    min-height: 22px;
    cursor: pointer;
  }
`;

// --- Стилизованные компоненты ---
const DictionaryViewContainer = styled(Layout)`
  height: 100%;
  background: #fff;
`;

const MainContent = styled(Content)`
  padding: 12px; // <<< Уменьшаем padding
  display: flex;
  flex-direction: column;
  overflow: auto;
  /* font-size: 10px; // <<< Убираем явный font-size, доверяем antd compact */
`;

const TitleContainer = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px; // <<< Уменьшаем margin
   max-height: 32px;
`;

const TitleGroup = styled.div`
    display: flex;
    align-items: center;
    gap: 6px; // <<< Уменьшаем gap
`;

const PlaceholderText = styled.div`
  flex-grow: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #888;
  border: 1px dashed #ccc;
  border-radius: 4px;
  min-height: 150px;
`;

const ToolbarContainer = styled.div`
    margin-bottom: 12px; // <<< Уменьшаем margin
    display: flex;
    gap: 6px; // <<< Уменьшаем gap
    align-items: center;
    /* flex-wrap: wrap; // <<< Убираем перенос */
`;

const SearchInput = styled(Input)`
    max-width: 45%; // <<< Уменьшаем максимальную ширину
`;

const SiderToggleButton = styled(Button)`
    width: 40px;
    height: 32px;
    margin-right: 8px;
`;

// <<< Новый styled-component для кнопок выбора размера >>>
const SizeSelectorRadioGroup = styled(Radio.Group)`
  .ant-radio-button-wrapper {
   padding: 0 6px; 
   }
`;

// <<< НОВЫЙ СТИЛЬ для кастомного оверлея >>>
const CustomLangOverlay = styled.div`
  position: absolute;
  background-color: white;
  border: 1px solid #d9d9d9;
  border-radius: 6px;
  padding: 8px; // <<< Уменьшаем padding
  box-shadow: 0 3px 6px -4px rgba(0, 0, 0, 0.12), 0 6px 16px 0 rgba(0, 0, 0, 0.08), 0 9px 28px 8px rgba(0, 0, 0, 0.05);
  z-index: 1050; // Должен быть выше других элементов
  display: flex;
  flex-direction: column;
  gap: 6px; // <<< Уменьшаем gap
`;

// --- Пропсы компонента ---
interface DictionaryViewProps {
    onBackClick?: () => void;
    onResizeRequest?: (sizePreset: DictionarySizePreset) => void;
}

// --- Компонент ---
export const DictionaryView: React.FC<DictionaryViewProps> = ({
    onBackClick = () => console.log('Back requested'),
    onResizeRequest = (preset) => console.log('Resize requested:', preset),
}) => {
    // --- Состояния --- 
    const [currentSize, setCurrentSize] = React.useState<DictionarySizePreset>('medium');
    const [searchText, setSearchText] = useState('');
    const [isLoading, setIsLoading] = useState<boolean>(false);
    const [error, setError] = useState<string | null>(null);
    const [libraryInfo, setLibraryInfo] = useState<{id: string, name: string}[]>([]); 
    const [activeLibraryId, setActiveLibraryId] = useState<string | null>(null);
    const [siderCollapsed, setSiderCollapsed] = useState(true);
    const [currentLangs, setCurrentLangs] = useState<string[]>([]); // Список языков-колонок (остается)
    const [lastActiveId, setLastActiveId] = useState<string | null>(null); // <<< ВОТ ПРАВИЛЬНОЕ
    // <<< НОВОЕ СОСТОЯНИЕ: Флаг, что ID был загружен >>>
    const [lastActiveIdLoaded, setLastActiveIdLoaded] = useState<boolean>(false);
    // const [tableData, setTableData] = useState<TableRowData[]>([]); // <<< УДАЛЕНО
    // const [currentKeys, setCurrentKeys] = useState<string[]>([]); // <<< УДАЛЕНО

    // <<< НОВОЕ СОСТОЯНИЕ для хранения понятий >>>
    const [currentConcepts, setCurrentConcepts] = useState<ConceptEntry | null>(null);

    // <<< Добавляем "отложенное" состояние для поиска >>>
    const debouncedSearchText = useDebounce(searchText, 300); // Задержка 300 мс

    // <<< ВОЗВРАЩАЕМ состояние для выбранного языка >>>
    const [selectedNewLang, setSelectedNewLang] = useState<string | null>(null);

    // <<< НОВЫЕ СОСТОЯНИЯ для кастомного оверлея >>>
    const [customLangOverlayVisible, setCustomLangOverlayVisible] = useState(false);
    const [customLangOverlayPosition, setCustomLangOverlayPosition] = useState<{ top: number; left: number } | null>(null);
    const [editingCell, setEditingCell] = useState<EditingCellCoords | null>(null);
    // <<< НОВОЕ СОСТОЯНИЕ: Координаты ячейки, которая сохраняется >>>
    const [savingCellCoords, setSavingCellCoords] = useState<EditingCellCoords | null>(null);
    // <<< НОВОЕ СОСТОЯНИЕ: UUID Понятия, которое удаляется >>>
    const [deletingConceptId, setDeletingConceptId] = useState<string | null>(null);
    // <<< НОВОЕ СОСТОЯНИЕ: Флаг добавления языка >>>
    const [isAddingLang, setIsAddingLang] = useState<boolean>(false);
    // <<< НОВОЕ СОСТОЯНИЕ: Флаг создания понятия >>>
    const [isCreatingConcept, setIsCreatingConcept] = useState<boolean>(false);
    // <<< УДАЛЯЕМ СОСТОЯНИЕ ДЛЯ КОНТЕКСТНОГО МЕНЮ >>>
    // const [rowContextMenu, setRowContextMenu] = useState<{ ... }>();

    // <<< НОВЫЙ REF для MainContent >>>
    const mainContentRef = useRef<HTMLDivElement>(null);
    // <<< НОВЫЕ REF'ы для кнопки и оверлея >>>
    const addLangButtonRef = useRef<HTMLButtonElement>(null);
    const customLangOverlayRef = useRef<HTMLDivElement>(null);

    // <<< РЕФ для хранения ID последнего запроса начальных данных >>>
    const currentRequestIdRef = useRef<string | null>(null);

    // <<< Добавляем хук для контроля анимации появления таблицы >>>
    const [tableVisible, setTableVisible] = useState(false);

    // <<< Добавляем состояние для расширенного контроля прелоадера >>>
    const [showLoader, setShowLoader] = useState(false);

    // <<< Добавляем эффект для управления прелоадером и таблицей >>>
    useEffect(() => {
        let loaderTimer: number;
        let tableTimer: number;
        
        // Показываем прелоадер только при первой загрузке или смене библиотеки
        if ((isLoading && !currentConcepts) || (activeLibraryId && !currentConcepts)) {
            // Данные загружаются - показываем прелоадер немедленно
            setShowLoader(true);
            setTableVisible(false);
        } else if (!isLoading && currentConcepts) {
            // Данные загружены - продолжаем показывать прелоадер еще немного
            loaderTimer = setTimeout(() => {
                setShowLoader(false);
            }, 800); // Прелоадер показывается еще 800мс после загрузки
            
            // Задержка перед показом таблицы (прелоадер + свое время)
            tableTimer = setTimeout(() => {
                setTableVisible(true);
            }, 900); // 800мс (прелоадер) + 100мс на плавное появление
        }
        
        return () => {
            clearTimeout(loaderTimer);
            clearTimeout(tableTimer);
        };
    }, [isLoading, currentConcepts, activeLibraryId]);

    // <<< Загрузка библиотек и последнего активного ID при монтировании >>>
    useEffect(() => {
        // <<< Локальная переменная для отслеживания монтирования ЭТОГО ЗАПУСКА эффекта >>>
        // let isEffectMounted = true; // <<< УДАЛЯЕМ isEffectMounted >>>
        
        // <<< Генерируем ID для этого запуска запроса >>>
        const requestId = `init-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
        currentRequestIdRef.current = requestId; // Сохраняем ID текущего (последнего) запроса

        console.log(`[DictionaryView Initial Fetch Effect #${requestId}] Running...`);

        // <<< Временный обработчик сообщений ТОЛЬКО для этого эффекта >>>
        const initialMessageHandler = (event: MessageEvent) => {
            const { type, requestId: responseRequestId, ...payload } = event.data.pluginMessage || {}; // <<< Извлекаем requestId из ответа

            // <<< Проверяем, соответствует ли ID ответа ID последнего запроса >>>
            if (responseRequestId !== currentRequestIdRef.current) {
                console.log(`[DictionaryView Initial Fetch Handler #${requestId}] Ignoring stale response (req: ${responseRequestId}, current: ${currentRequestIdRef.current}) for type: ${type}`);
                return; // Игнорируем ответ от старого запроса
            }

            // Если ID совпадает, обрабатываем сообщение
            if (type === 'dictionaryLibrariesResponse') {
                const libraries = payload?.libraries as LibraryInfo[];
                console.log(`[DictionaryView Initial Fetch Handler #${requestId}] Received libraries:`, libraries);
                setLibraryInfo(libraries || []);
            } else if (type === 'lastActiveLibraryIdResponse') {
                const value = payload?.value;
                console.log(`[DictionaryView Initial Fetch Handler #${requestId}] Received last active library ID: ${value}`);
                setLastActiveId(value ?? null);
                setLastActiveIdLoaded(true);
            }
        };

        // Добавляем временный обработчик
        window.addEventListener('message', initialMessageHandler);
        
        // Запрашиваем данные, передавая ID запроса
        console.log(`[DictionaryView Initial Fetch Effect #${requestId}] Requesting initial data...`);
        postMessage('getDictionaryLibraries', { requestId }); // <<< Передаем ID
        postMessage('getLastActiveLibraryId', { key: LAST_ACTIVE_LIBRARY_ID_KEY, requestId }); // <<< Передаем ID

        // <<< Функция очистки >>>
        return () => {
            console.log(`[DictionaryView Initial Fetch Effect #${requestId}] Cleanup triggered.`);
            // isEffectMounted = false; // <<< УДАЛЯЕМ isEffectMounted >>>
            // Удаляем временный обработчик
            window.removeEventListener('message', initialMessageHandler);
            // <<< Не сбрасываем currentRequestIdRef.current здесь, он должен хранить ID последнего ЗАПУСКА >>>
        };
    }, []); // Пустой массив зависимостей для вызова только при монтировании

    // <<< Загрузка данных для выбранной библиотеки >>>
    useEffect(() => {
        if (activeLibraryId) {
            console.log(`[DictionaryView] Active library changed: ${activeLibraryId}. Fetching data...`);
            setIsLoading(true);
            setError(null);
            setCurrentConcepts(null); // Сбрасываем понятия при смене библиотеки
            setCurrentLangs([]); // Сбрасываем языки
            // Запрашиваем понятия и языки для новой библиотеки
            postMessage('getDictionaryConcepts', { libraryId: activeLibraryId });
            postMessage('getDictionaryLanguages', { libraryId: activeLibraryId });
        } else {
            console.log('[DictionaryView] No active library selected.');
            setCurrentConcepts(null);
                setCurrentLangs([]);
            setIsLoading(false);
        }
    }, [activeLibraryId]); 

    // <<< Обработка клика вне оверлея >>>
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            // --- НОВАЯ ПРОВЕРКА: Игнорируем клики внутри Antd Select Dropdown --- 
            const targetElement = event.target as Element;
            // Проверяем, был ли клик внутри выпадающего списка Select (который рендерится в портале)
            if (targetElement.closest('.ant-select-dropdown')) {
                 console.log('[DictionaryView Custom Overlay] Click inside Select dropdown detected, ignoring.');
                 return; // Не закрывать оверлей, если клик был в выпадающем списке
            }
            // ---------------------------------------------------------------------
            
            // Закрываем, если клик НЕ по оверлею И НЕ по кнопке открытия
            if (
                customLangOverlayVisible &&
                customLangOverlayRef.current && 
                !customLangOverlayRef.current.contains(event.target as Node) &&
                addLangButtonRef.current &&
                !addLangButtonRef.current.contains(event.target as Node)
            ) {
                console.log('[DictionaryView Custom Overlay] Closing due to outside click.');
                setCustomLangOverlayVisible(false);
            }
        };

        // Добавляем слушатель при монтировании и когда оверлей видим
        if (customLangOverlayVisible) {
            document.addEventListener('mousedown', handleClickOutside);
        }

        // Убираем слушатель при размонтировании или когда оверлей скрыт
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, [customLangOverlayVisible]); // Зависим только от видимости оверлея

    // <<< Обработка сообщений от code.ts >>>
    useEffect(() => {
        const handleMessage = (event: MessageEvent) => {
            const { type, ...payload } = event.data.pluginMessage || {};
            console.log('[DictionaryView] Received message:', type, payload);

            switch (type) {
                // <<< НОВЫЙ ОБРАБОТЧИК для получения ID из clientStorage >>>
                case 'lastActiveLibraryIdResponse':
                    // <<< УДАЛЯЕМ ПРОВЕРКУ isMounted, т.к. обрабатывается в другом useEffect >>>
                    // const value = payload?.value;
                    // console.log(`[DictionaryView] Received last active library ID: ${value}`);
                    // if (isMounted.current) { ... }
                    break; // Этот кейс больше не нужен здесь
                case 'dictionaryLibrariesResponse':
                    // <<< УДАЛЯЕМ ПРОВЕРКУ isMounted, т.к. обрабатывается в другом useEffect >>>
                    // const libraries = payload?.libraries as LibraryInfo[];
                    // console.log(`[DictionaryView] Received libraries:`, libraries);
                    // if (isMounted.current) { ... }
                    break; // Этот кейс больше не нужен здесь
                 // <<< УДАЛЯЕМ СТАРЫЕ ОБРАБОТЧИКИ >>>
                /*
                case 'dictionaryKeysResponse': ...
                case 'dictionaryTranslationsResponse': ...
                case 'dictionaryAllTranslationsResponse': ...
                */
                // <<< НОВЫЕ ОБРАБОТЧИКИ для понятий и языков >>>
                case 'dictionaryConceptsResponse':
                    console.log(`[DictionaryView handleMessage] Received dictionaryConceptsResponse for ${payload.libraryId}. Current active is ${activeLibraryId}.`);
                    setIsLoading(false);
                    if (payload.libraryId === activeLibraryId) {
                        setCurrentConcepts(payload.concepts || {});
                    } else {
                         console.warn(`[DictionaryView] Received concepts for inactive library ${payload.libraryId}. Current is ${activeLibraryId}. Ignoring data update, but stopping loader.`);
                    }
                    break;
                case 'dictionaryLanguagesResponse':
                     if (payload.libraryId === activeLibraryId) {
                        setCurrentLangs(payload.languages || []);
                    } else {
                         console.warn(`[DictionaryView] Received languages for inactive library ${payload.libraryId}. Current is ${activeLibraryId}. Ignoring.`);
                    }
                    break;
                case 'dictionaryUpdateResponse': // Общий ответ после добавления/удаления/изменения
                    if (payload.success) {
                         console.log('[DictionaryView] Operation successful, refetching data for library:', activeLibraryId);
                        // Перезапрашиваем данные для активной библиотеки
                        if (activeLibraryId) {
                             setIsLoading(true); // Показываем индикатор на время перезагрузки
                             postMessage('getDictionaryConcepts', { libraryId: activeLibraryId });
                             postMessage('getDictionaryLanguages', { libraryId: activeLibraryId });
                         }
                    } else {
                        setError(payload.error || 'Unknown error during update.');
                        setIsLoading(false); // Скрываем основной индикатор, если была ошибка
                    }
                     // Сбрасываем состояния действий
                     setSavingCellCoords(null);
                     setDeletingConceptId(null); // <<< Сбрасываем удаление понятия
                     setIsAddingLang(false);
                     setIsCreatingConcept(false); // <<< Сбрасываем создание понятия
                    break;
                case 'dictionaryError': 
                    setError(payload.error || 'Unknown dictionary error.');
                    setIsLoading(false);
                     // Сбрасываем состояния действий при ошибке
                     setSavingCellCoords(null);
                     setDeletingConceptId(null); // <<< Сбрасываем удаление понятия
                     setIsAddingLang(false);
                     setIsCreatingConcept(false); // <<< Сбрасываем создание понятия
                    break;
                // <<< НОВОЕ: Обработка обновления списка библиотек извне >>>
                case 'libraryListUpdate':
                    // Этот кейс может прийти, если другая часть UI (или code.ts) изменила библиотеки
                    // Просто запрашиваем свежий список
                     console.log('[DictionaryView] Received libraryListUpdate, refetching libraries...');
                     postMessage('getDictionaryLibraries');
                    // <<< Нужно также перезапросить последний активный ID? Возможно, не обязательно >>>
                    break;
                case 'libraryDataUpdate':
                    // Используем payload как результат деструктуризации const { type, ...payload } = ...
                    if (payload && payload.libraryId === activeLibraryId) { // Используем payload
                        console.log(`[DictionaryView handleMessage] Received libraryDataUpdate for active library ${activeLibraryId}. Updating concepts and languages.`);
                        // Извлекаем concepts и langs ИЗ PAYLOAD
                        const { concepts, langs } = payload; // Используем payload
                        setCurrentConcepts(concepts || {}); 
                        setCurrentLangs(langs || []);       
                        setIsLoading(false);                
                        // ... сброс флагов ...
                    } else {
                        console.log(`[DictionaryView handleMessage] Ignoring libraryDataUpdate for library ${payload?.libraryId}. Active is ${activeLibraryId}.`); // Используем payload
                    }
                    break;
                default:
                    // Игнорируем неизвестные сообщения
                    break;
            }
        };

        window.addEventListener('message', handleMessage);
        return () => window.removeEventListener('message', handleMessage);

    }, [activeLibraryId, lastActiveIdLoaded, libraryInfo]); // <<< Добавляем зависимости

    // <<< НОВЫЙ useEffect для вызова selectInitialLibrary ПОСЛЕ загрузки данных >>>
    useEffect(() => {
        // Вызываем выбор только когда ОБА флага/данных готовы
        if (lastActiveIdLoaded && libraryInfo.length >= 0) { // Проверяем >= 0 на случай пустого списка
            console.log('[DictionaryView useEffect SelectLogic] Both libraries and lastActiveId are loaded. Calling selectInitialLibrary...');
            // Передаем актуальные значения из состояний
            selectInitialLibrary(libraryInfo, lastActiveId);
        } else {
             console.log('[DictionaryView useEffect SelectLogic] Waiting for data: lastActiveIdLoaded=', lastActiveIdLoaded, 'libraryInfo count=', libraryInfo.length);
        }
    }, [libraryInfo, lastActiveIdLoaded, lastActiveId]); // <<< Зависим от списка библиотек и флага загрузки ID

    // <<< ВОЗВРАЩАЕМ определение функции selectInitialLibrary >>>
    const selectInitialLibrary = (libraries: LibraryInfo[], lastActiveId: string | null) => {
        console.log('[DictionaryView] selectInitialLibrary called. Libraries count:', libraries.length, 'LastActiveID:', lastActiveId, 'Current activeLibraryId:', activeLibraryId);
        // 1. Если уже есть активная библиотека (например, выбрана вручную до загрузки), ничего не делаем
        if (activeLibraryId && libraries.some(lib => lib.id === activeLibraryId)) {
            console.log(`[DictionaryView] Active library ${activeLibraryId} already set and valid. Skipping initial selection.`);
            return;
        }

        let idToSet: string | null = null;

        // 2. Пытаемся использовать загруженный lastActiveId, если он валиден
        if (lastActiveId && libraries.some(lib => lib.id === lastActiveId)) {
            idToSet = lastActiveId;
            console.log(`[DictionaryView] Restoring last active library: ${idToSet}`);
        } else {
             // 3. Ищем __auto_cached__
            const autoCachedLib = libraries.find(lib => lib.id === '__auto_cached__');
            if (autoCachedLib) {
                idToSet = autoCachedLib.id;
                console.log(`[DictionaryView] Setting active library to default (__auto_cached__): ${idToSet}`);
            } else if (libraries.length > 0) {
                // 4. Берем первую попавшуюся, если нет __auto_cached__
                idToSet = libraries[0].id;
                console.log(`[DictionaryView] Setting active library to first available: ${idToSet}`);
            } else {
                 // 5. Библиотек нет
                 console.log("[DictionaryView] No libraries available, clearing active selection.");
                 idToSet = null;
            }
        }

        // 6. Устанавливаем ID (только если он отличается от текущего или если текущий null)
        if (idToSet !== activeLibraryId) {
             console.log(`[DictionaryView] Setting active library state to: ${idToSet}`);
             setActiveLibraryId(idToSet); // Это вызовет useEffect для загрузки данных библиотеки
             // Сохраняем выбор ТОЛЬКО если он не null (не сохраняем null как последний активный)
             if (idToSet) {
                 postMessage('saveLastActiveLibraryId', { key: LAST_ACTIVE_LIBRARY_ID_KEY, value: idToSet });
             }
        } else {
             console.log(`[DictionaryView] Determined ID (${idToSet}) is the same as current (${activeLibraryId}). No state change.`);
        }
    };

    // <<< Получаем данные активной библиотеки (ЛОГИКА БУДЕТ ПЕРЕДЕЛАНА) >>>
    const activeLibrary = useMemo(() => {
        return libraryInfo.find(lib => lib.id === activeLibraryId);
    }, [libraryInfo, activeLibraryId]);

    // <<< УДАЛЯЕМ СТАРЫЙ useMemo filteredData >>>
    /*
    const filteredData = useMemo(() => {
        return tableData.filter(row => ...);
    }, [tableData, debouncedSearchText]);
    */
    
    // --- НОВЫЙ useMemo для DataSource и Columns ---
    const tableDataSourceAndColumns = useMemo(() => {
        if (!currentConcepts) {
            return { dataSource: [], columns: [] }; // Возвращаем пустые массивы, если данных нет
        }

        const lowerSearchText = debouncedSearchText.toLowerCase();

        // 1. Фильтрация понятий по поисковому тексту
        const filteredConceptEntries = Object.entries(currentConcepts).filter(
            ([uuid, translations]) => {
                if (lowerSearchText === '') return true; // Если поиск пустой, показываем все
                // Ищем по UUID (хотя он обычно не виден)
                if (uuid.toLowerCase().includes(lowerSearchText)) return true;
                // Ищем по всем переводам внутри понятия
                return Object.values(translations).some(text =>
                    text.toLowerCase().includes(lowerSearchText)
                );
            }
        );

        // 2. Формирование dataSource
        const dataSource: ConceptRowData[] = filteredConceptEntries.map(([uuid, translations]) => ({
            conceptUUID: uuid,
            ...translations, // Добавляем все переводы как свойства объекта
        }));

        // 3. Формирование колонок
        const columns: ColumnsType<ConceptRowData> = [];

        // 3.2 Колонки Языков (Динамические)
        currentLangs.forEach(langCode => {
            const langName = languageOptions.find(opt => opt.code === langCode)?.name || langCode;
            columns.push({
                title: () => (
                    <Tooltip title={langName}>
                        {langCode.toUpperCase()} 
                    </Tooltip>
                ),
                dataIndex: langCode,
                key: langCode,
                width: 180,
                ellipsis: true,
                // Добавляем настройку стилей ячейки в зависимости от состояния
                onCell: (record: ConceptRowData) => {
                    const isEditing = editingCell?.conceptUUID === record.conceptUUID && editingCell?.langCode === langCode;
                    return {
                        className: isEditing ? 'editing' : ''
                    };
                },
                render: (_text: string | undefined, record: ConceptRowData) => {
                    const { conceptUUID } = record;
                    // <<< Извлекаем актуальный текст из currentConcepts, а не из record >>>
                    const actualText = currentConcepts?.[conceptUUID]?.[langCode];

                    const isEditing = editingCell?.conceptUUID === conceptUUID && editingCell?.langCode === langCode;
                    const isSaving = savingCellCoords?.conceptUUID === conceptUUID && savingCellCoords?.langCode === langCode;
                    // <<< Отображаем плейсхолдер, если текст пустой или undefined >>>
                    const displayText = actualText || '--'; 
                    // <<< Флаг, что ячейка пуста (для стилизации или логики) >>>
                    const isEmptyCell = !actualText; 

                    return isSaving ? (
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '22px' }}>
                            <Spin size="small" />
                        </div>
                    ) : (
                        <div 
                            className="cell-wrapper"
                            onDoubleClick={() => !isEditing && handleStartEdit(conceptUUID, langCode)} 
                        >
                            {isEditing ? (
                                <Input
                                    className="cell-edit-input"
                                    autoFocus
                                    defaultValue={actualText || ''} 
                                    onBlur={(e) => handleSaveEdit(conceptUUID, langCode, e.target.value)}
                                    onPressEnter={(e) => handleSaveEdit(conceptUUID, langCode, (e.target as HTMLInputElement).value)}
                                    onKeyDown={(e) => e.key === 'Escape' && handleCancelEdit()}
                                    size="small"
                                />
                            ) : (
                                <Tooltip placement="topLeft" title={actualText || 'No translation'}> 
                                    <Typography.Text 
                                        ellipsis={{ tooltip: false }} 
                                        style={{ color: isEmptyCell ? '#aaa' : 'inherit' }}
                                    >
                                        {displayText}
                                    </Typography.Text>
                                </Tooltip>
                            )}
                        </div>
                    );
                },
            });
        });
        
        // 3.4 Колонка "Actions" (Фиксированная справа)
        columns.push({
            // <<< ИЗМЕНЕНИЕ: Заголовок теперь кнопка "+" >>>
            title: () => (
                <AntButton 
                    ref={addLangButtonRef} // <<< ref теперь здесь
                    type="text" 
                    size="small" 
                    icon={<PlusOutlined style={{ fontSize: '12px' }} />} 
                    onClick={handleAddLangClick} // <<< обработчик клика здесь
                    disabled={!activeLibraryId || isLoading || isAddingLang} // <<< блокировка здесь
                    aria-label="Add language column" // <<< Добавляем aria-label
                />
            ),
            key: 'actions',
            width: 50, // <<< Уменьшаем ширину, т.к. заголовок узкий, а иконка удаления тоже
            fixed: 'right',
            align: 'center',
            // <<< render остается без изменений >>>
            render: (_, record: ConceptRowData) => {
                 const { conceptUUID } = record;
                 const isDeleting = deletingConceptId === conceptUUID;
                 return isDeleting ? (
                     <Spin size="small" />
                 ) : (
                     <Popconfirm
                         title="Delete this concept?"
                         description="Are you sure you want to delete this concept and all its translations?"
                         onConfirm={() => handleDeleteConcept(conceptUUID)}
                         okText="Delete"
                         cancelText="Cancel"
                         placement="left"
                     >
                         <Button type="text" danger icon={<DeleteOutlined />} size="small" />
                     </Popconfirm>
                 );
            },
        });


        return { dataSource, columns };

    }, [currentConcepts, currentLangs, debouncedSearchText, editingCell, savingCellCoords, deletingConceptId, activeLibraryId, isLoading, isAddingLang]); // Добавляем зависимости состояний


    // Обработчик смены размера
    const handleSizeChange = (e: any) => {
        const newSize: DictionarySizePreset = e.target.value;
        setCurrentSize(newSize);
        onResizeRequest(newSize);
    };

    // <<< Обработчики для модального окна ЗАПИСЕЙ (УДАЛЯЮТСЯ) >>>
    // ...

    // <<< Обработчики для Sider и Библиотек (ОСТАЮТСЯ, НО МОГУТ ПОТРЕБОВАТЬ АДАПТАЦИИ) >>>
    const handleLibrarySelect = (libraryId: string | null) => {
        console.log("[DictionaryView] Library selected in sidebar:", libraryId, "Current active:", activeLibraryId);
        if (libraryId !== activeLibraryId) { // Только если ID реально изменился
             // <<< ЯВНЫЙ СБРОС СОСТОЯНИЙ ПЕРЕД ЗАГРУЗКОЙ >>>
             console.log("[DictionaryView] Resetting states before loading new library data...");
             setActiveLibraryId(libraryId); // Сначала устанавливаем новый ID
             setIsLoading(true);            // Потом показываем загрузку
             setError(null);                // Сбрасываем ошибки
             // setTableData([]);           // <<< УДАЛЕНО
             // setCurrentKeys([]);         // <<< УДАЛЕНО
             setCurrentConcepts(null);       // Сбрасываем понятия
             setCurrentLangs([]);           // Сбрасываем языки
             setSearchText('');             // Сбрасываем поиск
             setCustomLangOverlayVisible(false); // Сбрасываем кастомный оверлей
             setSelectedNewLang(null);      // Сбрасываем выбранный язык в кастомном оверлее
             setEditingCell(null);          // <<< ВОЗВРАЩАЕМ сброс редактируемой ячейки

            // <<< Сохраняем выбранный ID (если не null) >>>
             if (libraryId) {
                 postMessage('saveLastActiveLibraryId', { key: LAST_ACTIVE_LIBRARY_ID_KEY, value: libraryId });
             }

            // <<< ЗАПРАШИВАЕМ ДАННЫЕ ПОСЛЕ СБРОСА >>>
             if (libraryId) {
                 console.log(`[DictionaryView] Posting getDictionaryConcepts & Languages with ID: ${libraryId}`);
                 postMessage('getDictionaryConcepts', { libraryId: libraryId });
                 postMessage('getDictionaryLanguages', { libraryId: libraryId });
             }
        }
    };

    const handleLibrariesUpdateInternal = (updatedLibraries: LibraryInfo[]) => {
         console.log("[DictionaryView] Library list update requested from Sidebar (TODO: Send to code.ts):", updatedLibraries);
         // TODO: Отправить сообщение в code.ts для реального сохранения изменений
         postMessage('updateLibraryList', { libraries: updatedLibraries }); // Пример сообщения
    };

    // <<< ОБНОВЛЯЕМ ОБРАБОТЧИКИ РЕДАКТИРОВАНИЯ >>>
    const handleSaveEdit = async (conceptUUID: string, langCode: string, value: string) => {
        if (!activeLibraryId) return;

        const newValue = value.trim();
        console.log(`[DictionaryView] Saving edit: ConceptUUID="${conceptUUID}", Lang="${langCode}", Value="${newValue}"`);

        // Независимо от значения, первым делом сбрасываем режим редактирования
        setEditingCell(null);
        
        // Если текущее значение и новое совпадают, не отправляем запрос на обновление
        const currentValue = currentConcepts?.[conceptUUID]?.[langCode] || '';
        if (newValue === currentValue.trim()) {
            console.log(`[DictionaryView] Value unchanged, skipping update`);
            return;
        }

        // Редактирование перевода
        postMessage('updateTranslationInConcept', { 
            libraryId: activeLibraryId, 
            conceptUUID: conceptUUID, 
            langCode: langCode, 
            translation: newValue
        });
       
        setSavingCellCoords({ conceptUUID, langCode }); // Устанавливаем флаг сохранения для этой ячейки
    };

    const handleStartEdit = (conceptUUID: string, langCode: string) => {
        setEditingCell({ conceptUUID, langCode });
        setCustomLangOverlayVisible(false); // Сбрасываем кастомный оверлей
    };

    // Новый обработчик для отмены редактирования по Escape
    const handleCancelEdit = () => {
        setEditingCell(null);
    };

    // <<< НОВЫЙ ОБРАБОТЧИК КЛИКА ПО КНОПКЕ "+" В КОЛОНКЕ >>>
    const handleAddLangClick = (event: React.MouseEvent<HTMLElement>) => {
        event.stopPropagation(); // Останавливаем всплытие
        if (!addLangButtonRef.current) return;

        const buttonElement = event.currentTarget as HTMLElement; // Получаем элемент кнопки
        const rect = buttonElement.getBoundingClientRect();
        
        // Пробуем позиционировать относительно главного контента
        const contentRect = mainContentRef.current?.getBoundingClientRect();
        const top = rect.bottom + (mainContentRef.current?.scrollTop ?? 0) + 5;
        let left = rect.left + (mainContentRef.current?.scrollLeft ?? 0) - 180; // Примерно 180px влево от кнопки

        if (contentRect) {
            // Корректируем, если выходит за левую границу контента
            if (left < contentRect.left + 10) {
                 left = contentRect.left + 10;
            }
        }
        
        // Устанавливаем координаты и показываем оверлей
        setCustomLangOverlayPosition({ top, left });
        // Явный сброс выбора языка перед показом оверлея
        setSelectedNewLang(null);
        // Показываем оверлей
        setCustomLangOverlayVisible(true);
    };

    // <<< Новый обработчик подтверждения добавления языка (из кастомного оверлея) >>>
    const handleConfirmAddLanguage = async () => {
        if (!activeLibraryId || !selectedNewLang) return;

        const langToAdd = selectedNewLang;
        console.log(`[DictionaryView] Requesting add language: "${langToAdd}" to library ${activeLibraryId}`);
        // <<< Закрываем КАСТОМНЫЙ оверлей >>>
        setCustomLangOverlayVisible(false); 
        setSelectedNewLang(null); // Сбрасываем выбор
        
        // <<< ОТПРАВЛЯЕМ СООБЩЕНИЕ в code.ts >>>
        setIsAddingLang(true); // <<< Устанавливаем флаг загрузки
        postMessage('addDictionaryLanguage', { libraryId: activeLibraryId, langCode: langToAdd });
    };

    // <<< Обработчик для кнопки "+ Создать Понятие" >>>
    const handleCreateConceptClick = () => {
        if (!activeLibraryId) return;
        // Пока не используем модалку, просто создаем пустое понятие
        console.log(`[DictionaryView] Requesting create empty concept in library ${activeLibraryId}`);
        setIsCreatingConcept(true); // <<< Устанавливаем флаг загрузки
        // Используем addOrUpdateConcept без текстов - он создаст новое понятие
        postMessage('addOrUpdateConcept', { 
            libraryId: activeLibraryId, 
            langCodeA: '', // Нет начального языка/текста
            textA: '', 
            langCodeB: '', 
            textB: '' 
        });
    };

    // <<< НОВЫЙ ОБРАБОТЧИК УДАЛЕНИЯ ПОНЯТИЯ >>>
    const handleDeleteConcept = (conceptUUID: string) => {
        if (!activeLibraryId) return;
         console.log(`[DictionaryView] Requesting delete for concept: "${conceptUUID}" in library ${activeLibraryId}`);
         setDeletingConceptId(conceptUUID); // Устанавливаем флаг удаления
         postMessage('deleteDictionaryConcept', { libraryId: activeLibraryId, conceptUUID: conceptUUID });
    };


    // <<< ДОБАВЛЯЕМ ЛОГ ПЕРЕД РЕНДЕРОМ (убираем isAddLangPopoverOpen) >>>
    console.log(`[DictionaryView Render] isLoading: ${isLoading}, activeLibraryId: ${activeLibraryId}, concepts: ${currentConcepts ? Object.keys(currentConcepts).length : 'null'}`);

    return (
        <>
            {/* <<< Применяем глобальные стили скроллбара >>> */}
            <Global styles={scrollbarStyles} />
            {/* <<< Применяем глобальные стили для инпута редактирования >>> */}
            <Global styles={cellEditInputStyles} />
            {/* <<< Применяем глобальные стили для ячеек >>> */}
            <Global styles={cellStyles} />
            <DictionaryViewContainer>
                <ConfigProvider theme={{ algorithm: theme.compactAlgorithm }}> {/* <<< Добавляем ConfigProvider с compactAlgorithm */} 
                    <Sider 
                        collapsible // <<< Разрешаем сворачивание
                        collapsed={siderCollapsed} // <<< Передаем состояние
                        onCollapse={(collapsed) => setSiderCollapsed(collapsed)} // <<< Обновляем состояние (хотя кнопка делает то же самое)
                        trigger={null} // <<< Убираем стандартный триггер
                        collapsedWidth={0} // <<< Ширина в свернутом состоянии
                        width={160} // <<< Уменьшаем стандартную ширину
                        theme="light" // <<< Можно задать тему
                        style={{ 
                            // <<< Анимируем ТОЛЬКО ширину >>>
                            transition: 'all 0.1s ease-in-out', 
                            overflow: 'hidden', // Оставляем
                         }}
                    >
                    <LibrarySidebar
                        initialLibraries={libraryInfo} // <<< Передаем новый state с ID и именами
                        activeLibraryId={activeLibraryId}
                        onLibrarySelect={handleLibrarySelect}
                        onLibrariesUpdate={handleLibrariesUpdateInternal}
                        collapsed={siderCollapsed}
                    />
                </Sider>
                    <MainContent ref={mainContentRef}>
                <TitleContainer>
                    <TitleGroup>
                            <SiderToggleButton
                                type="text"
                                icon={siderCollapsed 
                                    ? <MenuUnfoldOutlined style={{ fontSize: '14px' }} /> 
                                    : <MenuFoldOutlined style={{ fontSize: '14px' }} />
                                }
                                onClick={() => setSiderCollapsed(!siderCollapsed)}
                            />
                        <Button 
                            icon={<ArrowLeftOutlined style={{ fontSize: '12px' }} /> } 
                            onClick={onBackClick} 
                            type="text" 
                            size="small"
                            aria-label="Back to translator"
                         />
                        <Typography.Title level={5} style={{ margin: 0 }}>
                                {activeLibrary ? activeLibrary.name : 'Translation Dictionary'}
                        </Typography.Title>
                     </TitleGroup>

                    <Space>
                        {/* <<< Используем новый styled-component >>> */}
                        <SizeSelectorRadioGroup 
                            size="small"
                            value={currentSize}
                            onChange={handleSizeChange}
                        >
                            <Radio.Button value="medium">M</Radio.Button>
                            <Radio.Button value="large">L</Radio.Button>
                        </SizeSelectorRadioGroup>
                    </Space>
                </TitleContainer>

                    <ToolbarContainer>
                         <SearchInput
                            placeholder="Search concepts or translations..." // <<< Обновляем плейсхолдер
                            prefix={<SearchOutlined />}
                            value={searchText}
                            onChange={e => setSearchText(e.target.value)}
                            allowClear
                            disabled={!activeLibraryId}
                             style={{ minWidth: 200 }}
                         />
                         {/* <<< УДАЛЯЕМ ФИЛЬТРЫ ПО ЯЗЫКАМ >>> */}
                         
                         {/* <<< КНОПКА "Add Entry" УДАЛЕНА - будет кнопка "+ Создать Понятие" под таблицей >>> */}
                         {/* Добавляем заглушку для выравнивания */}
                         <div style={{ marginLeft: 'auto' }}></div> 
                    </ToolbarContainer>

                {error ? ( // Сначала обрабатываем ошибку
                    <Alert message="Error" description={error} type="error" showIcon />
                ) : !activeLibraryId ? (
                     <PlaceholderText>Select or create a library to view entries.</PlaceholderText>
                ) : ( // Если есть библиотека и нет ошибки, показываем область таблицы
                     <div style={{ position: 'relative', flexGrow: 1, display: 'flex', flexDirection: 'column' }}>
                         {/* Всегда рендерим контейнер таблицы, но управляем его видимостью */}
                         <div style={{ 
                             flexGrow: 1, 
                             opacity: tableVisible ? 1 : 0, 
                             visibility: tableVisible ? 'visible' : 'hidden',
                             filter: showLoader ? 'blur(1px)' : 'none',
                             transition: 'filter 0.3s ease, opacity 0.3s ease-in-out, visibility 0.3s ease-in-out'
                         }}>
                             <Table
                                 className="dictionary-table"
                                 columns={tableDataSourceAndColumns.columns}
                                 dataSource={tableDataSourceAndColumns.dataSource}
                                 rowKey="conceptUUID"
                                 pagination={false} 
                                 scroll={{ y: `calc(100vh - ${currentSize === 'medium' ? 170 : 170}px)`, x: 'max-content' }}
                                 size="small"
                                 bordered
                                 locale={{ emptyText: 'No concepts found in this library' }}
                             />
                         </div>
                         
                         {/* Кнопка "Create Concept" появляется вместе с таблицей */}
                         <AntButton 
                             style={{ 
                                 marginTop: '12px', 
                                 alignSelf: 'flex-start',
                                 opacity: tableVisible ? 1 : 0,
                                 transition: 'opacity 0.3s ease-in-out'
                             }}
                             type="dashed" 
                             icon={<PlusOutlined style={{ fontSize: '12px' }} />} 
                             onClick={handleCreateConceptClick}
                             disabled={isCreatingConcept || currentLangs.length === 0}
                             loading={isCreatingConcept}
                         >
                             Create Concept
                         </AntButton>
                         
                         {/* Показываем прелоадер поверх с полупрозрачным фоном */}
                         {showLoader && (
                             <div style={{
                                 position: 'absolute',
                                 top: 0, left: 0, right: 0, bottom: 0,
                                 display: 'flex',
                                 alignItems: 'center',
                                 justifyContent: 'center',
                                 zIndex: 10,
                                 background: 'rgba(255, 255, 255, 0.5)',
                                 backdropFilter: 'blur(2px)',
                                 transition: 'opacity 0.4s ease-in-out',
                             }}>
                                 <Spin size="large" />
                             </div>
                         )}
                     </div>
                )}

            {/* <<< РЕНДЕРИМ КАСТОМНЫЙ ОВЕРЛЕЙ ЗДЕСЬ (вне таблицы) >>> */}
            {customLangOverlayVisible && customLangOverlayPosition && (
                <CustomLangOverlay 
                   ref={customLangOverlayRef} 
                   style={{ 
                       position: 'absolute', // <<< Убедимся, что позиция абсолютная
                       top: `${customLangOverlayPosition.top}px`, 
                       left: `${customLangOverlayPosition.left}px`
                   }}
                   // Добавляем обработчик, чтобы клики внутри не закрывали оверлей
                   onMouseDown={(e) => e.stopPropagation()}
                >
                   <Typography.Text strong style={{ marginBottom: '4px' }}>Add language column</Typography.Text>
                   <Select
                       key={customLangOverlayVisible ? 'open' : 'closed'} // Добавляем key для форсирования перерисовки
                       showSearch
                       placeholder="Select language"
                       style={{ width: 160 }} // <<< Уменьшаем ширину
                       value={selectedNewLang}
                       onChange={setSelectedNewLang}
                       filterOption={(input, option) => 
                           (option?.label ?? '').toLowerCase().includes(input.toLowerCase()) ||
                           (option?.value ?? '').toLowerCase().includes(input.toLowerCase())
                       }
                       optionRender={(option) => (
                           <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                               <span>{option.data.label}</span> 
                               <Tag style={{ padding: '0 3px', fontSize: '9px', lineHeight: '16px' }}>{option.data.value.toUpperCase()}</Tag>
                           </div>
                       )}
                       options={languageOptions
                           .filter(opt => !currentLangs.includes(opt.code)) // Фильтруем уже добавленные
                           .map(opt => ({ label: opt.name, value: opt.code }))
                       }
                   />
                   <Button 
                       type="primary" 
                       onClick={handleConfirmAddLanguage} // <<< Вызывает добавление и закрытие
                       disabled={!selectedNewLang || isAddingLang} // <<< Блокируем во время загрузки
                       loading={isAddingLang} // <<< Показываем индикатор
                       size="small"
                   >
                       Add
                   </Button>
                </CustomLangOverlay>
            )}

                </MainContent>
               </ConfigProvider> {/* <<< Закрываем ConfigProvider */} 
            </DictionaryViewContainer>
        </>
    );
};