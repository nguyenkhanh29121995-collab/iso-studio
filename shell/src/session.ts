/** Signing in and out, and the data the shell shows (all of it read from the engines through the gateway). */
import * as api from './api';
import { setCloudDiagrams, refreshLocalDiagrams } from './bridge';
import { getState, setState, type User } from './store';

export async function bootSession() {
  const me = await api.currentUser();
  if (me?.user) return enter(me.user);
  setState({ auth: 'signedOut', drawOnly: !!me?.drawOnly, firstRun: await api.loginHelp() });
}

/** Signed in (to the Diagram engine, which keeps the studio's accounts): both modules know the person now. */
export async function enter(user: User) {
  setState({ auth: 'signedIn', user, diagramAccount: 'ok', drawOnly: false });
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
