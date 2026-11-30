import { readFile, writeFile } from 'node:fs/promises';

const [mobile, desktopCss] = await Promise.all([
  readFile('index.html', 'utf8'),
  readFile('desktop.css', 'utf8'),
]);

const swBlock = /<aside id="app-update"[^>]*>[\s\S]*?<\/aside>\s*<script>\s*if \('serviceWorker' in navigator\) \{[\s\S]*?\}\s*<\/script>/;
if (!mobile.includes('</style>') || !mobile.includes('<div class="app">') || !swBlock.test(mobile)) {
  throw new Error('Mobile HTML structure changed; review the desktop builder.');
}

const desktop = mobile
  .replace('width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no', 'width=device-width, initial-scale=1.0')
  .replace('<title>Коли мені треба</title>', '<title>Коли мені треба — десктоп</title>')
  .replace(/<link rel="manifest"[^>]*>\s*<meta name="theme-color"[^>]*>\s*<link rel="icon"[^>]*>/, '')
  .replace('</style>', `${desktopCss}\n</style>`)
  .replace('<div class="app">', '<div class="app">\n<header class="desktop-heading"><h1>Коли мені треба</h1><span>Плануйте завдання й переглядайте таймлайн поруч</span></header>')
  .replace('  <div class="panel active" id="panel-plan">', '  <div class="panel active" id="panel-plan">\n    <h2 class="panel-title">План завдань</h2>')
  .replace('  <div class="panel" id="panel-tl">', '  <div class="panel" id="panel-tl">\n    <h2 class="panel-title">Таймлайн</h2>')
  .replaceAll('kmt6', 'kmt6_desktop')
  .replace(swBlock, '')
  .replace('  if(tab===\'tl\'){', '  if(tab===\'tl\' || tab!==\'events\' && window.matchMedia(\'(min-width:900px)\').matches){')
  .replace("document.getElementById('scrollArea').scrollTop=0;", "if(window.matchMedia('(min-width:900px)').matches){document.getElementById('panel-'+tab).scrollTop=0;}else{document.getElementById('scrollArea').scrollTop=0;}")
  .replaceAll("const scrollArea=document.getElementById('scrollArea');", "const scrollArea=document.getElementById(window.matchMedia('(min-width:900px)').matches?'panel-plan':'scrollArea');")
  .replace("// Block browser text selection everywhere except inputs", "if(window.matchMedia('(min-width:900px)').matches){\n  renderTimeline();\n  if(!tlTickInterval)tlTickInterval=setInterval(refreshTimeline,1000);\n}\n\n// Block browser text selection everywhere except inputs")
  .replace(/\/\/ Block browser text selection everywhere except inputs[\s\S]*?(?=<\/script>)/, '');

await writeFile('timeplanner-desktop.html', desktop);
console.log('Built standalone timeplanner-desktop.html');
