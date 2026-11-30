import type { SupabaseClient } from "@supabase/supabase-js";
import { ORGANIZATION_TABLE, STUDENT_TABLE } from "@/src/lib/supabase/tables";
import type { College } from "@/src/types/enums";
import type { OrgSummary } from "@/src/types/StudentOrders";
import { resolveProductMedia } from "./productMedia";

type DirectoryRow = {
  organization_id: string;
  name: string;
  acronym: string | null;
  home_college: College | null;
  OrganizationImage: { image_url: string }[];
  StudentAffiliation: { student_id: string }[];
};

export type OrganizationDirectory = {
  yourOrgs: OrgSummary[];
  collegeOrgs: OrgSummary[];
  allOrgs: OrgSummary[];
};

async function readOrganizations(supabase: SupabaseClient, studentId: string) {
  const organizations: DirectoryRow[] = [];
  const pageSize = 250;

  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase.from(ORGANIZATION_TABLE)
      .select("organization_id, name, acronym, home_college, OrganizationImage(image_url), StudentAffiliation(student_id)")
      .eq("StudentAffiliation.student_id", studentId)
      .order("name")
      .order("organization_id")
      .order("organization_image_id", { referencedTable: "OrganizationImage" })
      .limit(1, { referencedTable: "OrganizationImage" })
      .range(offset, offset + pageSize - 1)
      .overrideTypes<DirectoryRow[], { merge: false }>();
    if (error) throw error;
    organizations.push(...data);
    if (data.length < pageSize) return organizations;
  }
}

export async function getStudentOrganizations(supabase: SupabaseClient, studentId: string): Promise<OrganizationDirectory> {
  const [{ data: student, error }, organizations] = await Promise.all([
    supabase.from(STUDENT_TABLE).select("college").eq("student_id", studentId).maybeSingle<{ college: College | null }>(),
    readOrganizations(supabase, studentId),
  ]);
  if (error) throw error;

  const resolve = await resolveProductMedia(supabase, organizations.map((org) => org.OrganizationImage[0]?.image_url ?? null));
  const directory: OrganizationDirectory = { yourOrgs: [], collegeOrgs: [], allOrgs: [] };
  for (const row of organizations) {
    const org = {
      id: row.organization_id,
      name: row.name,
      acronym: row.acronym,
      logoUrl: resolve(row.OrganizationImage[0]?.image_url ?? null),
    };
    if (row.StudentAffiliation.length) {
      directory.yourOrgs.push(org);
    } else {
      directory.allOrgs.push(org);
      if (student?.college && row.home_college === student.college) directory.collegeOrgs.push(org);
    }
  }
  return directory;
}
