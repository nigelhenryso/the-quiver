"use server";

import { createClient as createPlainClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { createClient } from "@/src/lib/supabase/server";
import { ORGANIZATION_TABLE } from "@/src/lib/supabase/tables";
import {
  changePasswordSchema,
  memberListSchema,
  orgProfileSchema,
  ORG_BANNER_MAX_BYTES,
  ORG_BANNER_TYPES,
  type ChangePasswordInput,
  type MemberRowInput,
  type OrgProfileInput,
} from "@/src/lib/zodSchemas/orgSettingsSchema";
import { PRODUCT_MEDIA_BUCKET } from "@/src/services/productMedia";

export type SettingsResult = { ok: true; message?: string } | { ok: false; message: string };

/** The logged-in organization's id, or null if the user isn't an org account. */
async function currentOrg() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { supabase, user: null, orgId: null };
  const { data } = await supabase.from(ORGANIZATION_TABLE).select("organization_id").eq("organization_id", user.id).maybeSingle();
  return { supabase, user, orgId: data ? user.id : null };
}

/** Saves the org's profile details. The organization email is the login email and can't be changed here. */
export async function updateOrgProfile(input: OrgProfileInput): Promise<SettingsResult> {
  const parsed = orgProfileSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Check the form and try again." };
  const { supabase, orgId } = await currentOrg();
  if (!orgId) return { ok: false, message: "Please log in with an organization account." };

  const values = parsed.data;
  const { error } = await supabase.from(ORGANIZATION_TABLE).update({
    name: values.name,
    contact_person: values.contactPerson,
    contact_person_email: values.contactPersonEmail,
    contact_number: values.contactNumber,
    contact_person_link: values.contactPersonLink,
    home_college: values.homeCollege,
    bio: values.bio,
  }).eq("organization_id", orgId);
  if (error) {
    // 22P02 = the value isn't one of the `college` enum's labels.
    if (error.code === "22P02") return { ok: false, message: "Please select a valid college." };
    console.error("Could not update organization profile", error);
    return { ok: false, message: "Couldn't save your changes. Try again." };
  }
  revalidatePath("/orgProfile");
  revalidatePath(`/organizations/${orgId}`);
  return { ok: true, message: "Profile saved." };
}

/**
 * Points the org's logo at an uploaded file ("<org id>/org-logo/<file>" in product-media), or removes it (null).
 * The old logo file is deleted from storage.
 */
export async function setOrgLogo(path: string | null): Promise<SettingsResult> {
  const { supabase, orgId } = await currentOrg();
  if (!orgId) return { ok: false, message: "Please log in with an organization account." };
  if (path !== null && !new RegExp(`^${orgId}/org-logo/[\\w.-]+$`).test(path)) {
    return { ok: false, message: "That upload isn't available." };
  }

  const { data: old } = await supabase.from("OrganizationImage").select("image_url").eq("organization_id", orgId);
  const { error: removeError } = await supabase.from("OrganizationImage").delete().eq("organization_id", orgId);
  if (removeError) {
    console.error("Could not remove old organization logo", removeError);
    return { ok: false, message: "Couldn't update the logo. Try again." };
  }
  if (path) {
    const { error } = await supabase.from("OrganizationImage").insert({ organization_id: orgId, image_url: `${PRODUCT_MEDIA_BUCKET}/${path}` });
    if (error) {
      console.error("Could not save organization logo", error);
      return { ok: false, message: "Couldn't update the logo. Try again." };
    }
  }

  // Clean up the previous file if it was one of this org's uploads (seeded logos live in another bucket).
  const oldFiles = (old ?? [])
    .map((row: { image_url: string }) => row.image_url)
    .filter((url) => url.startsWith(`${PRODUCT_MEDIA_BUCKET}/${orgId}/org-logo/`) && url !== `${PRODUCT_MEDIA_BUCKET}/${path}`)
    .map((url) => url.slice(PRODUCT_MEDIA_BUCKET.length + 1));
  if (oldFiles.length) await supabase.storage.from(PRODUCT_MEDIA_BUCKET).remove(oldFiles);

  revalidatePath("/orgProfile");
  revalidatePath(`/organizations/${orgId}`);
  return { ok: true, message: path ? "Logo updated." : "Logo removed." };
}

export async function setOrgBanner(path: string | null): Promise<SettingsResult> {
  const { supabase, orgId } = await currentOrg();
  if (!orgId) return { ok: false, message: "Please log in with an organization account." };

  const prefix = `${orgId}/org-banner/`;
  const storage = supabase.storage.from(PRODUCT_MEDIA_BUCKET);
  if (path !== null) {
    if (typeof path !== "string" || !path.startsWith(prefix) || !/^[a-f0-9-]+\.(png|jpg|webp)$/.test(path.slice(prefix.length))) {
      return { ok: false, message: "That banner upload isn't available." };
    }
    const { data: file } = await storage.info(path);
    const mime = file?.contentType ?? file?.metadata?.mimetype;
    const size = file?.size ?? file?.metadata?.size;
    if (!mime || !Object.hasOwn(ORG_BANNER_TYPES, mime) || !size || size > ORG_BANNER_MAX_BYTES) {
      return { ok: false, message: "Choose a PNG, JPG, or WebP image up to 5MB." };
    }
  }

  const { data: current, error: readError } = await supabase.from(ORGANIZATION_TABLE)
    .select("banner_url").eq("organization_id", orgId).maybeSingle<{ banner_url: string | null }>();
  if (readError || !current) return { ok: false, message: "Couldn't load your banner. Try again." };

  const previous = current.banner_url;
  const next = path ? `${PRODUCT_MEDIA_BUCKET}/${path}` : null;
  if (previous !== next) {
    const update = supabase.from(ORGANIZATION_TABLE).update({ banner_url: next }).eq("organization_id", orgId);
    const { data: saved, error } = await (previous === null ? update.is("banner_url", null) : update.eq("banner_url", previous))
      .select("organization_id").maybeSingle();
    if (error || !saved) return { ok: false, message: "Couldn't save your banner. Refresh and try again." };
    if (previous?.startsWith(`${PRODUCT_MEDIA_BUCKET}/${prefix}`)) {
      const { error: cleanupError } = await storage.remove([previous.slice(PRODUCT_MEDIA_BUCKET.length + 1)]);
      if (cleanupError) console.error("Could not remove old organization banner", cleanupError);
    }
  }

  revalidatePath("/orgProfile");
  revalidatePath(`/organizations/${orgId}`);
  return { ok: true, message: path ? "Banner updated." : "Banner removed." };
}

/**
 * Replaces the org's member list. Students already signed up with a listed email become members; students
 * not on the list stop being members. Students who sign up later are matched by email automatically.
 */
export async function replaceOrgMembers(rows: MemberRowInput[]): Promise<SettingsResult & { saved?: number }> {
  const parsed = memberListSchema.safeParse(rows);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const row = typeof issue?.path[0] === "number" ? issue.path[0] : null;
    // Row messages are written to follow the row ("is not a DLSU email."); +2 = spreadsheet row under the header.
    return { ok: false, message: row === null ? issue?.message ?? "Check the member list." : `Row ${row + 2} ${issue.message}` };
  }
  const { supabase, orgId } = await currentOrg();
  if (!orgId) return { ok: false, message: "Please log in with an organization account." };

  const { data, error } = await supabase.rpc("replace_organization_members", {
    p_members: parsed.data.map((row) => ({ email: row.email, id_number: row.idNumber, full_name: row.fullName })),
  }).single<{ saved: number; linked: number; removed: number }>();
  if (error || !data) {
    console.error("Could not save member list", error);
    return { ok: false, message: error?.code === "22023" ? error.message : "Couldn't save the member list. Try again." };
  }
  revalidatePath("/orgProfile");
  return {
    ok: true,
    saved: data.saved,
    message: `Saved ${data.saved} member${data.saved === 1 ? "" : "s"}. ${data.linked} existing student account${data.linked === 1 ? " was" : "s were"} linked.`,
  };
}

/**
 * Changes the org account's password. Supabase Auth stores only a bcrypt hash of it; the plain password is
 * never saved by the app. The current password is checked first with a throwaway, non-persisted session.
 */
export async function changeOrgPassword(input: ChangePasswordInput): Promise<SettingsResult> {
  const parsed = changePasswordSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Check the form and try again." };
  const { currentPassword, newPassword } = parsed.data;
  const { supabase, user, orgId } = await currentOrg();
  if (!user || !orgId || !user.email) return { ok: false, message: "Please log in with an organization account." };

  const verifier = createPlainClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { error: signInError } = await verifier.auth.signInWithPassword({ email: user.email, password: currentPassword });
  if (signInError) {
    return { ok: false, message: signInError.status === 429 ? "Too many attempts. Wait a moment and try again." : "Your current password is incorrect." };
  }
  await verifier.auth.signOut({ scope: "local" });

  const { error } = await supabase.auth.updateUser({
    password: newPassword,
    data: { password_changed_at: new Date().toISOString() },
  });
  if (error) {
    console.error("Could not change organization password", error);
    if (error.code === "reauthentication_needed") return { ok: false, message: "For security, log out and back in, then try again." };
    if (error.code === "weak_password") return { ok: false, message: error.message };
    return { ok: false, message: "Couldn't update your password. Try again." };
  }
  revalidatePath("/orgProfile");
  return { ok: true, message: "Password updated." };
}
