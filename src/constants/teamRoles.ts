export const TEAM_ROLES = ['A', 'LA', 'STQ', 'NLM', 'PA', 'PLA', 'O'] as const;

export type TeamRole = (typeof TEAM_ROLES)[number];

export const TEAM_ROLE_OPTIONS = TEAM_ROLES.map((role) => ({
  label: role,
  value: role,
}));
