export type ThemePreference = "light" | "dark" | "system"

export interface ThemeContextValue {
  theme: ThemePreference
  setTheme: (theme: ThemePreference) => void
}
