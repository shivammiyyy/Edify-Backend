import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react"
import { ThemeContext } from "./themeContext"
import type { ThemePreference } from "./themeTypes"
const THEME_STORAGE_KEY = "edify.theme.v2"

function readThemePreference(): ThemePreference {
  const preference = localStorage.getItem(THEME_STORAGE_KEY)
  return preference === "light" || preference === "dark" || preference === "system"
    ? preference
    : "system"
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemePreference>(readThemePreference)

  const setTheme = useCallback((preference: ThemePreference) => {
    setThemeState(preference)
    localStorage.setItem(THEME_STORAGE_KEY, preference)
  }, [])

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)")
    const updateTheme = () => {
      const dark = theme === "dark" || (theme === "system" && media.matches)
      document.documentElement.classList.toggle("dark", dark)
      document.documentElement.style.colorScheme = dark ? "dark" : "light"
    }
    updateTheme()
    media.addEventListener("change", updateTheme)
    return () => media.removeEventListener("change", updateTheme)
  }, [theme])

  const value = useMemo(() => ({ theme, setTheme }), [theme, setTheme])
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}
