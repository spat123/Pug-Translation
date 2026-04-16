/**
 * Переводит текст с помощью неофициального API Google Translate.
 * ВНИМАНИЕ: Этот API не является официальным, его работа не гарантирована,
 * он может перестать работать или изменить формат ответа в любой момент.
 * @param text Текст для перевода.
 * @param targetLang Код целевого языка (например, 'en', 'ru').
 * @returns Промис с переведенным текстом.
 * @throws Ошибку, если перевод не удался.
 */
export async function translateText(text: string, targetLang: string): Promise<string> {
  if (!text.trim()) {
    return text; // Не переводим пустые строки
  }

  // Добавим задержку, чтобы снизить риск блокировки (можно настроить)
  // await new Promise(resolve => setTimeout(resolve, 50));

  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${targetLang}&dt=t&q=${encodeURIComponent(text)}`;

  try {
    const response = await fetch(url);

    if (!response.ok) {
      let errorText = `HTTP error ${response.status}`;
      try {
        const errorData = await response.text();
        if (errorData.length > 0 && errorData.length < 500) {
            errorText = `${errorText}: ${errorData}`;
        }
      } catch (e) { /* Игнорируем */ }
      throw new Error(errorText);
    }

    const data = await response.json();

    if (Array.isArray(data) && Array.isArray(data[0]) && Array.isArray(data[0][0]) && typeof data[0][0][0] === 'string') {
      const translated = data[0].map((segment: any[]) => segment[0]).join('');
      return translated;
    } else {
      console.error('Unexpected response structure from Google Translate API:', data);
      throw new Error('Could not parse translation response.');
    }

  } catch (error) {
    console.error('Google Translate API request failed:', error);
    throw new Error(`Translation failed: ${error instanceof Error ? error.message : String(error)}`);
  }
} 