import React from 'react';
import { Button as AntButton } from 'antd';
import type { ButtonProps as AntButtonProps } from 'antd';
import styled from '@emotion/styled';

// --- Типы Пропсов ---
interface ProgressButtonProps extends AntButtonProps {
    progress?: number; // Прогресс от 0 до 100
}

// --- Стилизуем сам AntButton --- 
// <<< Передаем только те пропсы, которые реально используются в стилях >>>
const StyledAntButton = styled(AntButton, {
    // <<< Используем shouldForwardProp для фильтрации >>>
    shouldForwardProp: (prop) => prop !== '$isLoadingForStyle' && prop !== '$progress'
  })<{ $isLoadingForStyle?: boolean, $progress?: number }>`
    position: relative; // Для позиционирования псевдоэлемента
    overflow: hidden;   // Обрезаем псевдоэлемент по границам кнопки

    // Стили для псевдоэлемента прогресса
    &::before {
        content: '';
        position: absolute;
        top: 0;
        left: 0;
        bottom: 0;
        width: ${props => (props.$isLoadingForStyle && props.$progress !== undefined ? props.$progress : 0)}%; // Используем transient props
        background-color: #0958d9; // Темно-синий для фона прогресса
        transition: width 0.2s ease-out;
        opacity: ${props => (props.$isLoadingForStyle ? 0.4 : 0)}; // Используем transient props
        z-index: 1; // Под текстом и иконкой
    }

    // Поднимаем текст и иконку над фоном прогресса
    > span,
    > .anticon {
        position: relative; // Нужно для z-index
        z-index: 2;
    }
`;

// --- Компонент ProgressButton --- 
export const ProgressButton: React.FC<ProgressButtonProps> = ({
    loading, 
    progress,
    children,
    ...rest 
}) => {
    // Преобразуем loading в boolean для transient prop
    const isLoadingForStyleProp = !!loading;

    return (
        <StyledAntButton
            loading={loading} // Оригинальный проп для Ant Button
            // Передаем transient props в styled-component
            $isLoadingForStyle={isLoadingForStyleProp} 
            $progress={progress}         
            {...rest}
        >
            {children}
        </StyledAntButton>
    );
}; 