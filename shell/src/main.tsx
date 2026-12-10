import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../../design/tokens.css';
import './styles/fonts.css';
import './styles/shell.css';
import { App } from './App';
import { installBridge } from './bridge';
import { follow, installRouter } from './router';
import { bootSession } from './session';
import { installShortcuts } from './shortcuts';
import { getState } from './store';

document.documentElement.dataset.theme = getState().resolvedTheme;
installBridge(follow);
installRouter();
installShortcuts();
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
void bootSession();
