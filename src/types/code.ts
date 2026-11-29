export type CodeStatus = 'active' | 'inactive';

export interface ExpertCode {
  divisionCode: string;
  divisionName: string;
  subdivisionCode: string;
  subdivisionName: string;
  groupCode: string;
  groupName: string;
  classCode: string;
  className: string;
  vietnameseName?: string;
  status?: CodeStatus;
}

export interface CodeSearchParams {
  keyword?: string;
  division?: string;
  subdivision?: string;
  group?: string;
  status?: CodeStatus | 'all';
  activeOnly?: boolean;
}

export interface CodeTreeNode {
  value: string;
  label: string;
  children?: CodeTreeNode[];
}
