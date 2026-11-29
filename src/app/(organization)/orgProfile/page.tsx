// Figma: Organization Account Settings. Frontend only for now: the forms read the org's current details
// but Save / Upload / Update Password don't write anything yet.

import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import OrgSettings from "@/src/components/ui/orgUi/settings/OrgSettings";
import { createClient } from "@/src/lib/supabase/server";
import { ORGANIZATION_TABLE } from "@/src/lib/supabase/tables";
import { resolveProductMedia } from "@/src/services/productMedia";

export const metadata = {
  title: "Account Settings | The Quiver Seller Hub",
};

type SearchParams = Promise<{ tab?: string }>;

type OrgRow = {
  name: string;
  acronym: string | null;
  organization_email: string | null;
  contact_person: string | null;
  contact_person_email: string | null;
  OrganizationImage: { image_url: string }[];
};

async function Settings({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const { tab } = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/");

  const { data: org } = await supabase.from(ORGANIZATION_TABLE)
    .select("name, acronym, organization_email, contact_person, contact_person_email, OrganizationImage (image_url)")
    .eq("organization_id", user.id)
    .maybeSingle<OrgRow>();
  if (!org) {
    return <p className="py-16 text-center font-body text-[14px] text-[#64748B]">No organization profile is linked to this account.</p>;
  }

  const logoPath = org.OrganizationImage[0]?.image_url ?? null;
  const resolve = await resolveProductMedia(supabase, [logoPath]);

  return (
    <OrgSettings
      initialTab={tab}
      membersLastUpdated={null}
      profile={{
        name: org.name,
        email: org.organization_email ?? "",
        contactPerson: org.contact_person ?? "",
        contactPersonEmail: org.contact_person_email ?? "",
        bio: "",
        logoUrl: resolve(logoPath),
      }}
    />
  );
}

export default function OrgProfilePage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <main className="min-h-screen bg-[#FDFFFC] px-5 pb-16 pt-[65px] sm:px-8">
      <div className="mx-auto w-full max-w-[1856px]">
        <Suspense fallback={<div role="status" aria-label="Loading settings" className="h-[600px] animate-pulse rounded-[16px] bg-[#F1F5F9]" />}>
          <Settings searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}
