"use client";

import { useSyncExternalStore } from "react";

// El estado lo tiene el navegador (document.fullscreenElement): se lee y se observa sin efectos.
function subscribe(onChange: () => void) {
  document.addEventListener("fullscreenchange", onChange);
  return () => document.removeEventListener("fullscreenchange", onChange);
}

const isActive = () => document.fullscreenElement !== null;
const isAvailable = () => document.fullscreenEnabled;
const off = () => false;

/**
 * Botón de la barra superior que pone el navegador en pantalla completa (lo mismo que F11) y la quita.
 * No se muestra donde el navegador no lo permite (p. ej. el iPhone). Esc también sale de la pantalla completa.
 */
export function FullscreenToggle() {
  const available = useSyncExternalStore(subscribe, isAvailable, off);
  const active = useSyncExternalStore(subscribe, isActive, off);

  if (!available) return null;

  function toggle() {
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => undefined);
    } else {
      void document.documentElement.requestFullscreen().catch(() => undefined);
    }
  }

  const label = active ? "Salir de pantalla completa" : "Pantalla completa";
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={label}
      aria-pressed={active}
      title={label}
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] border border-border bg-surface text-text-2 transition-colors hover:bg-surface-2"
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {active ? (
          <path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3" />
        ) : (
          <path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3" />
        )}
      </svg>
    </button>
  );
}
