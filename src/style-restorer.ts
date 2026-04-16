/// <reference types="@figma/plugin-typings" />

/**
 * Восстанавливает стили для переведенных сегментов текста.
 * @param node Узел TextNode, которому устанавливается текст.
 * @param originalSegments Оригинальные сегменты до перевода.
 * @param settledResults Результаты промисов перевода сегментов (для получения длины переведенного текста).
 */
export async function restoreStylesForSegments(
    node: TextNode,
    originalSegments: readonly StyledTextSegment[],
    settledResults: readonly PromiseSettledResult<{ index: number; text: string; skipped: boolean; }>[],
    fallbackMap: Record<string, FontName> = {}
): Promise<void> {
    console.log('[restoreStyles] Starting style restoration...');
    console.log('[restoreStyles] Original Segments:', JSON.parse(JSON.stringify(originalSegments))); // Глубокое копирование для лога
    console.log('[restoreStyles] Settled Results:', JSON.parse(JSON.stringify(settledResults)));
    
    // --- Эксперимент: Применяем заливку первого сегмента ко всему тексту ДО цикла ---
    if (originalSegments.length > 0) {
        const firstSegmentFill = originalSegments[0].fills;
        if (firstSegmentFill && typeof firstSegmentFill !== 'symbol') {
            try {
                console.log(`[restoreStyles] Pre-applying first segment fill to [0, ${node.characters.length}]`);
                await node.setRangeFills(0, node.characters.length, firstSegmentFill);
            } catch (preFillError: any) {
                 console.error(`[restoreStyles] Error pre-applying fill:`, preFillError.message);
            }
        }
    }
    // --- Конец эксперимента ---

    let currentPosition = 0;

    for (let i = 0; i < originalSegments.length; i++) {
        const originalSegment = originalSegments[i];
        const result = settledResults[i];

        let translatedSegmentLength = 0;
        if (result.status === 'fulfilled') {
            translatedSegmentLength = result.value.text.length;
        } else {
            translatedSegmentLength = originalSegment.characters.length; 
            console.warn(`[restoreStyles] Segment ${i} translation failed or was skipped, using original length ${translatedSegmentLength}`);
        }

        // ЛОГ: Проверяем вычисленную длину
        console.log(`[restoreStyles] Calculated length for segment ${i}: ${translatedSegmentLength}`);

        const start = currentPosition;
        const end = currentPosition + translatedSegmentLength;

        console.log(`[restoreStyles] Applying styles for segment ${i}: range [${start}, ${end}]`);

        if (start === end) {
            console.log(`[restoreStyles] Skipping segment ${i} because length is 0.`);
            // Не нужно ничего делать для пустого сегмента, просто двигаем позицию (она не изменится)
            continue; 
        }

        try {
            // Применяем основные стили
            console.log(`  -> Font: ${JSON.stringify(originalSegment.fontName)}, Size: ${originalSegment.fontSize}`);
            // Подменяем шрифт на фолбэк при недоступности
            let fontToApply = originalSegment.fontName as unknown as FontName;
            if (typeof (originalSegment.fontName as any) !== 'symbol') {
                const desired = originalSegment.fontName as unknown as FontName;
                const desiredKey = `${desired.family}__${desired.style}`;
                const fb = fallbackMap[desiredKey];
                if (fb) {
                    console.log(`  -> Using fallback font for segment ${i}: ${fb.family} ${fb.style}`);
                    fontToApply = fb;
                }
            }
            await node.setRangeFontName(start, end, fontToApply); // Шрифт обязателен
            if(originalSegment.fontSize) await node.setRangeFontSize(start, end, originalSegment.fontSize);
            
            // Применяем заливку, НО ТОЛЬКО для второго и последующих сегментов
            if (i > 0 && originalSegment.fills) { // Добавили i > 0
                if (typeof originalSegment.fills !== 'symbol') {
                    console.log(`  -> Applying Fill for segment ${i}: ${JSON.stringify(originalSegment.fills)}`);
                    await node.setRangeFills(start, end, originalSegment.fills);
                } else {
                    console.warn(`[restoreStyles] Skipping mixed fills for segment ${i}`);
                }
            } else if (i === 0) {
                 console.log(`  -> Skipping Fill for segment 0 (already pre-applied).`);
            }
            
            // Добавляем другие стили по мере необходимости и их доступности в originalSegment
            if (originalSegment.letterSpacing) await node.setRangeLetterSpacing(start, end, originalSegment.letterSpacing);
            if (originalSegment.lineHeight) await node.setRangeLineHeight(start, end, originalSegment.lineHeight);
            if (originalSegment.textCase) await node.setRangeTextCase(start, end, originalSegment.textCase);
            if (originalSegment.textDecoration) await node.setRangeTextDecoration(start, end, originalSegment.textDecoration);
            if (originalSegment.hyperlink) await node.setRangeHyperlink(start, end, originalSegment.hyperlink);
            if (originalSegment.listOptions) await node.setRangeListOptions(start, end, originalSegment.listOptions);
            if (originalSegment.indentation) await node.setRangeIndentation(start, end, originalSegment.indentation);
            if (originalSegment.paragraphIndent) await node.setRangeParagraphIndent(start, end, originalSegment.paragraphIndent);
            if (originalSegment.paragraphSpacing) await node.setRangeParagraphSpacing(start, end, originalSegment.paragraphSpacing);
            //fontWeight удален, т.к. нет setRangeFontWeight

        } catch (styleError: any) {
            // Логируем ошибку применения конкретного стиля, но продолжаем
            console.error(`[restoreStyles] Error applying style for segment ${i} [${start}, ${end}]:`, styleError.message);
            // Можно добавить этот error в какой-то массив и вернуть/выбросить в конце, если нужно
        }

        currentPosition = end; // Сдвигаем позицию для следующего сегмента
    }
     console.log('[restoreStyles] Style restoration finished.');
} 