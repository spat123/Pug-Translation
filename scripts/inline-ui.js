const fs = require('fs');
const path = require('path');

// Пути к файлам
const templatePath = path.resolve(__dirname, '../src/ui.html');
const jsPath = path.resolve(__dirname, '../dist/ui.js');
const cssPath = path.resolve(__dirname, '../dist/ui.css'); // <<< Путь к CSS
const outputPath = path.resolve(__dirname, '../dist/ui.html');
const scriptPlaceholder = '<!-- UI_SCRIPT_PLACEHOLDER -->';
const stylePlaceholder = '/* UI_STYLE_PLACEHOLDER */'; // <<< Плейсхолдер для CSS

try {
    // Читаем шаблон, JS и CSS файлы
    let template = fs.readFileSync(templatePath, 'utf8');
    const css = fs.readFileSync(cssPath, 'utf8'); // <<< Читаем CSS
    let js = fs.readFileSync(jsPath, 'utf8');

    // Экранируем </script> внутри JS-кода
    js = js.replace(/<\/script>/g, '<\\/script>');

    // --- Встраивание CSS (Явная версия) ---
    const cssInsertionPoint = template.indexOf(stylePlaceholder);
    if (cssInsertionPoint === -1) {
        throw new Error(`Style placeholder "${stylePlaceholder}" not found in ${templatePath}.`);
    }
    template =
        template.substring(0, cssInsertionPoint) +
        `\n${css}\n` +
        template.substring(cssInsertionPoint + stylePlaceholder.length);

    // --- Встраивание JS (Явная версия) ---
    const jsInsertionPoint = template.indexOf(scriptPlaceholder);
    if (jsInsertionPoint === -1) {
        throw new Error(`Script placeholder "${scriptPlaceholder}" not found in ${templatePath}.`);
    }
    // Добавляем тег <script> вокруг содержимого JS
    template =
        template.substring(0, jsInsertionPoint) +
        `<script>\n${js}\n</script>` +
        template.substring(jsInsertionPoint + scriptPlaceholder.length);

    // Записываем финальный HTML-файл
    fs.writeFileSync(outputPath, template, 'utf8');

    console.log('Successfully created dist/ui.html with inlined CSS and script (explicit method).');
} catch (error) {
    console.error('Error creating inlined ui.html:', error);
    process.exit(1); // Выходим с ошибкой
}
