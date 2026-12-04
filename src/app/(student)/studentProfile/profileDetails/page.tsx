// Figma Page: Student - Edit Shipping Info (Edit Profile)

import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import EditProfileForm from "@/src/components/ui/studentUi/profile/EditProfileForm";
import { ProfileSkeleton } from "@/src/components/ui/studentUi/profile/ProfileView";
import { createClient } from "@/src/lib/supabase/server";
import { getStudentProfile } from "@/src/services/studentProfileService";

export const metadata = {
  title: "Edit Profile | The Quiver",
};

type SearchParams = Promise<{ returnTo?: string }>;

/** Only same-site paths, so the link can't send students to another site. */
const safeReturnTo = (value?: string) =>
  value && value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/\\") ? value : "/studentProfile";

async function EditProfile({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const { returnTo } = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/");

  const profile = await getStudentProfile(supabase, user.id);
  if (!profile) redirect("/");
  return (
    <EditProfileForm
      backHref={safeReturnTo(returnTo)}
      dlsuEmail={profile.dlsuEmail}
      firstName={profile.firstName}
      lastName={profile.lastName}
      initial={{
        personalEmail: profile.personalEmail ?? "",
        college: profile.college ?? "",
        contactNo: profile.contactNo ?? "",
      }}
    />
  );
}

export default function StudentEditProfilePage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <main className="min-h-screen bg-gradient-to-b from-white to-[#E4FFCB] px-4 pb-11 pt-8 sm:px-[30.5px] lg:px-[55px]">
      <header className="mb-[18px]">
        <h1 className="font-heading text-[21.5px] leading-[33px] text-[#199E72] lg:text-[27px]">Edit Profile</h1>
        <p className="font-body text-[12px] text-[#9DC0A0]">Manage your account details.</p>
      </header>
      <Suspense fallback={<ProfileSkeleton />}>
        <EditProfile searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
