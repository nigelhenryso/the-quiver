import { z } from 'zod';

// Schemas for the org account settings forms (/orgProfile). Used by the forms for field errors and again by the
// server actions, so the server never trusts the browser's validation.


// ── Profile Settings ─────────────────────────────────────────────────────────────────────────────

/** Trimmed string that can't be empty or whitespace-only. */
const required = (message: string) => z.string().trim().min(1, message);

export const orgProfileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Organization Name is required.')
    .max(100, 'Keep the name under 100 characters.'),

  // Contact Person fields are required so students always have someone to reach for pickups.
  contactPerson: required('Contact Person is required.')
    .max(100, 'Keep the name under 100 characters.')
    .regex(/^[\p{L}\s'.,-]+$/u, 'Contact Person must contain only letters.'),

  contactPersonEmail: required('Contact Person Email is required.')
    .max(254, 'Keep the email under 254 characters.')
    .email('Enter a valid email address.')
    .transform((value) => value.toLowerCase()),

  // Same rule as student sign-up: 7-digit landline or 11-digit mobile starting with 09 (spaces/dashes ignored).
  contactNumber: z
    .string()
    .trim()
    .transform((value) => value.replace(/[\s-]/g, ''))
    .refine((value) => value.length > 0, 'Contact Person Number is required.')
    .refine(
      (value) => !value || (/^\d+$/.test(value) && (value.length === 7 || (value.length === 11 && value.startsWith('09')))),
      'Enter a valid contact number (ex: 09171234567).',
    ),

  contactPersonLink: required('Contact Person Link is required.')
    .max(500, 'Keep the link under 500 characters.')
    .regex(/^https?:\/\/\S+$/i, 'The link must start with http:// or https://.'),

  // Options come from the `college` enum in Supabase (college_options RPC); the enum itself rejects anything else.
  homeCollege: z
    .string()
    .trim()
    .max(20, 'Please select a valid college.')
    .transform((value) => value || null),

  bio: required('Bio / Storefront Description is required.').max(500, 'Keep the bio under 500 characters.'),
});

export type OrgProfileInput = z.input<typeof orgProfileSchema>;
export type OrgProfileOutput = z.output<typeof orgProfileSchema>;

export const ORG_LOGO_TYPES: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/svg+xml': 'svg' };
const LOGO_MAX_BYTES = 5 * 1024 * 1024;

/** The picked logo file (checked before upload). */
export const orgLogoFileSchema = z
  .custom<File>((value) => typeof File !== 'undefined' && value instanceof File, 'Choose an image file.')
  .refine((file) => file.type in ORG_LOGO_TYPES, 'Use a PNG, JPG, or SVG image.')
  .refine((file) => file.size <= LOGO_MAX_BYTES, 'The logo must be 5MB or smaller.');

export const ORG_BANNER_TYPES: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };
export const ORG_BANNER_MAX_BYTES = 5 * 1024 * 1024;

export const orgBannerFileSchema = z.file()
  .mime(Object.keys(ORG_BANNER_TYPES), 'Use a PNG, JPG, or WebP image.')
  .min(1, 'Choose a non-empty image file.')
  .max(ORG_BANNER_MAX_BYTES, 'The banner must be 5MB or smaller.');

// ── Security Settings ────────────────────────────────────────────────────────────────────────────

export const PASSWORD_RULES = [
  { label: '8+ characters', message: 'Use at least 8 characters.', test: (value: string) => value.length >= 8 },
  { label: 'Uppercase letter (A-Z)', message: 'Add an uppercase letter (A-Z).', test: (value: string) => /[A-Z]/.test(value) },
  { label: 'Number (0-9)', message: 'Add a number (0-9).', test: (value: string) => /\d/.test(value) },
  { label: 'Special character (!@#$%)', message: 'Add a special character (!@#$%).', test: (value: string) => /[^A-Za-z0-9]/.test(value) },
];

const newPassword = PASSWORD_RULES.reduce(
  (schema, rule) => schema.refine(rule.test, rule.message),
  z.string().max(72, 'Use at most 72 characters.') as z.ZodType<string>,
);

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password.'),
    newPassword,
    confirmPassword: z.string().min(1, 'Re-enter the new password.'),
  })
  .refine((data) => data.confirmPassword === data.newPassword, { path: ['confirmPassword'], message: "Passwords don't match." })
  .refine((data) => data.newPassword !== data.currentPassword, {
    path: ['newPassword'],
    message: 'Choose a password different from your current one.',
  });

export type ChangePasswordInput = z.input<typeof changePasswordSchema>;

// ── Manage Members ───────────────────────────────────────────────────────────────────────────────

const MEMBER_FILE_MAX_BYTES = 10 * 1024 * 1024;

/** The picked member list file (checked before it's read). */
export const memberFileSchema = z
  .custom<File>((value) => typeof File !== 'undefined' && value instanceof File, 'Choose a file.')
  .refine((file) => /\.(csv|xlsx)$/i.test(file.name), 'Choose a .csv or .xlsx file.')
  .refine((file) => file.size <= MEMBER_FILE_MAX_BYTES, 'The file must be 10MB or smaller.');

/** One row of the uploaded member list. */
export const memberRowSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[^@\s]+@dlsu\.edu\.ph$/, 'is not a DLSU email.'),
  idNumber: z
    .string()
    .trim()
    .refine((value) => !value || /^\d{8,9}$/.test(value), 'has an invalid ID number.'),
  fullName: z.string().trim().max(150, 'has a name longer than 150 characters.'),
});

export const memberListSchema = z
  .array(memberRowSchema)
  .min(1, 'The member list is empty.')
  .max(5000, 'Upload at most 5,000 members at a time.')
  .refine((rows) => new Set(rows.map((row) => row.email.trim().toLowerCase())).size === rows.length, 'Each DLSU email can only be listed once.');

export type MemberRowInput = z.input<typeof memberRowSchema>;
export type MemberRow = z.output<typeof memberRowSchema>;
