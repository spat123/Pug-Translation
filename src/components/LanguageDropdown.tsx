import React from 'react';
import { Select as AntSelect, Tag } from 'antd';
import type { LanguageOption } from '../language-types';

// --- Пропсы компонента ---
interface AntdLanguageDropdownProps {
    id: string;
    label?: string; // Лейбл теперь опционален, т.к. может быть снаружи
    options: LanguageOption[];
    value: string; // Принимаем код языка (строку)
    onChange: (value: string) => void; // Возвращаем код языка
    disabled?: boolean;
    placeholder?: string;
    showSearch?: boolean;
    style?: React.CSSProperties; // Добавим возможность передавать стили
    // Можно добавить и другие пропсы SelectProps при необходимости
}

// --- Компонент ---
export const AntdLanguageDropdown: React.FC<AntdLanguageDropdownProps> = ({
    id,
    label, // Не используется внутри, но может быть полезен для структуры
    options,
    value,
    onChange,
    disabled = false,
    placeholder = 'Select language',
    showSearch = true,
    style,
}) => {
    // Фильтр для поиска (стандартный для AntSelect)
    const filterOption = (input: string, option?: LanguageOption) =>
        (option?.name ?? '').toLowerCase().includes(input.toLowerCase()) ||
        (option?.code ?? '').toLowerCase().includes(input.toLowerCase());

    return (
        // Если label передается, можно его здесь рендерить,
        // но лучше делать это в родительском компоненте для гибкости
        <AntSelect
            id={id}
            value={value}
            onChange={onChange}
            disabled={disabled}
            options={options}
            style={{ width: '100%', ...style }} // Задаем ширину по умолчанию + переданные стили
            placeholder={placeholder}
            showSearch={showSearch}
            filterOption={filterOption}
            optionRender={(option) => (
                <div
                    style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                    }}
                >
                    <span>{option.data.name}</span>
                    <Tag>{option.data.code.toUpperCase()}</Tag>
                </div>
            )}
            fieldNames={{ label: 'name', value: 'code' }}
            aria-label={label || placeholder}
        />
    );
};
