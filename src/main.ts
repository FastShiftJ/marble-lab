import RAPIER from '@dimforge/rapier3d-compat';
import { App } from './app/App';
import './ui/styles.css';

const boot = document.createElement('div');
boot.className = 'boot';
boot.innerHTML = '<div class="boot-inner"><div class="boot-orb"></div><div class="boot-title">Marble Lab</div><div class="boot-sub">Fast-Shift_J Studios</div></div>';
document.body.append(boot);

async function main(): Promise<void> {
  await RAPIER.init();
  const app = new App(document.getElementById('stage')!, document.getElementById('ui')!);
  app.start();
  (window as unknown as { __app: App }).__app = app;
  requestAnimationFrame(() => {
    boot.classList.add('hide');
    setTimeout(() => boot.remove(), 700);
  });
}

main().catch((e: unknown) => {
  console.error(e);
  boot.querySelector('.boot-sub')!.textContent = 'WebGL oder WebAssembly wird von diesem Browser nicht unterstützt.';
});
