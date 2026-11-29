import { mkdir, readFile, writeFile } from 'node:fs/promises';

const [template, styles, script] = await Promise.all([
  readFile('src/template.html', 'utf8'),
  readFile('src/styles.css', 'utf8'),
  readFile('src/app.js', 'utf8'),
]);

if (!template.includes('{{STYLES}}') || !template.includes('{{SCRIPT}}')) {
  throw new Error('Template placeholders are missing. Run npm run split to restore them.');
}

const output = template
  .replace('{{STYLES}}', styles)
  .replace('{{SCRIPT}}', script)
  .replace('{{PWA_HEAD}}', `
<link rel="manifest" href="./manifest.webmanifest">
<meta name="theme-color" content="#f6f5f3">
<link rel="icon" href="./icons/icon-192.png" sizes="192x192" type="image/png">`)
  .replace('{{PWA_SW_REGISTRATION}}', `
<aside id="app-update" hidden>
  <span role="status">Доступне оновлення Timeplanner</span>
  <button type="button" id="app-update-reload">Оновити</button>
</aside>
<script>
if ('serviceWorker' in navigator) {
  const serviceWorker = navigator.serviceWorker;
  let hadController = Boolean(serviceWorker.controller);
  let registration;
  let lastCheck = 0;

  function checkForUpdate() {
    if (!registration || Date.now() - lastCheck < 30000) return;
    lastCheck = Date.now();
    registration.update().catch(() => {});
  }

  serviceWorker.addEventListener('controllerchange', () => {
    if (hadController) document.getElementById('app-update').hidden = false;
    hadController = true;
  });
  document.getElementById('app-update-reload').addEventListener('click', () => location.reload());
  window.addEventListener('load', () => {
    serviceWorker.register('./sw.js', { updateViaCache: 'none' })
      .then(result => { registration = result; checkForUpdate(); })
      .catch(() => {});
  });
  window.addEventListener('focus', checkForUpdate);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) checkForUpdate();
  });
}
</script>
`);

if (process.argv.includes('--verify')) {
  const required = ['manifest.webmanifest', "serviceWorker.register('./sw.js'", 'id="planModeDialog"'];
  if (required.some((value) => !output.includes(value))) {
    throw new Error('The PWA build is missing a required integration.');
  }
  console.log('Verified: the PWA build contains the required integrations.');
} else {
  await writeFile('index.html', output);
  console.log('Built index.html for GitHub Pages.');
}
