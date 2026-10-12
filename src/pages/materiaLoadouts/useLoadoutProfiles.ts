/**
 * Owns the stored materia loadout profile library: load, retry, debounced +
 * serialized persistence, import and delete. The library is never written
 * back after a failed load (that would replace the user's stored profiles
 * with an empty list), and only one write is ever in flight at a time.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import {
  ensureUniqueProfileIds,
  loadMateriaLoadoutProfiles,
  parseProfilesImport,
  saveMateriaLoadoutProfiles,
} from "../../adapters/materiaLoadoutStore";
import type { MateriaLoadoutProfile } from "../../core/model";
import { useToast } from "../../providers/toastContext";
import { localizeLoadoutStoreError } from "./shared";

export type LoadoutLibraryStatus = "loading" | "ready" | "failed";

const SAVE_DEBOUNCE_MS = 400;

export interface LoadoutProfilesApi {
  activeProfile: MateriaLoadoutProfile | null;
  /** Adds a profile (prepend by default) and makes it active. */
  addProfile: (profile: MateriaLoadoutProfile, position?: "end" | "start") => void;
  /** Removes a profile and returns the profile that became active (if any). */
  deleteProfile: (profileId: string) => MateriaLoadoutProfile | null;
  /** Parses an import file; resolves with the profiles to review, or null (a toast was shown). */
  readImportFile: (file: File) => Promise<MateriaLoadoutProfile[] | null>;
  /** Merges reviewed import profiles into the library with fresh ids on collision. */
  commitImport: (imported: MateriaLoadoutProfile[]) => MateriaLoadoutProfile[];
  loadError: string;
  profiles: MateriaLoadoutProfile[];
  retryLoad: () => void;
  setActiveProfileId: (profileId: string) => void;
  status: LoadoutLibraryStatus;
  updateProfile: (profileId: string, patch: (profile: MateriaLoadoutProfile) => MateriaLoadoutProfile) => void;
}

export function useLoadoutProfiles(): LoadoutProfilesApi {
  const { t } = useTranslation();
  const toast = useToast();
  // The load/save effects must not re-run when the language (t) or toast identity changes.
  const tRef = useRef(t);
  const toastRef = useRef(toast);
  useEffect(() => {
    tRef.current = t;
    toastRef.current = toast;
  });

  const [profiles, setProfiles] = useState<MateriaLoadoutProfile[]>([]);
  const [activeProfileId, setActiveProfileId] = useState("");
  const [status, setStatus] = useState<LoadoutLibraryStatus>("loading");
  const [loadError, setLoadError] = useState("");
  const [loadAttempt, setLoadAttempt] = useState(0);

  // Reference of the list that is already persisted (or was just loaded).
  const persistedRef = useRef<MateriaLoadoutProfile[]>(profiles);
  const latestRef = useRef<MateriaLoadoutProfile[]>(profiles);
  const dirtyRef = useRef(false);
  const statusRef = useRef<LoadoutLibraryStatus>("loading");
  const writeState = useRef({ inFlight: false, queued: null as MateriaLoadoutProfile[] | null });

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  useEffect(() => {
    let alive = true;
    loadMateriaLoadoutProfiles()
      .then((stored) => {
        if (!alive) return;
        persistedRef.current = stored;
        latestRef.current = stored;
        dirtyRef.current = false;
        setProfiles(stored);
        setActiveProfileId(stored[0]?.id || "");
        statusRef.current = "ready";
        setStatus("ready");
      })
      .catch((error) => {
        if (!alive) return;
        const message = localizeLoadoutStoreError(error, tRef.current, "materiaLoadouts.loadError");
        toastRef.current.error(message);
        setLoadError(message);
        statusRef.current = "failed";
        setStatus("failed");
      });
    return () => { alive = false; };
  }, [loadAttempt]);

  const flush = useCallback(async (): Promise<void> => {
    const state = writeState.current;
    if (state.inFlight) return;
    state.inFlight = true;
    try {
      while (state.queued) {
        const next = state.queued;
        state.queued = null;
        try {
          await saveMateriaLoadoutProfiles(next);
        } catch (error) {
          toastRef.current.error(localizeLoadoutStoreError(error, tRef.current, "materiaLoadouts.saveError"));
        }
      }
    } finally {
      state.inFlight = false;
    }
  }, []);

  const enqueueSave = useCallback((next: MateriaLoadoutProfile[]): void => {
    writeState.current.queued = next;
    void flush();
  }, [flush]);

  // Debounced save. Never runs unless the library loaded successfully.
  useEffect(() => {
    if (status !== "ready" || profiles === persistedRef.current) return undefined;
    latestRef.current = profiles;
    dirtyRef.current = true;
    const timer = window.setTimeout(() => {
      dirtyRef.current = false;
      persistedRef.current = profiles;
      enqueueSave(profiles);
    }, SAVE_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [enqueueSave, profiles, status]);

  // Write pending edits when leaving the page before the debounce fires.
  useEffect(() => () => {
    if (dirtyRef.current && statusRef.current === "ready") {
      dirtyRef.current = false;
      persistedRef.current = latestRef.current;
      enqueueSave(latestRef.current);
    }
  }, [enqueueSave]);

  const activeProfile = useMemo(
    () => profiles.find((profile) => profile.id === activeProfileId) || profiles[0] || null,
    [profiles, activeProfileId],
  );

  const addProfile = useCallback((profile: MateriaLoadoutProfile, position: "end" | "start" = "start"): void => {
    setProfiles((current) => (position === "start" ? [profile, ...current] : [...current, profile]));
    setActiveProfileId(profile.id);
  }, []);

  const updateProfile = useCallback((profileId: string, patch: (profile: MateriaLoadoutProfile) => MateriaLoadoutProfile): void => {
    setProfiles((current) => current.map((profile) => (profile.id === profileId ? patch(profile) : profile)));
  }, []);

  const deleteProfile = useCallback((profileId: string): MateriaLoadoutProfile | null => {
    const next = profiles.filter((profile) => profile.id !== profileId);
    setProfiles(next);
    if (profileId !== activeProfile?.id) return activeProfile;

    const fallback = next[0] || null;
    setActiveProfileId(fallback?.id || "");
    return fallback;
  }, [activeProfile, profiles]);

  const readImportFile = useCallback(async (file: File): Promise<MateriaLoadoutProfile[] | null> => {
    try {
      const imported = parseProfilesImport(await file.text(), tRef.current("materiaLoadouts.importedLoadout"));
      if (!imported.length) {
        toastRef.current.info(tRef.current("materiaLoadouts.noProfilesImported"));
        return null;
      }
      return imported;
    } catch (error) {
      toastRef.current.error(localizeLoadoutStoreError(error, tRef.current, "materiaLoadouts.unableToImport"));
      return null;
    }
  }, []);

  const commitImport = useCallback((imported: MateriaLoadoutProfile[]): MateriaLoadoutProfile[] => {
    const unique = ensureUniqueProfileIds(imported, profiles);
    setProfiles([...unique, ...profiles]);
    if (unique[0]) setActiveProfileId(unique[0].id);
    return unique;
  }, [profiles]);

  const retryLoad = useCallback(() => {
    statusRef.current = "loading";
    setLoadError("");
    setStatus("loading");
    setLoadAttempt((attempt) => attempt + 1);
  }, []);

  return {
    activeProfile,
    addProfile,
    commitImport,
    deleteProfile,
    loadError,
    profiles,
    readImportFile,
    retryLoad,
    setActiveProfileId,
    status,
    updateProfile,
  };
}
