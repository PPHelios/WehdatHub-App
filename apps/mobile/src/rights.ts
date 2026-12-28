import { useQuery } from '@tanstack/react-query';
import { setSoloAccount } from './soloAccount';
import type { ApiWorkspace, Rights, Nav } from '@wehdathub/shared';
import { meOptions } from './queries';
import { useAuth } from './auth';

/** Until the server answers, assume a plain broker: the server still refuses anything not allowed. */
/** Who reviews unit reports (the server: managers and data entry). */
export const seesReports = (r: Rights) => r.manager || r.agencyOwner || r.dataEntry;

const PLAIN: Rights = { addUnits: true, editUnits: true, leads: true, search: true, team: false, owners: false, manager: false, agencyOwner: false, dataEntry: false, teamLead: false, recordMoney: false };

/** What the signed-in person may do, kept for a day so it also works with no signal. */
export function useRights(): Rights {
  const signedIn = useAuth((s) => s.status === 'signedIn');
  const q = useQuery(meOptions(signedIn));
  return q.data?.rights ?? PLAIN;
}

/** Whether a workspace is a single-person solo account. */
export const isSoloWorkspace = (ws?: ApiWorkspace | null): boolean => Boolean(ws?.solo || ws?.mode === 'solo');

/** Rights plus server-driven nav, workspace, and invite roles so screens can adapt per tier cleanly. */
export function useRightsState(): {
  rights: Rights;
  ready: boolean;
  nav: Nav | undefined;
  workspace: ApiWorkspace | null | undefined;
  inviteRoles: string[] | undefined;
  /** The owner of the app itself (not of an agency), as the server says. */
  platformOwner: boolean;
} {
  const signedIn = useAuth((s) => s.status === 'signedIn');
  const q = useQuery(meOptions(signedIn));
  setSoloAccount(signedIn && isSoloWorkspace(q.data?.workspace));
  return {
    rights: q.data?.rights ?? PLAIN,
    ready: !q.isPending,
    nav: q.data?.nav,
    workspace: q.data?.workspace,
    inviteRoles: q.data?.inviteRoles,
    platformOwner: signedIn && q.data?.platformOwner === true,
  };
}

/** Whether a server-driven nav destination app name is enabled for this workspace and role. */
export function hasNavApp(nav: Nav | undefined, app: string): boolean {
  if (!nav) return false;
  return nav.tabs.some((item) => item.app === app) || nav.groups.some((g) => g.items.some((item) => item.app === app));
}
