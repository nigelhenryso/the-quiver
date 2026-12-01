import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import CampusOrgs from "@/src/components/ui/studentUi/campusOrgs/campus_orgs/CampusOrgs";
import { createClient } from "@/src/lib/supabase/server";
import { getStudentOrganizations } from "@/src/services/studentOrganizationsService";

export const metadata = {
  title: "Organizations | The Quiver",
};

async function Directory() {
  await connection();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/");

  return <CampusOrgs directory={await getStudentOrganizations(supabase, user.id)} />;
}

export default function StudentCampusOrgsPage() {
  return (
    <main className="min-h-screen bg-[#FCFCFC] px-5 pb-12 pt-[7.5rem] sm:px-8 md:pt-9">
      <h1 className="sr-only">Organizations</h1>
      <Suspense fallback={<CampusOrgs />}>
        <Directory />
      </Suspense>
    </main>
  );
}
