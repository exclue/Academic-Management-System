"use client";

import { useEffect } from "react";

interface ThemeSyncProps {
  themePreference: string;
}

export function applyThemePreference(theme: string) {
  const root = document.documentElement;
  if (theme === "dark") {
    root.classList.add("dark");
  } else if (theme === "light") {
    root.classList.remove("dark");
  } else {
    const prefersDark = window.matchMedia(
      "(prefers-color-scheme: dark)"
    ).matches;
    root.classList.toggle("dark", prefersDark);
  }
}

export function ThemeSync({ themePreference }: ThemeSyncProps) {
  useEffect(() => {
    applyThemePreference(themePreference);
  }, [themePreference]);

  return null;
}
