import { z } from "zod";
import { completeProfileSchema } from "./authSchema";

/** Fields a student may change on Edit Profile (name, DLSU email and ID number are fixed). */
export const studentProfileSchema = completeProfileSchema.pick({
  personalEmail: true,
  college: true,
  contactNo: true,
});

export type StudentProfileInput = z.input<typeof studentProfileSchema>;

export const STUDENT_PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;
export const STUDENT_PHOTO_MAX_BYTES = 5 * 1024 * 1024;

/** A new profile photo picked in the browser. */
export const studentPhotoFileSchema = z
  .instanceof(File)
  .refine((file) => (STUDENT_PHOTO_TYPES as readonly string[]).includes(file.type), "Use a JPG, PNG, WebP or GIF image.")
  .refine((file) => file.size <= STUDENT_PHOTO_MAX_BYTES, "Use an image smaller than 5 MB.");
