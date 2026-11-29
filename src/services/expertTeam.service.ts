import { TEAM_ROLES, type TeamRole, TEAM_ROLE_OPTIONS } from '../constants/teamRoles';

export { TEAM_ROLES, type TeamRole, TEAM_ROLE_OPTIONS };

export interface ClientExpertTeamMember {
  expertId: string;
  role?: string;
}

export interface ClientExpertTeam {
  id: string;
  name: string;
  expertIds: string[];
  members: ClientExpertTeamMember[];
  createdAt: string;
  updatedAt: string;
}

const STORAGE_KEY = 'crm_client_expert_teams';
export const TEAMS_UPDATED_EVENT = 'crm_expert_teams_changed';

function notifyTeamsChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(TEAMS_UPDATED_EVENT));
  }
}

export function teamHasUnassignedRole(team: ClientExpertTeam): boolean {
  if (!team.members || team.members.length === 0) return false;
  return team.members.some((m) => !m.role || !m.role.trim());
}

export function getClientExpertTeams(): ClientExpertTeam[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item) => {
      let members: ClientExpertTeamMember[] = [];
      if (Array.isArray(item.members)) {
        members = item.members
          .filter((m: unknown) => m && typeof m === 'object')
          .map((m: { expertId?: unknown; role?: unknown }) => ({
            expertId: String(m.expertId || '').trim(),
            role: m.role ? String(m.role).trim() : '',
          }))
          .filter((m: ClientExpertTeamMember) => Boolean(m.expertId));
      } else if (Array.isArray(item.expertIds)) {
        members = item.expertIds
          .map(String)
          .filter(Boolean)
          .map((id: string) => ({
            expertId: id,
            role: '',
          }));
      }

      const expertIds = members.map((m) => m.expertId);

      return {
        id: String(item.id || ''),
        name: String(item.name || '').trim(),
        expertIds,
        members,
        createdAt: item.createdAt || new Date().toISOString(),
        updatedAt: item.updatedAt || item.createdAt || new Date().toISOString(),
      };
    });
  } catch (error) {
    console.error('Lỗi khi đọc danh sách đội từ localStorage:', error);
    return [];
  }
}

export function saveClientExpertTeams(teams: ClientExpertTeam[]): void {
  try {
    const normalized = teams.map((team) => {
      const members = Array.isArray(team.members) ? team.members : [];
      return {
        ...team,
        members,
        expertIds: members.map((m) => m.expertId),
      };
    });
    localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
    notifyTeamsChanged();
  } catch (error) {
    console.error('Lỗi khi lưu danh sách đội vào localStorage:', error);
  }
}

export function createClientExpertTeam(
  name: string,
  members: ClientExpertTeamMember[] = [],
): ClientExpertTeam {
  const trimmed = name.trim();
  if (!trimmed) {
    throw new Error('Tên đội không được để trống.');
  }

  const teams = getClientExpertTeams();
  const now = new Date().toISOString();
  const normalizedMembers: ClientExpertTeamMember[] = members.map((m) => ({
    expertId: String(m.expertId).trim(),
    role: m.role ? String(m.role).trim() : '',
  }));

  const newTeam: ClientExpertTeam = {
    id: `team_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    name: trimmed,
    expertIds: normalizedMembers.map((m) => m.expertId),
    members: normalizedMembers,
    createdAt: now,
    updatedAt: now,
  };

  teams.unshift(newTeam);
  saveClientExpertTeams(teams);
  return newTeam;
}

export function renameClientExpertTeam(teamId: string, newName: string): ClientExpertTeam {
  const trimmed = newName.trim();
  if (!trimmed) {
    throw new Error('Tên đội không được để trống.');
  }

  const teams = getClientExpertTeams();
  const index = teams.findIndex((t) => t.id === teamId);
  if (index === -1) {
    throw new Error('Không tìm thấy đội cần đổi tên.');
  }

  const updated: ClientExpertTeam = {
    ...teams[index]!,
    name: trimmed,
    updatedAt: new Date().toISOString(),
  };

  teams[index] = updated;
  saveClientExpertTeams(teams);
  return updated;
}

export function deleteClientExpertTeam(teamId: string): void {
  const teams = getClientExpertTeams();
  const filtered = teams.filter((t) => t.id !== teamId);
  saveClientExpertTeams(filtered);
}

export function addExpertToTeam(
  teamId: string,
  expertId: string,
  role: string = '',
): { success: boolean; alreadyExists: boolean } {
  const teams = getClientExpertTeams();
  const index = teams.findIndex((t) => t.id === teamId);
  if (index === -1) {
    throw new Error('Không tìm thấy đội chỉ định.');
  }

  const team = teams[index]!;
  if (team.members.some((m) => m.expertId === expertId)) {
    return { success: false, alreadyExists: true };
  }

  team.members.push({ expertId, role: role.trim() });
  team.expertIds.push(expertId);
  team.updatedAt = new Date().toISOString();
  teams[index] = team;
  saveClientExpertTeams(teams);
  return { success: true, alreadyExists: false };
}

export function updateMemberRoleInTeam(
  teamId: string,
  expertId: string,
  role: string,
): ClientExpertTeam {
  const teams = getClientExpertTeams();
  const index = teams.findIndex((t) => t.id === teamId);
  if (index === -1) {
    throw new Error('Không tìm thấy đội chỉ định.');
  }

  const team = teams[index]!;
  const member = team.members.find((m) => m.expertId === expertId);
  if (member) {
    member.role = role.trim();
  } else {
    team.members.push({ expertId, role: role.trim() });
    if (!team.expertIds.includes(expertId)) {
      team.expertIds.push(expertId);
    }
  }

  team.updatedAt = new Date().toISOString();
  teams[index] = team;
  saveClientExpertTeams(teams);
  return team;
}

export function removeExpertFromTeam(teamId: string, expertId: string): void {
  const teams = getClientExpertTeams();
  const index = teams.findIndex((t) => t.id === teamId);
  if (index === -1) return;

  const team = teams[index]!;
  team.members = team.members.filter((m) => m.expertId !== expertId);
  team.expertIds = team.expertIds.filter((id) => id !== expertId);
  team.updatedAt = new Date().toISOString();
  teams[index] = team;
  saveClientExpertTeams(teams);
}
