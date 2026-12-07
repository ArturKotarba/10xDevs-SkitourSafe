import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database.types";
import type { SkierProfileRow } from "@/types";

type SkierProfileInsert = Database["public"]["Tables"]["skier_profiles"]["Insert"];

export type SkierProfileInput = Omit<SkierProfileInsert, "user_id" | "updated_at">;

export async function getProfile(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<{ profile: SkierProfileRow | null; error: string | null }> {
  const { data, error } = await supabase.from("skier_profiles").select("*").eq("user_id", userId).maybeSingle();

  if (error) {
    return { profile: null, error: error.message };
  }

  return { profile: data, error: null };
}

export async function saveProfile(
  supabase: SupabaseClient<Database>,
  userId: string,
  input: SkierProfileInput,
): Promise<{ error: string | null }> {
  const { error } = await supabase.from("skier_profiles").upsert(
    {
      ...input,
      user_id: userId,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" },
  );

  return { error: error ? error.message : null };
}
