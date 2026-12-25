import { useAuth } from './auth';
import { listsStore } from './lists';
import { clearPlaces } from './placeList';
import { saveServer } from './server';

/** Changes server and opens that server's own session (or its sign-in page). Nothing cached crosses over. */
export async function switchServer(staging: boolean, clearQueries: () => void) {
  useAuth.setState({ status: 'loading', token: null, broker: null, agencyName: null });
  await saveServer(staging);
  clearQueries();
  await listsStore.removeClient();
  await clearPlaces().catch(() => undefined);
  await useAuth.getState().restore();
}
