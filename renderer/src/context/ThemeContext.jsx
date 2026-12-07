import React, { createContext, useContext, useState, useEffect } from 'react';

const ThemeContext = createContext();

// The hook lives next to its provider; this only affects React Fast Refresh in development.
// eslint-disable-next-line react-refresh/only-export-components
export const useTheme = () => {
    const context = useContext(ThemeContext);
    if (!context) {
        throw new Error('useTheme must be used within a ThemeProvider');
    }
    return context;
};

// Mode (dark / light) × accent color. Both are chosen in Settings.
const AVAILABLE_THEMES = ['dark', 'light'];
// Swatch = the accent as shown in the Settings picker
const AVAILABLE_ACCENTS = [
    { id: 'violet', label: 'Violet', swatch: '#8b5cf6' },
    { id: 'amber', label: 'Amber', swatch: '#f59e0b' },
    { id: 'green', label: 'Green', swatch: '#22c55e' },
    { id: 'teal', label: 'Teal', swatch: '#14b8a6' },
    { id: 'blue', label: 'Blue', swatch: '#3b82f6' },
];
const DEFAULT_ACCENT = 'violet';

const loadSaved = (key, allowed, fallback) => {
    const saved = localStorage.getItem(key);
    return saved && allowed.includes(saved) ? saved : fallback;
};

// Dark is the default: no attribute.
const applyTheme = (theme) => {
    const root = document.documentElement;
    if (theme === 'dark') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', theme);
};
const applyAccent = (accent) => document.documentElement.setAttribute('data-accent', accent);

export const ThemeProvider = ({ children }) => {
    const [theme, setTheme] = useState(() => loadSaved('qm_theme', AVAILABLE_THEMES, 'dark'));
    const [accent, setAccent] = useState(() => loadSaved('qm_accent', AVAILABLE_ACCENTS.map((a) => a.id), DEFAULT_ACCENT));

    useEffect(() => {
        applyTheme(theme);
        localStorage.setItem('qm_theme', theme);
    }, [theme]);

    useEffect(() => {
        applyAccent(accent);
        localStorage.setItem('qm_accent', accent);
    }, [accent]);

    // The attributes are applied before the re-render (not only in the effect above), so components
    // that read CSS variables while rendering, like the charts, already see the new colours.
    const switchTheme = (newTheme) => {
        if (!AVAILABLE_THEMES.includes(newTheme)) return;
        applyTheme(newTheme);
        setTheme(newTheme);
    };

    const switchAccent = (newAccent) => {
        if (!AVAILABLE_ACCENTS.some((a) => a.id === newAccent)) return;
        applyAccent(newAccent);
        setAccent(newAccent);
    };

    const value = {
        theme,
        availableThemes: AVAILABLE_THEMES,
        switchTheme,
        accent,
        availableAccents: AVAILABLE_ACCENTS,
        switchAccent,
    };

    return (
        <ThemeContext.Provider value={value}>
            {children}
        </ThemeContext.Provider>
    );
};

export default ThemeContext;
