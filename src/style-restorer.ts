/// <reference types="@figma/plugin-typings" />

/**
 * Восстанавливает стили для переведенных сегментов текста.
 */
export async function restoreStylesForSegments(
    node: TextNode,
    originalSegments: readonly StyledTextSegment[],
    settledResults: readonly PromiseSettledResult<{
        index: number;
        text: string;
        skipped: boolean;
    }>[],
    fallbackMap: Record<string, FontName> = {}
): Promise<void> {
    if (originalSegments.length > 0) {
        const firstSegmentFill = originalSegments[0].fills;
        if (firstSegmentFill && typeof firstSegmentFill !== 'symbol') {
            try {
                await node.setRangeFills(0, node.characters.length, firstSegmentFill);
            } catch (preFillError: unknown) {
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
        if (result.status === 'fulfilled') {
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
            let fontToApply = originalSegment.fontName as unknown as FontName;
            if (typeof (originalSegment.fontName as FontName | symbol) !== 'symbol') {
                const desired = originalSegment.fontName as FontName;
                const desiredKey = `${desired.family}__${desired.style}`;
                const fb = fallbackMap[desiredKey];
                if (fb) fontToApply = fb;
            }
            await node.setRangeFontName(start, end, fontToApply);
            if (originalSegment.fontSize)
                await node.setRangeFontSize(start, end, originalSegment.fontSize);

            if (i > 0 && originalSegment.fills) {
                if (typeof originalSegment.fills !== 'symbol') {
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
        } catch (styleError: unknown) {
            const msg = styleError instanceof Error ? styleError.message : String(styleError);
            console.error(
                `[restoreStyles] Error applying style for segment ${i} [${start}, ${end}]:`,
                msg
            );
        }

        currentPosition = end;
    }
}
