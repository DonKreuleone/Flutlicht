// Einstiegspunkt der Web-App.
import React from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import { App } from './App';
import { applyTheme, S, bump, autoCloudSync } from './store';
import { requestPersistence } from './storage';
import { rememberVisit } from './screens/report';

declare const __APP_VERSION__: string;
(globalThis as any).__APP_VERSION__ = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'dev';

applyTheme();
void requestPersistence();

// Optionale, berechtigt bereitgestellte Original- oder Fremdgrafiken (siehe docs/GRAFIKEN.md)
fetch('custom/icons.json').then((r) => (r.ok ? r.json() : null)).then((j) => { if (j && typeof j === 'object') { window.__iconOverrides = j; bump(); } }).catch(() => {});

// Offline-Fähigkeit: Service Worker nur in sicherem Kontext und außerhalb von Vorschaurahmen
if ('serviceWorker' in navigator && window.isSecureContext && window.top === window.self && !(globalThis as any).__NO_SW__) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); });
}

// Beim Verlassen der App den aktuellen Stand in die Cloud sichern (falls angemeldet)
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { void autoCloudSync(true); if (!S.report) rememberVisit(); } });
window.addEventListener('pagehide', () => { if (!S.report) rememberVisit(); });

window.addEventListener('beforeunload', (e) => {
  if (S.run && !S.runDone) { e.preventDefault(); e.returnValue = ''; }
});

createRoot(document.getElementById('root')!).render(<App />);
