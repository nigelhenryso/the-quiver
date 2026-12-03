import type { InputHTMLAttributes } from "react";
import { MdCheckBox, MdCheckBoxOutlineBlank } from "react-icons/md";

/** Figma's mdi:checkbox-marked / checkbox-blank-outline (scaled to 25px, #2F4531) over a real checkbox input. */
export default function DesignCheckbox({
  checked, label, size = 25, className = "", ...input
}: Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "size"> & { checked: boolean; label: string; size?: number }) {
  const Icon = checked ? MdCheckBox : MdCheckBoxOutlineBlank;
  return (
    <span className={`relative inline-grid shrink-0 place-items-center ${className}`} style={{ width: size, height: size }}>
      <input type="checkbox" checked={checked} aria-label={label} className="peer absolute inset-0 m-0 cursor-pointer opacity-0 disabled:cursor-not-allowed" {...input} />
      <Icon
        aria-hidden="true"
        size={size}
        className="pointer-events-none text-[#2F4531] peer-disabled:opacity-40 peer-focus-visible:rounded peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-[#199E72]"
      />
    </span>
  );
}
