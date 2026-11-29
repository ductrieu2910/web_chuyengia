import React from 'react';
import { useParams } from 'react-router-dom';
import ExpertCreatePage from './ExpertCreatePage';
import ExpertEditPage from './ExpertEditPage';

export const ExpertFormPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  return id ? <ExpertEditPage /> : <ExpertCreatePage />;
};

export default ExpertFormPage;
