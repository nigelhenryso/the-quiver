import type { SupabaseClient } from "@supabase/supabase-js";
import { ORGANIZATION_TABLE, STUDENT_AFFILIATION_TABLE, STUDENT_TABLE } from "@/src/lib/supabase/tables";
import type { Student } from "@/src/types/Student";
import type { StudentProfile } from "@/src/types/StudentProfile";
import { resolveProductMedia } from "./productMedia";

type AffiliationRow = {
  Organization: {
    organization_id: string;
    name: string;
    acronym: string | null;
    OrganizationImage: { image_url: string }[];
  } | null;
};

/** The student's details, photo and the organizations they're a member of. Null if they have no Student row. */
export async function getStudentProfile(supabase: SupabaseClient, studentId: string): Promise<StudentProfile | null> {
  const [student, image, affiliations] = await Promise.all([
    supabase.from(STUDENT_TABLE)
      .select("first_name, last_name, dlsu_email, personal_email, college, contact_no")
      .eq("student_id", studentId)
      .maybeSingle<Pick<Student, "first_name" | "last_name" | "dlsu_email" | "personal_email" | "college" | "contact_no">>(),
    supabase.from("StudentImage").select("image_url").eq("student_id", studentId).limit(1).maybeSingle<{ image_url: string }>(),
    supabase.from(STUDENT_AFFILIATION_TABLE)
      .select(`${ORGANIZATION_TABLE}(organization_id, name, acronym, OrganizationImage(image_url))`)
      .eq("student_id", studentId)
      .overrideTypes<AffiliationRow[], { merge: false }>(),
  ]);
  if (student.error) throw student.error;
  if (!student.data) return null;
  if (image.error) console.error("Could not load student photo", image.error);
  if (affiliations.error) throw affiliations.error;

  const orgs = affiliations.data
    .flatMap((row) => (row.Organization ? [row.Organization] : []))
    .sort((a, b) => a.name.localeCompare(b.name));
  const avatarRef = image.data?.image_url ?? null;
  const resolve = await resolveProductMedia(supabase, [avatarRef, ...orgs.map((org) => org.OrganizationImage[0]?.image_url ?? null)]);

  return {
    firstName: student.data.first_name ?? "",
    lastName: student.data.last_name ?? "",
    dlsuEmail: student.data.dlsu_email,
    personalEmail: student.data.personal_email,
    college: student.data.college,
    contactNo: student.data.contact_no,
    avatarUrl: resolve(avatarRef),
    organizations: orgs.map((org) => ({
      id: org.organization_id,
      name: org.name,
      acronym: org.acronym,
      logoUrl: resolve(org.OrganizationImage[0]?.image_url ?? null),
    })),
  };
}
