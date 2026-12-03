import type { OrganizationDirectory } from "@/src/services/studentOrganizationsService";
import OrgSection from "./OrgSection";

export default function CampusOrgs({ directory }: { directory?: OrganizationDirectory }) {
  return (
    <div className="flex flex-col gap-10">
      <OrgSection id="your-orgs" title="Your Orgs" orgs={directory?.yourOrgs} maxRows={2} empty="You haven’t joined any organizations yet." />
      <OrgSection id="your-college-orgs" title="Your College Orgs" orgs={directory?.collegeOrgs} maxRows={2} empty="No additional organizations from your college." />
      <OrgSection id="all-orgs" title="All Orgs" orgs={directory?.allOrgs} maxRows={4} empty="No other organizations to show." />
    </div>
  );
}
