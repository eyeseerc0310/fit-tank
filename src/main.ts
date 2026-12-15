import './styles/base.css';
import './styles/components.css';
import './styles/workout.css';
import './styles/player.css';
import { registerSW } from 'virtual:pwa-register';
import { load } from './store';
import { applyTheme, bindEvents, render } from './ui/app';
import { bindImport } from './views/settings';
import { resumeOnStart } from './views/player';
import './views/home';
import './views/workout';
import './views/builder';
import './views/player';
import './views/history';
import './views/food';

async function start(): Promise<void> {
  bindEvents();
  bindImport();
  try {
    await load();
  } catch (err) {
    console.error(err);
    document.getElementById('app')!.innerHTML = '<p class="boot-error">This browser blocked storage (private mode?). Fit Tank needs it to save your workouts.</p>';
    return;
  }
  applyTheme();
  render();
  document.documentElement.classList.add('ready');
  resumeOnStart();
}
void start();

// Offline support: cache the app and update quietly in the background.
if (import.meta.env.PROD) registerSW({ immediate: true });
