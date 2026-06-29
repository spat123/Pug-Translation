import React, { useState, useRef, useEffect } from 'react';
import styled from '@emotion/styled';
import { Button, List, Modal, Form, Input, Popconfirm, Typography, Tooltip, InputRef } from 'antd';
import { PlusOutlined, DeleteOutlined } from '@ant-design/icons';
import { postMessageLegacy } from '../utils/ui-post-message';
// import { DictionaryLibrary, DictionaryEntry } from './DictionaryView'; // <<< УДАЛЯЕМ СТАРЫЕ ИМПОРТЫ

// --- Типы ---
// <<< НОВЫЙ ТИП для информации о библиотеке >>>
export interface LibraryInfo {
    id: string;
    name: string;
    // description больше не используется здесь
}

interface LibraryFormValues {
    name: string;
    // description?: string; // <<< УДАЛЯЕМ
}

interface LibrarySidebarProps {
    // <<< ИЗМЕНЯЕМ ТИП >>>
    initialLibraries: LibraryInfo[];
    activeLibraryId: string | null;
    onLibrarySelect: (libraryId: string | null) => void;
    onLibrariesUpdate: (libraries: LibraryInfo[]) => void; // <<< ИЗМЕНЯЕМ ТИП
    collapsed?: boolean; // <<< Добавляем проп collapsed
    // Можно добавить onLibraryAdd, onLibraryEdit, onLibraryDelete если нужно внешнее управление
}

// --- Стилизованные компоненты ---
const SidebarContainer = styled.div`
    padding: 12px 8px;
    height: 100%;
    display: flex;
    flex-direction: column;
    background-color: #fafafa; // Слегка изменим фон для контраста
    overflow: hidden; // <<< Добавляем, чтобы скрыть контент при сворачивании
`;

// <<< Новый контейнер для контента с анимацией >>>
const ContentWrapper = styled.div<{ collapsed?: boolean }>`
    flex-grow: 1;
    display: flex;
    flex-direction: column;
    /* Добавляем overflow для скроллбара */
    overflow-y: auto;
    // <<< Transition ТОЛЬКО для opacity, подстраиваем тайминги >>>
    transition: opacity ${(props) => (props.collapsed ? '0.1s' : '0.2s')} ease-in-out;
    opacity: ${(props) => (props.collapsed ? 0 : 1)};
    // <<< Visibility меняется МГНОВЕННО >>>
    visibility: ${(props) => (props.collapsed ? 'hidden' : 'visible')};
    pointer-events: ${(props) => (props.collapsed ? 'none' : 'auto')};
`;

// <<< Контейнер для заголовка и кнопки + >>>
const HeaderContainer = styled.div`
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 0 12px;
    margin-bottom: 12px;
    height: 32px;
`;

// Transient prop для стилизации активного элемента
interface LibraryListItemProps {
    $isActive: boolean;
    $isHovering?: boolean; // Сделаем опциональным
}

// Стилизованный элемент списка (заменяем StyledListItem)
// <<< Указываем, что $isActive и $isHovering не должны передаваться в DOM >>>
const LibraryListItem = styled(List.Item, {
    shouldForwardProp: (prop) => prop !== '$isActive' && prop !== '$isHovering',
})<LibraryListItemProps>`
    padding: 8px 12px !important;
    cursor: pointer;
    background-color: ${(props) => (props.$isActive ? '#e6f7ff' : 'transparent')}; // Используем $isActive
    border-radius: 4px;
    margin-bottom: 4px !important;
    position: relative; // Для позиционирования кнопок
    height: 40px;

    &:hover {
        background-color: ${(props) => (!props.$isActive ? '#f0f0f0' : '#d9f0ff')}; // Используем $isActive
        .delete-icon {
            opacity: 1;
            display: block;
        }
    }

    .ant-list-item-meta {
        // Стили для обертки меты, чтобы Input правильно растягивался
        flex: 1;
        min-width: 0; // Важно для flex item
    }

    .ant-list-item-meta-title {
        margin-bottom: 0 !important;
        font-weight: ${(props) => (props.$isActive ? '600' : '500')}; // Используем $isActive
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }

    .ant-list-item-action {
        margin-left: 8px; // <<< Оставляем отступ
        margin-inline-start: 0 !important;
    }

    .delete-icon {
        opacity: 0;
        transition: opacity 0.2s ease-in-out;
        display: none;
    }

    /* <<< Скрываем actions при редактировании >>> */
    &.is-editing .delete-icon {
        opacity: 0 !important;
        pointer-events: none;
    }
`;

// --- Демо-данные для инициализации (если initialLibraries не передан) ---
// <<< УДАЛЯЕМ СТАРЫЕ ДЕМО-ДАННЫЕ >>>
/*
const demoLibraries: DictionaryLibrary[] = [
    {
        id: '1',
        name: 'Default Library',
        description: 'Main translation library',
        entries: [ // Добавим пару демо записей для примера
             { id: '1', sourceLang: 'en', targetLang: 'ru', sourceText: 'Hello world', translatedText: 'Привет мир' },
             { id: '2', sourceLang: 'en', targetLang: 'ru', sourceText: 'Translate this!', translatedText: 'Переведи это!' },
        ],
    },
     {
        id: '2',
        name: 'Project Specific',
        description: 'Terms for my current project',
        entries: [],
    },
];
*/
const defaultLibraries: LibraryInfo[] = [];

// <<< Определяем константу для Auto-Cached >>>
const AUTO_CACHED_LIBRARY: LibraryInfo = { id: '__auto_cached__', name: 'Auto-Cached' };

// --- Компонент ---
export const LibrarySidebar: React.FC<LibrarySidebarProps> = ({
    // initialLibraries = demoLibraries, // <<< Используем новые
    initialLibraries = defaultLibraries,
    activeLibraryId,
    onLibrarySelect,
    onLibrariesUpdate,
    collapsed, // <<< Получаем проп collapsed
}) => {
    // <<< ИЗМЕНЯЕМ ТИП СОСТОЯНИЯ >>>
    const [libraries, setLibraries] = useState<LibraryInfo[]>(initialLibraries);
    const [isModalVisible, setIsModalVisible] = useState(false);
    // const [editingLibrary, setEditingLibrary] = useState<DictionaryLibrary | null>(null); // <<< УДАЛЯЕМ
    const [form] = Form.useForm<LibraryFormValues>();

    // <<< Состояния для inline редактирования >>>
    const [editingLibraryId, setEditingLibraryId] = useState<string | null>(null);
    const [editingLibraryName, setEditingLibraryName] = useState<string>('');
    // <<< Используем InputRef >>>
    const editInputRef = useRef<InputRef>(null);

    // <<< Ref и таймер для автоскрытия скроллбара ContentWrapper >>>
    const contentWrapperRef = useRef<HTMLDivElement>(null);
    const scrollbarTimeoutRef = useRef<number | null>(null);

    // <<< Добавляем useEffect для синхронизации с initialLibraries из пропсов >>>
    useEffect(() => {
        // <<< Проверяем, есть ли уже Auto-Cached в полученном списке >>>
        const hasAutoCached = initialLibraries.some((lib) => lib.id === AUTO_CACHED_LIBRARY.id);

        if (hasAutoCached) {
            // Если уже есть, просто используем полученный список
            console.log(
                '[LibrarySidebar useEffect] Auto-Cached already present in initialLibraries. Setting state directly.'
            );
            setLibraries(initialLibraries);
        } else {
            // Если нет, добавляем его в начало
            console.log(
                '[LibrarySidebar useEffect] Auto-Cached not found in initialLibraries. Prepending it.'
            );
            setLibraries([AUTO_CACHED_LIBRARY, ...initialLibraries]);
        }
    }, [initialLibraries]);

    // <<< useEffect для автоскрытия скроллбара ContentWrapper >>>
    useEffect(() => {
        const container = contentWrapperRef.current;
        if (!container) return;

        const showScrollbar = () => {
            if (scrollbarTimeoutRef.current !== null) {
                clearTimeout(scrollbarTimeoutRef.current);
            }
            container.classList.add('scrollbar-visible');

            scrollbarTimeoutRef.current = window.setTimeout(() => {
                container.classList.remove('scrollbar-visible');
                scrollbarTimeoutRef.current = null;
            }, 1500); // Скрываем через 1.5 секунды
        };

        const handleMouseEnter = () => {
            // Показываем при наведении, если есть скролл
            if (container.scrollHeight > container.clientHeight) {
                showScrollbar();
            }
        };

        const handleMouseLeave = () => {
            // Сразу запускаем таймер скрытия при уходе мыши
            if (scrollbarTimeoutRef.current !== null) {
                clearTimeout(scrollbarTimeoutRef.current);
            }
            scrollbarTimeoutRef.current = window.setTimeout(() => {
                container.classList.remove('scrollbar-visible');
                scrollbarTimeoutRef.current = null;
            }, 500); // Скрываем чуть быстрее
        };

        container.addEventListener('scroll', showScrollbar);
        container.addEventListener('mouseenter', handleMouseEnter);
        container.addEventListener('mouseleave', handleMouseLeave);

        // Очистка
        return () => {
            if (scrollbarTimeoutRef.current !== null) {
                clearTimeout(scrollbarTimeoutRef.current);
            }
            container.removeEventListener('scroll', showScrollbar);
            container.removeEventListener('mouseenter', handleMouseEnter);
            container.removeEventListener('mouseleave', handleMouseLeave);
        };
    }, []); // Запускаем один раз

    // Фокусировка на Input при начале редактирования
    useEffect(() => {
        // <<< Упрощаем проверку - focus() должен быть у InputRef >>>
        if (editingLibraryId && editInputRef.current) {
            editInputRef.current.focus();
        }
    }, [editingLibraryId]);

    // <<< ИЗМЕНЯЕМ ТИП >>>
    const updateLibraries = (newLibraries: LibraryInfo[]) => {
        setLibraries(newLibraries);
        onLibrariesUpdate(newLibraries);
    };

    const handleAddClick = () => {
        // setEditingLibrary(null); // <<< УДАЛЯЕМ
        form.resetFields();
        setIsModalVisible(true);
    };

    const handleDeleteConfirmed = (libraryId: string) => {
        console.log(`[LibrarySidebar] Requesting deletion of library: ${libraryId}`);
        postMessage('deleteLibrary', { libraryId: libraryId });
        // <<< НЕ ОБНОВЛЯЕМ UI ЛОКАЛЬНО СРАЗУ >>>
        // const newLibraries = libraries.filter(lib => lib.id !== libraryId);
        // updateLibraries(newLibraries);
    };

    const handleDoubleClick = (library: LibraryInfo) => {
        if (library.id === '__auto_cached__') return; // Нельзя редактировать Auto-Cached
        if (isModalVisible || editingLibraryId) return;
        setEditingLibraryId(library.id);
        setEditingLibraryName(library.name);
    };

    // <<< Обработчик изменения Input при inline редактировании >>>
    const handleEditInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setEditingLibraryName(e.target.value);
    };

    // <<< Обработчик сохранения inline редактирования >>>
    const handleSaveEdit = () => {
        if (!editingLibraryId || !editingLibraryName.trim()) {
            // Если имя пустое, можно отменить редактирование или вернуть старое имя
            setEditingLibraryId(null); // Просто отменяем
            return;
        }
        const newLibraries = libraries.map((lib) =>
            lib.id === editingLibraryId ? { ...lib, name: editingLibraryName.trim() } : lib
        );
        updateLibraries(newLibraries);
        setEditingLibraryId(null); // Завершаем редактирование
    };

    // <<< Обработчик отмены inline редактирования (например, по Escape) >>>
    const handleCancelEdit = () => {
        setEditingLibraryId(null);
    };

    const handleModalOk = async () => {
        try {
            const values = await form.validateFields();

            // <<< ОТПРАВЛЯЕМ СООБЩЕНИЕ для добавления библиотеки >>>
            console.log(`[LibrarySidebar] Requesting add new library with name: "${values.name}"`);
            postMessage('addLibrary', { name: values.name });

            // <<< НЕ ОБНОВЛЯЕМ ЛОКАЛЬНО СРАЗУ - ждем ответа libraryListUpdate >>>
            // let newLibraries;
            // const newLibrary: LibraryInfo = {
            //     id: Date.now().toString(),
            //     name: values.name
            // };
            // newLibraries = [...libraries, newLibrary];
            // updateLibraries(newLibraries);

            setIsModalVisible(false);
            form.resetFields();
        } catch (error) {
            console.error('Validation failed:', error);
        }
    };

    const handleModalCancel = () => {
        setIsModalVisible(false);
        form.resetFields();
    };

    // <<< Функция для отправки сообщений в code.ts >>>
    const postMessage = (type: string, fields?: Record<string, unknown>) => {
        postMessageLegacy(type, fields);
    };

    return (
        <SidebarContainer>
            {/* <<< Оборачиваем контент в ContentWrapper >>> */}
            <ContentWrapper ref={contentWrapperRef} collapsed={collapsed}>
                <HeaderContainer>
                    <Typography.Title level={5} style={{ margin: 0, fontWeight: 600 }}>
                        Libraries
                    </Typography.Title>
                    <Tooltip title="Add new library">
                        <Button
                            type="text"
                            size="small"
                            shape="circle"
                            icon={<PlusOutlined />}
                            onClick={handleAddClick}
                            disabled={editingLibraryId !== null} // Блокируем, если идет inline редактирование
                        />
                    </Tooltip>
                </HeaderContainer>

                <List
                    itemLayout="horizontal"
                    dataSource={libraries} // <<< Используем обновленное состояние
                    renderItem={(item) => {
                        const isActive = item.id === activeLibraryId;
                        const isAutoCached = item.id === AUTO_CACHED_LIBRARY.id;
                        const isEditing = editingLibraryId === item.id;

                        const actions = [];
                        if (!isAutoCached && !isEditing) {
                            actions.push(
                                <Popconfirm
                                    key={`del-pop-${item.id}`}
                                    title="Delete this library?"
                                    description="All its concepts will be lost."
                                    onConfirm={() => handleDeleteConfirmed(item.id)}
                                    onCancel={(e) => e?.stopPropagation()}
                                    okText="Delete"
                                    cancelText="Cancel"
                                    placement="left"
                                >
                                    <Tooltip title="Delete library" key={`del-tip-${item.id}`}>
                                        <Button
                                            className="delete-icon" // Класс для управления видимостью через CSS :hover
                                            type="text"
                                            danger
                                            size="small"
                                            icon={<DeleteOutlined style={{ fontSize: '12px' }} />}
                                            onClick={(e) => {
                                                e.stopPropagation(); /* Не триггерим Popconfirm сразу */
                                            }}
                                            // Стиль display/opacity теперь управляется через CSS :hover в LibraryListItem
                                        />
                                    </Tooltip>
                                </Popconfirm>
                            );
                        }

                        return (
                            <LibraryListItem
                                key={item.id}
                                $isActive={isActive}
                                onClick={() => !isEditing && onLibrarySelect(item.id)}
                                onDoubleClick={() =>
                                    !isAutoCached && !isEditing && handleDoubleClick(item)
                                }
                                className={isEditing ? 'is-editing' : ''}
                                actions={actions} // <<< Передаем actions сюда
                            >
                                {isEditing ? (
                                    // <<< Рендерим Input для редактирования >>>
                                    <Input
                                        ref={editInputRef}
                                        value={editingLibraryName}
                                        onChange={handleEditInputChange}
                                        onBlur={handleSaveEdit} // Сохраняем по потере фокуса
                                        onPressEnter={handleSaveEdit} // Сохраняем по Enter
                                        onKeyDown={(e) => e.key === 'Escape' && handleCancelEdit()} // Отменяем по Escape
                                        size="small"
                                        // Останавливаем всплытие клика, чтобы не выбрать библиотеку
                                        onClick={(e) => e.stopPropagation()}
                                    />
                                ) : (
                                    // <<< Рендерим название >>>
                                    <List.Item.Meta title={item.name} />
                                )}
                            </LibraryListItem>
                        );
                    }}
                />
            </ContentWrapper>

            <Modal
                title={editingLibraryId ? 'Edit Library' : 'Add New Library'} // <<< ЗАМЕНА editingLibrary
                open={isModalVisible}
                onOk={handleModalOk}
                onCancel={handleModalCancel}
                okText={editingLibraryId ? 'Save' : 'Add'} // <<< ЗАМЕНА editingLibrary
            >
                <Form form={form} layout="vertical" name="library_form">
                    <Form.Item
                        name="name"
                        label="Library Name"
                        rules={[{ required: true, message: 'Please enter the library name!' }]}
                    >
                        <Input />
                    </Form.Item>
                    {/* <<< УДАЛЯЕМ ПОЛЕ ОПИСАНИЯ >>> */}
                    {/* <Form.Item name="description" label="Description"> ... </Form.Item> */}
                </Form>
            </Modal>
        </SidebarContainer>
    );
};
