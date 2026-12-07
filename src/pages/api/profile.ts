import type { APIRoute } from "astro";
import { createClient } from "@/lib/supabase";
import { saveProfile } from "@/lib/services/profile";
import type { Database } from "@/types/database.types";

type ExperienceLevel = Database["public"]["Enums"]["experience_level"];
type AvalancheLevel = Database["public"]["Enums"]["avalanche_level"];
type WindDirection = Database["public"]["Enums"]["wind_direction"];
type Visibility = Database["public"]["Enums"]["visibility"];

const EXPERIENCE_LEVELS: readonly ExperienceLevel[] = ["beginner", "intermediate", "advanced"];
const AVALANCHE_LEVELS: readonly AvalancheLevel[] = ["low", "moderate", "considerable", "high", "very_high"];
const WIND_DIRECTIONS: readonly WindDirection[] = ["none", "n", "ne", "e", "se", "s", "sw", "w", "nw"];
const VISIBILITIES: readonly Visibility[] = ["good", "moderate", "poor"];

const MIN_AVAILABLE_TIME_MINUTES = 30;
const MAX_AVAILABLE_TIME_MINUTES = 720;

function isOneOf<T extends string>(value: string, allowed: readonly T[]): value is T {
  return allowed.some((option) => option === value);
}

function readField(form: FormData, key: string): string {
  const value = form.get(key);
  return typeof value === "string" ? value : "";
}

function parseOptionalEnum<T extends string>(
  value: string,
  allowed: readonly T[],
): { ok: true; value: T | null } | { ok: false } {
  if (value === "") {
    return { ok: true, value: null };
  }
  return isOneOf(value, allowed) ? { ok: true, value } : { ok: false };
}

export const POST: APIRoute = async (context) => {
  const form = await context.request.formData();

  const supabase = createClient(context.request.headers, context.cookies);
  if (!supabase) {
    return context.redirect(`/plan?error=${encodeURIComponent("Supabase is not configured")}`);
  }

  const user = context.locals.user;
  if (!user) {
    return context.redirect("/auth/signin");
  }

  const terrainFamiliarity = readField(form, "terrain_familiarity");
  const fitnessLevel = readField(form, "fitness_level");
  const availableTimeRaw = readField(form, "available_time_minutes");
  const avalancheLevelRaw = readField(form, "avalanche_level");
  const windDirectionRaw = readField(form, "wind_direction");
  const visibilityRaw = readField(form, "visibility");
  const hasAbcGear = form.get("has_abc_gear") === "on";

  if (!isOneOf(terrainFamiliarity, EXPERIENCE_LEVELS)) {
    return context.redirect(`/plan?error=${encodeURIComponent("Terrain familiarity is invalid")}`);
  }

  if (!isOneOf(fitnessLevel, EXPERIENCE_LEVELS)) {
    return context.redirect(`/plan?error=${encodeURIComponent("Fitness level is invalid")}`);
  }

  const availableTimeMinutes = Number(availableTimeRaw);
  if (
    availableTimeRaw.trim() === "" ||
    !Number.isInteger(availableTimeMinutes) ||
    availableTimeMinutes < MIN_AVAILABLE_TIME_MINUTES ||
    availableTimeMinutes > MAX_AVAILABLE_TIME_MINUTES
  ) {
    return context.redirect(
      `/plan?error=${encodeURIComponent(
        `Available time must be a whole number of minutes between ${MIN_AVAILABLE_TIME_MINUTES} and ${MAX_AVAILABLE_TIME_MINUTES}`,
      )}`,
    );
  }

  const avalancheLevel = parseOptionalEnum(avalancheLevelRaw, AVALANCHE_LEVELS);
  if (!avalancheLevel.ok) {
    return context.redirect(`/plan?error=${encodeURIComponent("Avalanche level is invalid")}`);
  }

  const windDirection = parseOptionalEnum(windDirectionRaw, WIND_DIRECTIONS);
  if (!windDirection.ok) {
    return context.redirect(`/plan?error=${encodeURIComponent("Wind direction is invalid")}`);
  }

  const visibility = parseOptionalEnum(visibilityRaw, VISIBILITIES);
  if (!visibility.ok) {
    return context.redirect(`/plan?error=${encodeURIComponent("Visibility is invalid")}`);
  }

  const { error } = await saveProfile(supabase, user.id, {
    terrain_familiarity: terrainFamiliarity,
    fitness_level: fitnessLevel,
    available_time_minutes: availableTimeMinutes,
    has_abc_gear: hasAbcGear,
    avalanche_level: avalancheLevel.value,
    wind_direction: windDirection.value,
    visibility: visibility.value,
  });

  if (error) {
    return context.redirect(`/plan?error=${encodeURIComponent(error)}`);
  }

  return context.redirect("/plan?saved=1");
};
