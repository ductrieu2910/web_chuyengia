import { useCallback, useEffect, useState } from 'react';
import {
  getClientExpertTeams,
  createClientExpertTeam,
  renameClientExpertTeam,
  deleteClientExpertTeam,
  addExpertToTeam,
  removeExpertFromTeam,
  updateMemberRoleInTeam,
  TEAMS_UPDATED_EVENT,
  type ClientExpertTeam,
  type ClientExpertTeamMember,
} from '../services/expertTeam.service';

export function useClientExpertTeams() {
  const [teams, setTeams] = useState<ClientExpertTeam[]>(() => getClientExpertTeams());

  const refreshTeams = useCallback(() => {
    setTeams(getClientExpertTeams());
  }, []);

  useEffect(() => {
    const handleUpdate = () => {
      refreshTeams();
    };

    window.addEventListener(TEAMS_UPDATED_EVENT, handleUpdate);
    window.addEventListener('storage', handleUpdate);

    return () => {
      window.removeEventListener(TEAMS_UPDATED_EVENT, handleUpdate);
      window.removeEventListener('storage', handleUpdate);
    };
  }, [refreshTeams]);

  const createTeam = useCallback((name: string, members?: ClientExpertTeamMember[]) => {
    const newTeam = createClientExpertTeam(name, members);
    return newTeam;
  }, []);

  const renameTeam = useCallback((teamId: string, newName: string) => {
    return renameClientExpertTeam(teamId, newName);
  }, []);

  const deleteTeam = useCallback((teamId: string) => {
    deleteClientExpertTeam(teamId);
  }, []);

  const addExpert = useCallback((teamId: string, expertId: string, role?: string) => {
    return addExpertToTeam(teamId, expertId, role);
  }, []);

  const updateMemberRole = useCallback((teamId: string, expertId: string, role: string) => {
    return updateMemberRoleInTeam(teamId, expertId, role);
  }, []);

  const removeExpert = useCallback((teamId: string, expertId: string) => {
    removeExpertFromTeam(teamId, expertId);
  }, []);

  return {
    teams,
    refreshTeams,
    createTeam,
    renameTeam,
    deleteTeam,
    addExpert,
    updateMemberRole,
    removeExpert,
  };
}
