import Link from "next/link";
import type { StudentProfile, StudentProfileOrg } from "@/src/types/StudentProfile";
import ProfilePhotoPicker from "./ProfilePhotoPicker";

/** Green Quiver button used on the profile pages (Edit Profile, Back, Save Changes). */
export const profileButtonClass =
  "inline-flex h-[47px] min-w-[135px] items-center justify-center rounded-[9px] border border-[#008A58] bg-[#008A58] px-6 font-heading text-[15px] text-white transition-colors hover:bg-[#00734A] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#199E72] disabled:cursor-wait disabled:opacity-70";

function OrgItem({ org }: { org: StudentProfileOrg }) {
  return (
    <li>
      <Link
        href={`/organizations/${org.id}`}
        className="flex h-[59px] items-center gap-[13px] rounded-[9px] bg-[#B9D9A8] px-[11px] transition-colors hover:bg-[#AACF97] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#199E72]"
      >
        <span className="size-[45px] shrink-0 overflow-hidden rounded-full bg-[#9EB0A4]">
          {org.logoUrl && (
            // eslint-disable-next-line @next/next/no-img-element -- signed storage URLs
            <img src={org.logoUrl} alt="" className="size-full object-cover" />
          )}
        </span>
        <span className="min-w-0">
          <span className="block truncate font-heading text-[13px] leading-[18px] text-[#2F4531]">{org.acronym ?? org.name}</span>
          <span className="block truncate font-body text-[10px] leading-[13px] text-[#87A289]">
            {org.acronym ? `${org.name} · Member` : "Member"}
          </span>
        </span>
      </Link>
    </li>
  );
}

/** Figma: Student - Profile (profile card + Edit Profile button). */
export default function ProfileView({ profile }: { profile: StudentProfile }) {
  const name = `${profile.firstName} ${profile.lastName}`.trim() || "Student";
  const initials = `${profile.firstName.charAt(0)}${profile.lastName.charAt(0)}`.toUpperCase();

  return (
    <>
      <section
        aria-label="Your profile"
        className="mx-auto grid max-w-[1012px] gap-8 rounded-[7.5px] border-[0.5px] border-[#2F4531] bg-white px-6 py-8 shadow-[0px_3.325px_3.325px_0.831px_rgba(0,0,0,0.25)] sm:px-8 lg:min-h-[285px] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] lg:items-center lg:gap-10 lg:pl-[32px] lg:pr-[34px]"
      >
        <div className="flex flex-col items-center gap-6 text-center sm:flex-row sm:text-left">
          <ProfilePhotoPicker photoUrl={profile.avatarUrl} initials={initials} />
          <div className="min-w-0">
            <h2 className="break-words font-heading text-[21px] leading-[26px] text-[#2F4531]">{name}</h2>
            <p className="mt-[5px] break-words font-body text-[13px] leading-[17px] text-[#87A289]">
              {profile.college ?? "No college set"} | {profile.dlsuEmail}
            </p>
            <p className="mt-[5px] font-body text-[13px] leading-[17px] text-[#87A289]">
              {profile.contactNo ?? "No contact number set"}
            </p>
          </div>
        </div>

        <div className="min-w-0">
          <h2 className="mb-[13px] text-center font-heading text-[18px] leading-[23px] text-[#2F4531] lg:text-left">
            Your organizations
          </h2>
          {profile.organizations.length ? (
            <ul className="grid max-h-[195px] gap-[5px] overflow-y-auto pr-1 sm:grid-cols-2 sm:gap-x-[8px]">
              {profile.organizations.map((org) => <OrgItem key={org.id} org={org} />)}
            </ul>
          ) : (
            <p className="rounded-[9px] bg-[#F5FEF2] px-4 py-5 text-center font-body text-[13px] text-[#87A289]">
              You aren&apos;t a member of any organization yet.{" "}
              <Link href="/organizations" className="font-bold text-[#199E72] hover:underline">Browse organizations</Link>
            </p>
          )}
        </div>
      </section>

      <div className="mx-auto mt-[38px] max-w-[1012px]">
        <Link href="/studentProfile/profileDetails" className={profileButtonClass}>Edit Profile</Link>
      </div>
    </>
  );
}

export function ProfileSkeleton() {
  return (
    <div role="status" aria-label="Loading your profile" className="mx-auto max-w-[1012px] animate-pulse">
      <div className="h-[285px] rounded-[7.5px] bg-[#E6F8DF]" />
      <div className="mt-[38px] h-[47px] w-[135px] rounded-[9px] bg-[#B9D8A6]" />
    </div>
  );
}
