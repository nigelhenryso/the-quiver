"use client";

import { useState } from "react";
import ManageMembersPanel from "./ManageMembersPanel";
import ProfileSettingsForm, { type OrgProfileValues, type RosterPerson } from "./ProfileSettingsForm";
import SecuritySettingsForm from "./SecuritySettingsForm";
import { SettingsSidebar, type SettingsTab } from "./SettingsShell";

const TAB_IDS: SettingsTab[] = ["profile", "members", "security"];

/**
 * Figma: Organization Account Settings (Profile Settings / Manage Members / Security Settings).
 * The sidebar switches sections in the browser and keeps ?tab= in the URL.
 */
export default function OrgSettings({
  orgId, profile, roster, colleges, memberCount, membersLastUpdated, passwordUpdated, initialTab,
}: {
  orgId: string;
  colleges: string[];
  profile: OrgProfileValues;
  roster: RosterPerson[];
  memberCount: number;
  membersLastUpdated: string | null;
  passwordUpdated: string | null;
  initialTab?: string;
}) {
  const [tab, setTab] = useState<SettingsTab>(TAB_IDS.includes(initialTab as SettingsTab) ? (initialTab as SettingsTab) : "profile");

  function select(next: SettingsTab) {
    setTab(next);
    window.history.replaceState(null, "", next === "profile" ? "/orgProfile" : `/orgProfile?tab=${next}`);
  }

  return (
    <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[314px_minmax(0,1fr)] xl:gap-[84px]">
      <SettingsSidebar active={tab} onSelect={select} />
      {tab === "profile" && <ProfileSettingsForm orgId={orgId} initial={profile} roster={roster} colleges={colleges} />}
      {tab === "members" && <ManageMembersPanel lastUpdated={membersLastUpdated} memberCount={memberCount} />}
      {tab === "security" && <SecuritySettingsForm passwordUpdated={passwordUpdated} />}
    </div>
  );
}
