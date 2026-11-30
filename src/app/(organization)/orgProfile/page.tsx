// Figma: Organization Account Settings — Profile Settings, Manage Members and Security Settings for org accounts.

import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import OrgSettings from "@/src/components/ui/orgUi/settings/OrgSettings";
import { relativeTime } from "@/src/lib/orgSettings";
import { createClient } from "@/src/lib/supabase/server";
import { ORGANIZATION_TABLE } from "@/src/lib/supabase/tables";
import { resolveProductMedia } from "@/src/services/productMedia";

export const metadata = {
  title: "Account Settings",
};

type SearchParams = Promise<{ tab?: string }>;

type OrgRow = {
  name: string;
  organization_email: string | null;
  contact_person: string | null;
  contact_person_email: string | null;
  contact_number: string | null;
  contact_person_link: string | null;
  home_college: string | null;
  bio: string | null;
  banner_url: string | null;
  members_updated_at: string | null;
  OrganizationImage: { image_url: string }[];
};

const dateFormat = new Intl.DateTimeFormat("en-PH", { month: "long", day: "numeric", year: "numeric", timeZone: "Asia/Manila" });

async function Settings({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const { tab } = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/");

  const [{ data: org }, { data: members, count }, { data: colleges }] = await Promise.all([
    supabase.from(ORGANIZATION_TABLE)
      .select(`name, organization_email, contact_person, contact_person_email, contact_number, contact_person_link,
        home_college, bio, banner_url, members_updated_at, OrganizationImage (image_url)`)
      .eq("organization_id", user.id)
      .maybeSingle<OrgRow>(),
    supabase.from("OrganizationMember")
      .select("dlsu_email, full_name", { count: "exact" })
      .eq("organization_id", user.id)
      .order("full_name")
      .limit(1000)
      .overrideTypes<{ dlsu_email: string; full_name: string | null }[], { merge: false }>(),
    // Home College options straight from the `college` enum.
    supabase.rpc("college_options"),
  ]);
  if (!org) {
    return <p className="py-16 text-center font-body text-[14px] text-[#64748B]">No organization profile is linked to this account.</p>;
  }

  const logoPath = org.OrganizationImage[0]?.image_url ?? null;
  const resolve = await resolveProductMedia(supabase, [logoPath, org.banner_url]);
  const passwordChangedAt = typeof user.user_metadata?.password_changed_at === "string" ? user.user_metadata.password_changed_at : null;

  return (
    <OrgSettings
      orgId={user.id}
      colleges={Array.isArray(colleges) ? (colleges as string[]) : []}
      initialTab={tab}
      memberCount={count ?? 0}
      membersLastUpdated={org.members_updated_at ? dateFormat.format(new Date(org.members_updated_at)) : null}
      passwordUpdated={relativeTime(passwordChangedAt)}
      roster={(members ?? []).flatMap((member) => member.full_name ? [{ name: member.full_name, email: member.dlsu_email }] : [])}
      profile={{
        name: org.name,
        // The login email is the source of truth; the Organization column mirrors it.
        email: user.email ?? org.organization_email ?? "",
        contactPerson: org.contact_person ?? "",
        contactPersonEmail: org.contact_person_email ?? "",
        contactNumber: org.contact_number ?? "",
        contactPersonLink: org.contact_person_link ?? "",
        homeCollege: org.home_college ?? "",
        bio: org.bio ?? "",
        logoUrl: resolve(logoPath),
        bannerUrl: resolve(org.banner_url),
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
