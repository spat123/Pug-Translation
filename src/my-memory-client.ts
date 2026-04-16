/**
 * Translates text using the MyMemory API.
 * Note: MyMemory provides machine translation suggestions from various sources 
 *       and translation memory. Quality might vary. It also has usage limits 
 *       for anonymous users.
 * @param text The text to translate.
 * @param targetLang The target language code (e.g., 'en', 'ru').
 * @param sourceLang The source language code (e.g., 'auto', 'en'). Defaults to 'auto'.
 *                   MyMemory uses 'auto' or specific codes like 'en-GB'.
 * @returns A promise that resolves with the translated text.
 * @throws An error if the translation fails or the response indicates an error.
 */
export async function translateTextMyMemory(
  text: string,
  targetLang: string,
  sourceLang: string = 'auto'
): Promise<string> {
  if (!text.trim()) {
    return text; // Don't translate empty strings
  }

  // Format language pair for MyMemory (e.g., 'en|it')
  // MyMemory seems less reliable with 'auto' than Google/Libre, but we'll try.
  const langPair = `${sourceLang}|${targetLang}`;
  const apiUrl = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${langPair}`;

  // Optional: Add an email for higher usage limits (not implemented here for simplicity)
  // const userEmail = 'your-email@example.com'; // Replace with actual email if desired
  // apiUrl += `&de=${userEmail}`;

  try {
    const response = await fetch(apiUrl);

    if (!response.ok) {
      throw new Error(`MyMemory API HTTP error ${response.status}: ${response.statusText}`);
    }

    const data = await response.json();

    // Check MyMemory specific response structure
    if (data && data.responseData && data.responseData.translatedText) {
      // Additional check for potential errors indicated in the response itself
      if (data.responseStatus && data.responseStatus !== 200) {
          const details = data.responseDetails || 'No details provided';
          console.warn(`MyMemory API reported status ${data.responseStatus}: ${details}`);
          // Decide if we should throw an error or return the (potentially bad) translation
          // For now, let's return it but log a warning.
          // throw new Error(`MyMemory error: ${details}`); 
      }
      // MyMemory sometimes returns the original text if it can't translate
      // or if the quality is too low. We might want to check `data.responseData.match` score?
      // For now, we just return what it gives.
      return data.responseData.translatedText;
    } else if (data && data.responseStatus && data.responseStatus !== 200) {
        // Handle cases where translation failed but error is in status
        throw new Error(`MyMemory API error: ${data.responseDetails || `Status ${data.responseStatus}`}`);
    } else {
      console.error('Unexpected response structure from MyMemory API:', data);
      throw new Error('Could not parse MyMemory response or find translatedText.');
    }

  } catch (error) {
    console.error('MyMemory API request failed:', error);
    // Add specific API name to the error message
    throw new Error(`Translation failed (MyMemory): ${error instanceof Error ? error.message : String(error)}`);
  }
} 