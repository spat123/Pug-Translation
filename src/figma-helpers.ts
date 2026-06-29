/// <reference types="@figma/plugin-typings" />

/**
 * Рекурсивно находит все текстовые узлы внутри данного узла или массива узлов.
 * @param nodes Узел или массив узлов для поиска.
 * @returns Массив найденных текстовых узлов.
 */
export function findAllTextNodes(nodes: readonly SceneNode[]): TextNode[] {
    const textNodes: TextNode[] = [];

    function traverse(node: SceneNode) {
        if (node.type === 'TEXT') {
            textNodes.push(node);
        } else if ('children' in node) {
            // Проверяем наличие свойства children и что это массив
            if (Array.isArray(node.children)) {
                node.children.forEach(traverse);
            }
        }
    }

    nodes.forEach(traverse);
    return textNodes;
}

/**
 * Собирает все уникальные шрифты из массива текстовых узлов, включая сегменты.
 * @param textNodes Массив текстовых узлов.
 * @returns Массив уникальных объектов FontName.
 */
export function collectUniqueFontsFromNodes(textNodes: TextNode[]): FontName[] {
    const allFonts = new Map<string, FontName>();
    textNodes.forEach((node) => {
        if (typeof node.fontName === 'symbol') {
            const segments = node.getStyledTextSegments(['fontName']);
            segments.forEach((segment) => {
                const fontKey = `${segment.fontName.family}-${segment.fontName.style}`;
                if (!allFonts.has(fontKey)) {
                    allFonts.set(fontKey, segment.fontName);
                }
            });
        } else if (node.fontName) {
            // Check if fontName exists
            const fontKey = `${node.fontName.family}-${node.fontName.style}`;
            if (!allFonts.has(fontKey)) {
                allFonts.set(fontKey, node.fontName);
            }
        }
    });
    return Array.from(allFonts.values());
}

/**
 * Возвращает Set доступных шрифтов в формате "family__style" и карту family -> стили.
 */
let cachedFontsIndex: {
    availableKeySet: Set<string>;
    familyToStyles: Map<string, Set<string>>;
} | null = null;
let cachedFontsAt = 0;
const FONTS_CACHE_TTL_MS = 60_000;

/**
 * Returns available fonts index, cached for 60s to avoid repeated listAvailableFontsAsync calls.
 */
export async function getAvailableFontsIndex(): Promise<{
    availableKeySet: Set<string>;
    familyToStyles: Map<string, Set<string>>;
}> {
    const now = Date.now();
    if (cachedFontsIndex && now - cachedFontsAt < FONTS_CACHE_TTL_MS) {
        return cachedFontsIndex;
    }

    const available = await figma.listAvailableFontsAsync();
    const availableKeySet = new Set<string>();
    const familyToStyles = new Map<string, Set<string>>();
    for (const f of available) {
        const key = `${f.fontName.family}__${f.fontName.style}`;
        availableKeySet.add(key);
        const set = familyToStyles.get(f.fontName.family) || new Set<string>();
        set.add(f.fontName.style);
        familyToStyles.set(f.fontName.family, set);
    }
    cachedFontsIndex = { availableKeySet, familyToStyles };
    cachedFontsAt = Date.now();
    return cachedFontsIndex;
}

/**
 * Подбирает фолбэк для недоступного шрифта: сначала Regular той же семьи, затем любой стиль семьи,
 * затем Inter Regular (если доступен). Если исходный шрифт доступен — возвращает его же.
 */
export function findFallbackFont(
    desired: FontName,
    availableKeySet: Set<string>,
    familyToStyles: Map<string, Set<string>>
): FontName | null {
    const desiredKey = `${desired.family}__${desired.style}`;
    if (availableKeySet.has(desiredKey)) return desired;

    // 1) Regular той же семьи
    const regularKey = `${desired.family}__Regular`;
    if (availableKeySet.has(regularKey)) return { family: desired.family, style: 'Regular' };

    // 2) Любой стиль той же семьи
    const styles = familyToStyles.get(desired.family);
    if (styles && styles.size > 0) {
        const firstStyle = Array.from(styles)[0];
        return { family: desired.family, style: firstStyle };
    }

    // 3) Inter Regular как общий фолбэк
    const interKey = `Inter__Regular`;
    if (availableKeySet.has(interKey)) return { family: 'Inter', style: 'Regular' };

    // 4) Ничего подходящего
    return null;
}

export interface PreloadFontsResult {
    loaded: FontName[];
    failed: FontName[];
    fallbackMap: Record<string, FontName>; // ключ: "family__style" недоступного -> загруженный фолбэк
}

/**
 * Безопасно предзагружает шрифты: грузит доступные, для недоступных строит карту фолбэков
 * и пытается загрузить фолбэки. Возвращает, что удалось/не удалось, и карту замен.
 */
export async function preloadFonts(fonts: FontName[]): Promise<PreloadFontsResult> {
    const { availableKeySet, familyToStyles } = await getAvailableFontsIndex();

    const uniqueDesiredKeys = new Set<string>();
    const desiredList: FontName[] = [];
    for (const f of fonts) {
        const key = `${f.family}__${f.style}`;
        if (!uniqueDesiredKeys.has(key)) {
            uniqueDesiredKeys.add(key);
            desiredList.push(f);
        }
    }

    const toLoad: FontName[] = [];
    const failed: FontName[] = [];
    const fallbackMap: Record<string, FontName> = {};

    for (const f of desiredList) {
        const key = `${f.family}__${f.style}`;
        const fallback = findFallbackFont(f, availableKeySet, familyToStyles);
        if (fallback) {
            toLoad.push(fallback);
            // Если подменили (т.е. не точное совпадение) — запишем в карту
            if (fallback.family !== f.family || fallback.style !== f.style) {
                fallbackMap[key] = fallback;
            }
        } else {
            failed.push(f);
        }
    }

    // Загружаем все найденные к загрузке (с повторами на случай совпадений не страшно)
    const loadUnique = new Map<string, FontName>();
    for (const f of toLoad) {
        loadUnique.set(`${f.family}__${f.style}`, f);
    }
    const uniqueToLoad = Array.from(loadUnique.values());

    const results = await Promise.allSettled(uniqueToLoad.map((f) => figma.loadFontAsync(f)));
    const loaded: FontName[] = [];
    const trulyFailedKeys = new Set<string>();
    results.forEach((r, i) => {
        const font = uniqueToLoad[i];
        const key = `${font.family}__${font.style}`;
        if (r.status === 'fulfilled') {
            loaded.push(font);
        } else {
            trulyFailedKeys.add(key);
        }
    });

    // Удаляем из fallbackMap те, чьи фолбэки реально не загрузились
    for (const desiredKey of Object.keys(fallbackMap)) {
        const fb = fallbackMap[desiredKey];
        const fbKey = `${fb.family}__${fb.style}`;
        if (trulyFailedKeys.has(fbKey)) {
            delete fallbackMap[desiredKey];
            // и помечаем исходный как failed
            const [family, style] = desiredKey.split('__');
            failed.push({ family, style } as FontName);
        }
    }

    console.log('Fonts preload summary:', {
        loaded: loaded.map((f) => `${f.family} ${f.style}`),
        failed: failed.map((f) => `${f.family} ${f.style}`),
        replaced: Object.entries(fallbackMap).map(([k, v]) => `${k} -> ${v.family} ${v.style}`),
    });

    return { loaded, failed, fallbackMap };
}
