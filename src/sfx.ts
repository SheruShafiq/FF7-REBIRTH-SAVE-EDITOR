import { useCallback, useEffect, useRef } from "react";

import { assetPath } from "./core/assets";

const SFX_FILES = {
  nav: "sfx/deck_ui_navigation.wav",
  tab: "sfx/deck_ui_tab_transition_01.wav",
  toggle_on: "sfx/deck_ui_switch_toggle_on.wav",
  toggle_off: "sfx/deck_ui_switch_toggle_off.wav",
  value_up: "sfx/deck_ui_slider_up.wav",
  value_down: "sfx/deck_ui_slider_down.wav",
  select: "sfx/deck_ui_default_activation.wav",
  modal_open: "sfx/deck_ui_show_modal.wav",
  modal_close: "sfx/deck_ui_hide_modal.wav",
  sidebar_open: "sfx/deck_ui_side_menu_fly_in.wav",
  sidebar_close: "sfx/deck_ui_side_menu_fly_out.wav",
  confirm: "sfx/confirmation_positive.wav",
  cancel: "sfx/confirmation_negative.wav",
  file_load: "sfx/deck_ui_into_game_detail.wav",
  file_save: "sfx/deck_ui_launch_game.wav",
  eject: "sfx/deck_ui_out_of_game_detail.wav",
  bulk_add: "sfx/deck_ui_misc_01.wav",
  clear: "sfx/deck_ui_misc_08.wav",
  typing: "sfx/deck_ui_typing.wav",
  achievement: "sfx/deck_ui_achievement_toast.wav",
  toast: "sfx/deck_ui_toast.wav",
  toast_info: "sfx/deck_ui_message_toast.wav",
  bumper: "sfx/bumper_end.wav",
  bumper_alt: "sfx/deck_ui_bumper_end_02.wav",
  misc: "sfx/deck_ui_misc_10.wav",
} as const;

export type SfxName = keyof typeof SFX_FILES;

const SFX_ENABLED_KEY = "rebirth-save-editor:sfx-enabled";
const cache = new Map<SfxName, HTMLAudioElement>();
const preferenceListeners = new Set<(enabled: boolean) => void>();
let sfxEnabled = readSfxPreference();

function readSfxPreference(): boolean {
  try {
    return typeof window === "undefined" || window.localStorage.getItem(SFX_ENABLED_KEY) !== "false";
  } catch {
    return true;
  }
}

export function isSfxEnabled(): boolean {
  return sfxEnabled;
}

export function setSfxEnabled(enabled: boolean): void {
  sfxEnabled = enabled;

  try {
    window.localStorage.setItem(SFX_ENABLED_KEY, enabled ? "true" : "false");
  } catch {
    // Ignore unavailable storage in test or private browsing environments.
  }

  for (const listener of preferenceListeners) {
    listener(enabled);
  }
}

export function subscribeSfxPreference(listener: (enabled: boolean) => void): () => void {
  preferenceListeners.add(listener);
  return () => preferenceListeners.delete(listener);
}

function getAudio(name: SfxName): HTMLAudioElement {
  let audio = cache.get(name);
  if (!audio) {
    audio = new Audio(assetPath(SFX_FILES[name]));
    audio.preload = "auto";
    cache.set(name, audio);
  }
  return audio;
}

export function playSfx(name: SfxName): void {
  if (!sfxEnabled) {
    return;
  }

  try {
    const clone = getAudio(name).cloneNode() as HTMLAudioElement;
    void clone.play().catch(() => undefined);
  } catch {
    // Silently ignore — audio unavailable in test environments
  }
}

/**
 * Debounced "typing" sound for text fields: call the returned function on every
 * change; the sound plays once typing pauses. The pending timer is cleared on
 * unmount so nothing fires after the component is gone.
 */
export function useTypingSfx(delayMs = 300): () => void {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
  }, []);

  return useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      playSfx("typing");
    }, delayMs);
  }, [delayMs]);
}
