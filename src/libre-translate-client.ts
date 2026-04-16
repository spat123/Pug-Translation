/**
 * Translates text using the LibreTranslate API.
 * @param text The text to translate.
 * @param targetLang The target language code (e.g., 'en', 'ru').
 * @param sourceLang The source language code (e.g., 'auto', 'en'). Defaults to 'auto'.
 * @returns A promise that resolves with the translated text.
 * @throws An error if the translation fails.
 */
export async function translateTextLibre(
  text: string,
  targetLang: string,
  sourceLang: string = 'auto' // LibreTranslate supports 'auto'
): Promise<string> {
  if (!text.trim()) {
    return text; // Don't translate empty strings
  }

  // Using a public instance for now. Consider allowing custom instances later.
  const libreTranslateUrl = 'https://libretranslate.de/translate'; 

  try {
    const response = await fetch(libreTranslateUrl, {
      method: 'POST',
      body: JSON.stringify({
        q: text,
        source: sourceLang,
        target: targetLang,
        format: 'text' // Request plain text translation
      }),
      headers: {
        'Content-Type': 'application/json'
      }
    });

    if (!response.ok) {
      let errorText = `LibreTranslate API error ${response.status}`;
      try {
        // Try to get more details from the response body
        const errorData = await response.json();
        errorText = `${errorText}: ${(errorData && errorData.error) ? errorData.error : response.statusText}`;
      } catch (e) {
         // If parsing fails, stick to the status text
         errorText = `${errorText}: ${response.statusText}`;
      }
      throw new Error(errorText);
    }

    const data = await response.json();

    if (data && typeof data.translatedText === 'string') {
      return data.translatedText;
    } else {
      console.error('Unexpected response structure from LibreTranslate API:', data);
      throw new Error('Could not parse LibreTranslate response.');
    }

  } catch (error) {
    console.error('LibreTranslate API request failed:', error); // Логируем исходную ошибку
    // Улучшаем извлечение сообщения об ошибке
    let detailMessage = 'Unknown error';
    if (error instanceof Error) {
        detailMessage = error.message; // Стандартная ошибка
    } else if (typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string') {
         // Попытка извлечь сообщение из объекта (например, FetchError)
         detailMessage = error.message;
    } else {
        // Крайний случай - преобразовать в строку
        detailMessage = String(error);
    }
    // Создаем новую ошибку с понятным сообщением
    throw new Error(`Translation failed (LibreTranslate): ${detailMessage}`);
  }
} 