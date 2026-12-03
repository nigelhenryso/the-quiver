"use server";

import { createClient } from "@/src/lib/supabase/server";
import { getAccountType } from "@/src/services/accountService";
import { searchStudentCatalog, type StudentSearchResult } from "@/src/services/studentSearchService";

export async function searchStudentMerchandise(query: string): Promise<StudentSearchResult[]> {
  if (typeof query !== "string") return [];
  const term = query.trim();
  if (!term || term.length > 100) return [];

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user || await getAccountType(supabase, user.id) !== "student") return [];

  return searchStudentCatalog(supabase, user.id, term);
}
