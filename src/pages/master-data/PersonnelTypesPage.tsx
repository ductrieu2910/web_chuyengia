import React from 'react';
import { Navigate } from 'react-router-dom';

export const PersonnelTypesPage: React.FC = () => {
  return <Navigate to="/contract-types" replace />;
};

export default PersonnelTypesPage;
