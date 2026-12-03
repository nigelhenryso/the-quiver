"use client";

import { useCallback, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Camera, Loader2, Trash2 } from "lucide-react";
import { setStudentPhoto } from "@/src/actions/studentProfileActions";
import { supabase } from "@/src/lib/supabase/client";
import { STUDENT_PHOTO_TYPES, studentPhotoFileSchema } from "@/src/lib/zodSchemas/studentProfileSchema";
import { PRODUCT_MEDIA_BUCKET } from "@/src/services/productMedia";
import Toast, { type ToastMessage } from "@/src/components/ui/Toast";

const EXTENSIONS: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" };

const iconButton =
  "flex size-[34px] items-center justify-center rounded-full border-2 border-white text-white shadow-[0px_2px_4px_rgba(0,0,0,0.25)] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#199E72] disabled:cursor-wait";

/** Profile photo circle with buttons to upload a new photo or remove the current one. */
export default function ProfilePhotoPicker({ photoUrl, initials }: { photoUrl: string | null; initials: string }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [saving, startSaving] = useTransition();
  const closeToast = useCallback(() => setToast(null), []);
  const shown = preview ?? photoUrl;

  function upload(file: File | undefined) {
    if (input.current) input.current.value = "";
    if (!file) return;
    const parsed = studentPhotoFileSchema.safeParse(file);
    if (!parsed.success) {
      setToast({ type: "error", message: parsed.error.issues[0]?.message ?? "Choose another image." });
      return;
    }
    const localPreview = URL.createObjectURL(file);
    setPreview(localPreview);
    startSaving(async () => {
      const fail = (message: string) => {
        URL.revokeObjectURL(localPreview);
        setPreview(null);
        setToast({ type: "error", message });
      };
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return fail("Your session has expired. Please log in again.");

      const path = `${user.id}/student-avatar/${crypto.randomUUID()}.${EXTENSIONS[file.type]}`;
      const { error } = await supabase.storage.from(PRODUCT_MEDIA_BUCKET).upload(path, file, { contentType: file.type });
      if (error) {
        console.error("Could not upload profile photo", error);
        return fail("Couldn't upload your photo. Try again.");
      }
      const result = await setStudentPhoto(path);
      if (!result.ok) {
        await supabase.storage.from(PRODUCT_MEDIA_BUCKET).remove([path]);
        return fail(result.message);
      }
      setToast({ type: "success", message: result.message });
      router.refresh();
    });
  }

  function remove() {
    startSaving(async () => {
      const result = await setStudentPhoto(null);
      if (!result.ok) {
        setToast({ type: "error", message: result.message });
        return;
      }
      if (preview) URL.revokeObjectURL(preview);
      setPreview(null);
      setToast({ type: "success", message: result.message });
      router.refresh();
    });
  }

  return (
    <div className="relative shrink-0">
      <div className="flex size-[138px] items-center justify-center overflow-hidden rounded-full bg-[#B9D9A8]">
        {shown ? (
          // eslint-disable-next-line @next/next/no-img-element -- signed storage URLs / local preview
          <img src={shown} alt="Your profile photo" className="size-full object-cover" />
        ) : (
          <span aria-hidden="true" className="font-heading text-[44px] text-[#F5FEF2]">{initials}</span>
        )}
        {saving && (
          <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/40">
            <Loader2 aria-label="Saving photo" size={28} className="animate-spin text-white" />
          </span>
        )}
      </div>

      <div className="absolute bottom-1 right-0 flex gap-1.5">
        {shown && (
          <button
            type="button"
            onClick={remove}
            disabled={saving}
            aria-label="Remove profile photo"
            title="Remove photo"
            className={`${iconButton} bg-[#E33D5E] hover:bg-[#C92F4F]`}
          >
            <Trash2 aria-hidden="true" size={15} strokeWidth={2.25} />
          </button>
        )}
        <button
          type="button"
          onClick={() => input.current?.click()}
          disabled={saving}
          aria-label={shown ? "Change profile photo" : "Add profile photo"}
          title={shown ? "Change photo" : "Add photo"}
          className={`${iconButton} bg-[#008A58] hover:bg-[#00734A]`}
        >
          <Camera aria-hidden="true" size={16} strokeWidth={2.25} />
        </button>
      </div>

      <input
        ref={input}
        type="file"
        accept={STUDENT_PHOTO_TYPES.join(",")}
        className="hidden"
        onChange={(e) => upload(e.target.files?.[0])}
      />
      <Toast toast={toast} onClose={closeToast} />
    </div>
  );
}
