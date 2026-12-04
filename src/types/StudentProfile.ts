import type { College } from "./enums";

export type StudentProfileOrg = {
  id: string;
  name: string;
  acronym: string | null;
  logoUrl: string | null;
};

export type StudentProfile = {
  firstName: string;
  lastName: string;
  dlsuEmail: string;
  personalEmail: string | null;
  college: College | null;
  contactNo: string | null;
  avatarUrl: string | null;
  organizations: StudentProfileOrg[];
};
