/** Signing in and out, and the data the shell shows (all of it read from the engines through the gateway). */
import * as api from './api';
import { setCloudDiagrams, refreshLocalDiagrams } from './bridge';
import { getState, setState, type User } from './store';

export async function bootSession() {
  const user = await api.currentUser();
  if (user) return enter(user);
  setState({ auth: 'signedOut', firstRun: await api.loginHelp() });
}

export async function enter(user: User) {
  setState({ auth: 'signedIn', user, diagramAccount: 'pending' });
  const linked = await api.connectDiagramAccount();
  setState({ diagramAccount: linked ? 'ok' : 'off' });
  await refreshData();
}

export async function refreshData() {
  const [ws, history, health, cloud] = await Promise.all([
    api.loadWorkspace(), api.loadHistory(8), api.health(),
    getState().diagramAccount === 'ok' ? api.loadCloudDiagrams() : Promise.resolve([]),
  ]);
  if (ws) setState({ collections: ws.collections, environments: ws.environments, activeEnvironment: ws.active });
  setState({ history, health });
  setCloudDiagrams(cloud);
  void refreshLocalDiagrams();
}

export async function signOutEverywhere() {
  await api.signOut();
  // the module frames hold the old sessions: start the page again
  location.replace(location.pathname + '#/home');
  location.reload();
}
