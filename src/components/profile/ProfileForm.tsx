import React, { useEffect, useState, type ReactNode } from "react";
import { CheckCircle2, CircleAlert, Save } from "lucide-react";
import { SubmitButton } from "@/components/auth/SubmitButton";
import { ServerError } from "@/components/auth/ServerError";
import { cn } from "@/lib/utils";
import type { Database } from "@/types/database.types";
import type { SkierProfileRow } from "@/types";

type ExperienceLevel = Database["public"]["Enums"]["experience_level"];
type AvalancheLevel = Database["public"]["Enums"]["avalanche_level"];
type WindDirection = Database["public"]["Enums"]["wind_direction"];
type Visibility = Database["public"]["Enums"]["visibility"];

interface Option<T extends string> {
  value: T;
  label: string;
}

const EXPERIENCE_OPTIONS: readonly Option<ExperienceLevel>[] = [
  { value: "beginner", label: "Beginner" },
  { value: "intermediate", label: "Intermediate" },
  { value: "advanced", label: "Advanced" },
];

const AVALANCHE_OPTIONS: readonly Option<AvalancheLevel>[] = [
  { value: "low", label: "Low" },
  { value: "moderate", label: "Moderate" },
  { value: "considerable", label: "Considerable" },
  { value: "high", label: "High" },
  { value: "very_high", label: "Very high" },
];

const WIND_OPTIONS: readonly Option<WindDirection>[] = [
  { value: "none", label: "None" },
  { value: "n", label: "N" },
  { value: "ne", label: "NE" },
  { value: "e", label: "E" },
  { value: "se", label: "SE" },
  { value: "s", label: "S" },
  { value: "sw", label: "SW" },
  { value: "w", label: "W" },
  { value: "nw", label: "NW" },
];

const VISIBILITY_OPTIONS: readonly Option<Visibility>[] = [
  { value: "good", label: "Good" },
  { value: "moderate", label: "Moderate" },
  { value: "poor", label: "Poor" },
];

const MIN_AVAILABLE_TIME_MINUTES = 30;
const MAX_AVAILABLE_TIME_MINUTES = 720;

const controlBase =
  "w-full rounded-lg border bg-white/10 px-3 py-2 text-white placeholder-white/40 transition-colors focus:ring-2 focus:outline-none";

function controlState(invalid: boolean): string {
  return invalid ? "border-red-400/60 focus:ring-red-400" : "border-white/20 focus:ring-purple-400";
}

function isOneOf<T extends string>(value: string, options: readonly Option<T>[]): value is T {
  return options.some((option) => option.value === value);
}

interface FieldProps {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  children: ReactNode;
}

function Field({ id, label, error, hint, children }: FieldProps) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm text-blue-100/80">
        {label}
      </label>
      {children}
      {error ? (
        <p className="mt-1 flex items-center gap-1 text-xs text-red-300">
          <CircleAlert className="size-3" />
          {error}
        </p>
      ) : (
        hint && <p className="mt-1 text-xs text-blue-100/50">{hint}</p>
      )}
    </div>
  );
}

interface Props {
  initialProfile: SkierProfileRow | null;
  serverError?: string | null;
  saved?: boolean;
}

interface FieldErrors {
  terrainFamiliarity?: string;
  fitnessLevel?: string;
  availableTime?: string;
}

export default function ProfileForm({ initialProfile, serverError, saved = false }: Props) {
  const [hasAbcGear, setHasAbcGear] = useState(initialProfile?.has_abc_gear ?? false);
  const [terrainFamiliarity, setTerrainFamiliarity] = useState<ExperienceLevel | "">(
    initialProfile?.terrain_familiarity ?? "",
  );
  const [fitnessLevel, setFitnessLevel] = useState<ExperienceLevel | "">(initialProfile?.fitness_level ?? "");
  const [availableTime, setAvailableTime] = useState(
    initialProfile ? String(initialProfile.available_time_minutes) : "",
  );
  const [avalancheLevel, setAvalancheLevel] = useState<AvalancheLevel | "">(initialProfile?.avalanche_level ?? "");
  const [windDirection, setWindDirection] = useState<WindDirection | "">(initialProfile?.wind_direction ?? "");
  const [visibility, setVisibility] = useState<Visibility | "">(initialProfile?.visibility ?? "");
  const [errors, setErrors] = useState<FieldErrors>({});

  useEffect(() => {
    if (!saved) return;
    const url = new URL(window.location.href);
    url.searchParams.delete("saved");
    window.history.replaceState({}, "", url.toString());
  }, [saved]);

  function validate() {
    const next: FieldErrors = {};

    if (terrainFamiliarity === "") {
      next.terrainFamiliarity = "Select your terrain familiarity";
    } else if (!isOneOf(terrainFamiliarity, EXPERIENCE_OPTIONS)) {
      next.terrainFamiliarity = "Select a valid terrain familiarity";
    }

    if (fitnessLevel === "") {
      next.fitnessLevel = "Select your fitness level";
    } else if (!isOneOf(fitnessLevel, EXPERIENCE_OPTIONS)) {
      next.fitnessLevel = "Select a valid fitness level";
    }

    const minutes = Number(availableTime);
    if (availableTime.trim() === "") {
      next.availableTime = "Enter a time between 30 and 720 minutes";
    } else if (
      !Number.isInteger(minutes) ||
      minutes < MIN_AVAILABLE_TIME_MINUTES ||
      minutes > MAX_AVAILABLE_TIME_MINUTES
    ) {
      next.availableTime = "Enter a whole number of minutes between 30 and 720";
    }

    setErrors(next);
    return Object.keys(next).length === 0;
  }

  function clearError(field: keyof FieldErrors) {
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  }

  function handleSubmit(e: React.SubmitEvent<HTMLFormElement>) {
    if (!validate()) {
      e.preventDefault();
    }
  }

  return (
    <form method="POST" action="/api/profile" className="space-y-4" onSubmit={handleSubmit} noValidate>
      {saved && (
        <p className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-900/30 px-3 py-2 text-sm text-emerald-300">
          <CheckCircle2 className="size-4 shrink-0" />
          Profile saved.
        </p>
      )}

      <p className="text-xs font-semibold tracking-wide text-blue-100/50 uppercase">Your profile</p>

      <label htmlFor="has_abc_gear" className="flex items-center gap-2 text-sm text-blue-100/80">
        <input
          id="has_abc_gear"
          name="has_abc_gear"
          type="checkbox"
          checked={hasAbcGear}
          onChange={(e) => {
            setHasAbcGear(e.target.checked);
          }}
          className="size-4 rounded border-white/20 bg-white/10 accent-purple-500"
        />
        I carry ABC gear (beacon, probe, shovel)
      </label>

      <Field id="terrain_familiarity" label="Terrain familiarity" error={errors.terrainFamiliarity}>
        <select
          id="terrain_familiarity"
          name="terrain_familiarity"
          value={terrainFamiliarity}
          onChange={(e) => {
            setTerrainFamiliarity(e.target.value as ExperienceLevel | "");
            clearError("terrainFamiliarity");
          }}
          className={cn(controlBase, controlState(Boolean(errors.terrainFamiliarity)), "[&>option]:bg-slate-900")}
        >
          <option value="" disabled>
            Select…
          </option>
          {EXPERIENCE_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </Field>

      <Field id="fitness_level" label="Fitness level" error={errors.fitnessLevel}>
        <select
          id="fitness_level"
          name="fitness_level"
          value={fitnessLevel}
          onChange={(e) => {
            setFitnessLevel(e.target.value as ExperienceLevel | "");
            clearError("fitnessLevel");
          }}
          className={cn(controlBase, controlState(Boolean(errors.fitnessLevel)), "[&>option]:bg-slate-900")}
        >
          <option value="" disabled>
            Select…
          </option>
          {EXPERIENCE_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </Field>

      <Field
        id="available_time_minutes"
        label="Available time (minutes)"
        error={errors.availableTime}
        hint="Between 30 and 720 minutes."
      >
        <input
          id="available_time_minutes"
          name="available_time_minutes"
          type="number"
          inputMode="numeric"
          min={MIN_AVAILABLE_TIME_MINUTES}
          max={MAX_AVAILABLE_TIME_MINUTES}
          step={1}
          value={availableTime}
          onChange={(e) => {
            setAvailableTime(e.target.value);
            clearError("availableTime");
          }}
          placeholder="e.g. 180"
          className={cn(controlBase, controlState(Boolean(errors.availableTime)))}
        />
      </Field>

      <p className="pt-2 text-xs font-semibold tracking-wide text-blue-100/50 uppercase">
        Current conditions (optional)
      </p>

      <Field id="avalanche_level" label="Avalanche level">
        <select
          id="avalanche_level"
          name="avalanche_level"
          value={avalancheLevel}
          onChange={(e) => {
            setAvalancheLevel(e.target.value as AvalancheLevel | "");
          }}
          className={cn(controlBase, controlState(false), "[&>option]:bg-slate-900")}
        >
          <option value="">—</option>
          {AVALANCHE_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </Field>

      <Field id="wind_direction" label="Wind direction">
        <select
          id="wind_direction"
          name="wind_direction"
          value={windDirection}
          onChange={(e) => {
            setWindDirection(e.target.value as WindDirection | "");
          }}
          className={cn(controlBase, controlState(false), "[&>option]:bg-slate-900")}
        >
          <option value="">—</option>
          {WIND_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </Field>

      <Field id="visibility" label="Visibility">
        <select
          id="visibility"
          name="visibility"
          value={visibility}
          onChange={(e) => {
            setVisibility(e.target.value as Visibility | "");
          }}
          className={cn(controlBase, controlState(false), "[&>option]:bg-slate-900")}
        >
          <option value="">—</option>
          {VISIBILITY_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </Field>

      <ServerError message={serverError} />

      <SubmitButton pendingText="Saving..." icon={<Save className="size-4" />}>
        Save profile
      </SubmitButton>
    </form>
  );
}
