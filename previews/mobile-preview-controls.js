import { mountHudEditor } from './mobile-hud-editor.js';

const stage = document.querySelector('main');
const phone = document.querySelector('.phone');
const game = document.querySelector('iframe');
const dimensions = document.querySelector('#dimensions');
const appWindow = new URLSearchParams(location.search).has('window');
const setHudOrientation = mountHudEditor(game);
let landscape = false;

if (appWindow) document.body.classList.add('app-window');

function fitPhone() {
  const width = landscape ? 812 : 375;
  const height = landscape ? 375 : 812;
  // Scale the display while keeping the game's CSS viewport at the chosen size.
  const scale = Math.min(1, stage.clientWidth / width, stage.clientHeight / height);
  phone.style.width = `${width * scale}px`;
  phone.style.height = `${height * scale}px`;
  game.style.width = `${width}px`;
  game.style.height = `${height}px`;
  game.style.transform = `scale(${scale})`;
}

function showOrientation() {
  const orientation = landscape ? 'Landscape' : 'Portrait';
  dimensions.textContent = `${landscape ? '812 × 375' : '375 × 812'} · ${orientation}`;
  // The Windows launcher watches this title to resize the existing browser window.
  if (appWindow) document.title = `The Last Lantern Mobile Preview - ${orientation}`;
  fitPhone();
  setHudOrientation(landscape);
}

document.querySelector('#rotate').addEventListener('click', () => {
  landscape = !landscape;
  showOrientation();
});
showOrientation();
new ResizeObserver(fitPhone).observe(stage);
