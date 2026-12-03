"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/src/lib/supabase/server";
import { STUDENT_TABLE } from "@/src/lib/supabase/tables";
import { PRODUCT_MEDIA_BUCKET } from "@/src/services/productMedia";
import { studentProfileSchema, type StudentProfileInput } from "@/src/lib/zodSchemas/studentProfileSchema";

export type StudentProfileResult = { ok: true; message: string } | { ok: false; message: string };

/** Saves the logged-in student's personal email, college and contact number. */
export async function updateStudentProfile(input: StudentProfileInput): Promise<StudentProfileResult> {
  const parsed = studentProfileSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Check the form and try again." };

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, message: "Your session has expired. Please log in again." };

  const values = parsed.data;
  const { data, error } = await supabase.from(STUDENT_TABLE).update({
    personal_email: values.personalEmail,
    college: values.college,
    contact_no: values.contactNo,
  }).eq("student_id", user.id).select("student_id");
  if (error) {
    // 22P02 = the value isn't one of the `college` enum's labels.
    if (error.code === "22P02") return { ok: false, message: "Please select a valid college." };
    console.error("Could not update student profile", error);
    return { ok: false, message: "Couldn't save your changes. Try again." };
  }
  if (!data?.length) return { ok: false, message: "Please log in with a student account." };

  revalidatePath("/studentProfile");
  revalidatePath("/checkout");
  return { ok: true, message: "Your profile has been updated." };
}

const STUDENT_PHOTO_TABLE = "StudentImage";

/**
 * Points the student's profile photo at a file they uploaded ("<student id>/student-avatar/<file>" in product-media),
 * or removes it (null). The old photo file is deleted from storage.
 */
export async function setStudentPhoto(path: string | null): Promise<StudentProfileResult> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, message: "Your session has expired. Please log in again." };
  if (path !== null && !new RegExp(`^${user.id}/student-avatar/[\\w.-]+$`).test(path)) {
    return { ok: false, message: "That upload isn't available." };
  }

  const { data: old } = await supabase.from(STUDENT_PHOTO_TABLE).select("image_url").eq("student_id", user.id);
  const { error: removeError } = await supabase.from(STUDENT_PHOTO_TABLE).delete().eq("student_id", user.id);
  if (removeError) {
    console.error("Could not remove old student photo", removeError);
    return { ok: false, message: "Couldn't update your photo. Try again." };
  }
  if (path) {
    const { error } = await supabase.from(STUDENT_PHOTO_TABLE).insert({ student_id: user.id, image_url: `${PRODUCT_MEDIA_BUCKET}/${path}` });
    if (error) {
      console.error("Could not save student photo", error);
      return { ok: false, message: "Couldn't update your photo. Try again." };
    }
  }

  // Best effort: delete the replaced file (only files in the student's own avatar folder).
  const prefix = `${PRODUCT_MEDIA_BUCKET}/${user.id}/student-avatar/`;
  const stale = (old ?? [])
    .map((row) => row.image_url as string)
    .filter((url) => url.startsWith(prefix) && url !== `${PRODUCT_MEDIA_BUCKET}/${path}`)
    .map((url) => url.slice(PRODUCT_MEDIA_BUCKET.length + 1));
  if (stale.length) {
    const { error } = await supabase.storage.from(PRODUCT_MEDIA_BUCKET).remove(stale);
    if (error) console.error("Could not delete old student photo file", error);
  }

  revalidatePath("/studentProfile");
  return { ok: true, message: path ? "Your profile photo has been updated." : "Your profile photo has been removed." };
}
