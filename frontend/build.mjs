import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_PATH = path.join(ROOT, 'app', 'src', 'main', 'assets', 'tool.html');

export function buildToolHtml() {
    const styles = fs.readFileSync(path.join(__dirname, 'styles.css'), 'utf8').replace(/\r\n/g, '\n');
    const bodyMarkup = fs.readFileSync(path.join(__dirname, 'body.html'), 'utf8').replace(/\r\n/g, '\n');
    const baseScripts = fs.readFileSync(path.join(__dirname, 'base_scripts.js'), 'utf8').replace(/\r\n/g, '\n');
    const controllers = fs.readFileSync(path.join(__dirname, 'controllers.js'), 'utf8').replace(/\r\n/g, '\n');

    const fullHtml = `<!DOCTYPE html>
<html lang="ko" class="dark">
<head>
    <meta charset="utf-8"/>
    <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover"/>
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none'; form-action 'none'; frame-src 'none'; object-src 'none';"/>
    <title>테코 (TECO)</title>
    <style>
${styles}
    </style>
</head>
<body>
${bodyMarkup}
<script>
${baseScripts}

${controllers}
</script>
</body>
</html>`;

    const scriptTags = [...fullHtml.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)];
    if (scriptTags.length !== 1) {
        throw new Error(`Expected exactly 1 <script> tag in tool.html, got ${scriptTags.length}`);
    }
    for (const bad of ['tecoDemoStorage', 'unsafe-eval', 'dbgta.co.kr', '원자시계', 'OkHttp', 'Playwright']) {
        if (fullHtml.includes(bad)) {
            throw new Error(`Forbidden string found in tool.html: ${bad}`);
        }
    }
    new Function(scriptTags[0][1]);
    return fullHtml;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
    const built = buildToolHtml();
    const bytes = Buffer.byteLength(built, 'utf8');
    if (process.argv.includes('--check')) {
        const current = fs.existsSync(OUT_PATH) ? fs.readFileSync(OUT_PATH, 'utf8').replace(/\r\n/g, '\n') : '';
        if (current !== built) {
            console.error(`ERROR: ${path.relative(ROOT, OUT_PATH)} is out of sync with frontend/ sources. Run: node frontend/build.mjs`);
            process.exit(1);
        }
        console.log(`frontend/build.mjs --check PASS (${bytes} bytes, syntax OK)`);
    } else {
        fs.writeFileSync(OUT_PATH, built, 'utf8');
        console.log(`Built ${path.relative(ROOT, OUT_PATH)} (${bytes} bytes, syntax OK)`);
    }
}
