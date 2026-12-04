export type Category = {
    category_id: string;
    name: string;
}

export function isShirtCategory(name: string | null | undefined) {
  return name?.trim().toLowerCase() === "shirts";
}
