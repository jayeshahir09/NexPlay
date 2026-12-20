"use client";

import { useCallback, useEffect, useState } from "react";

interface ScreenOrientationWithLock extends ScreenOrientation {
  lock?: (orientation: "landscape" | "portrait") => Promise<void>;
}

interface DocumentWithWebkit extends Document {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void>;
}

interface ElementWithWebkit extends HTMLElement {
  webkitRequestFullscreen?: () => Promise<void>;
}

/**
 * Provides native Fullscreen API with an automatic iOS/fallback immersive mode,
 * plus safe Landscape/Portrait rotation toggling.
 */
export function useFullscreen(onMessage?: (msg: string) => void) {
  const [nativeFullscreen, setNativeFullscreen] = useState(false);
  const [immersive, setImmersive] = useState(false);
  const [isLandscape, setIsLandscape] = useState(false);

  useEffect(() => {
    const syncFs = () => {
      const d = document as DocumentWithWebkit;
      const active = Boolean(d.fullscreenElement || d.webkitFullscreenElement);
      setNativeFullscreen(active);
      if (!active) {
        // Keep immersive state untouched if user toggled fallback mode explicitly
      }
    };
    const syncOrientation = () => {
      setIsLandscape(window.innerWidth > window.innerHeight);
    };

    syncFs();
    syncOrientation();
    document.addEventListener("fullscreenchange", syncFs);
    document.addEventListener("webkitfullscreenchange", syncFs);
    window.addEventListener("resize", syncOrientation);
    window.addEventListener("orientationchange", syncOrientation);

    return () => {
      document.removeEventListener("fullscreenchange", syncFs);
      document.removeEventListener("webkitfullscreenchange", syncFs);
      window.removeEventListener("resize", syncOrientation);
      window.removeEventListener("orientationchange", syncOrientation);
    };
  }, []);

  const toggleFullscreen = useCallback(async () => {
    const d = document as DocumentWithWebkit;
    const el = document.documentElement as ElementWithWebkit;

    if (nativeFullscreen || immersive) {
      if (d.fullscreenElement || d.webkitFullscreenElement) {
        try {
          if (d.exitFullscreen) await d.exitFullscreen();
          else if (d.webkitExitFullscreen) await d.webkitExitFullscreen();
        } catch {
          // ignore
        }
      }
      setImmersive(false);
      setNativeFullscreen(false);
      return;
    }

    try {
      if (el.requestFullscreen) {
        await el.requestFullscreen();
        setNativeFullscreen(true);
        setImmersive(true);
        return;
      }
      if (el.webkitRequestFullscreen) {
        await el.webkitRequestFullscreen();
        setNativeFullscreen(true);
        setImmersive(true);
        return;
      }
    } catch {
      // Fall back to CSS immersive full-viewport mode
    }

    setImmersive(true);
    onMessage?.("Immersive mode ON (tap Exit anytime).");
  }, [nativeFullscreen, immersive, onMessage]);

  const toggleOrientation = useCallback(async () => {
    const target = isLandscape ? "portrait" : "landscape";
    const orientation = window.screen?.orientation as ScreenOrientationWithLock | undefined;
    const el = document.documentElement as ElementWithWebkit;

    // Some browsers require fullscreen before locking orientation
    if (!nativeFullscreen && el.requestFullscreen) {
      try {
        await el.requestFullscreen();
        setNativeFullscreen(true);
        setImmersive(true);
      } catch {
        // continue to try orientation lock anyway
      }
    }

    if (orientation?.lock) {
      try {
        await orientation.lock(target);
        onMessage?.(target === "landscape" ? "Landscape view locked" : "Portrait view locked");
        return;
      } catch {
        // Fallback hint for iOS Safari / desktop browsers
      }
    }

    onMessage?.(
      target === "landscape"
        ? "Rotate your phone sideways for wide table view!"
        : "Rotate your phone upright for portrait view!"
    );
  }, [isLandscape, nativeFullscreen, onMessage]);

  return {
    isFullscreen: nativeFullscreen || immersive,
    isImmersive: immersive,
    isLandscape,
    toggleFullscreen,
    toggleOrientation,
  };
}
