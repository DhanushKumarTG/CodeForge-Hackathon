import { alpha, createTheme, type Theme } from "@mui/material/styles";
import { FONT_MONO, FONT_SANS, RADIUS, TOKENS, schemeOf, type ThemeId } from "./tokens";

declare module "@mui/material/styles" {
  interface Palette {
    surface: string;
    elevated: string;
    accent: string;
    violet: string;
    orange: string;
    pink: string;
    blue: string;
    ai: string;
    aiText: string;
    human: string;
    humanText: string;
  }
  interface PaletteOptions {
    surface?: string;
    elevated?: string;
    accent?: string;
    violet?: string;
    orange?: string;
    pink?: string;
    blue?: string;
    ai?: string;
    aiText?: string;
    human?: string;
    humanText?: string;
  }
}

export function createAppTheme(id: ThemeId): Theme {
  const t = TOKENS[id];
  const mode = schemeOf(id);
  return createTheme({
    cssVariables: false,
    palette: {
      mode,
      primary: { main: t.primary, contrastText: t.onPrimary },
      secondary: { main: t.violet, contrastText: "#ffffff" },
      error: { main: t.error },
      warning: { main: t.warning },
      success: { main: t.success },
      info: { main: t.blue },
      background: { default: t.background, paper: t.surface },
      text: { primary: t.foreground, secondary: t.muted },
      divider: t.border,
      surface: t.surface,
      elevated: t.elevated,
      accent: t.primaryText,
      violet: t.violet,
      orange: t.orange,
      pink: t.pink,
      blue: t.blue,
      ai: t.ai,
      aiText: t.aiText,
      human: t.human,
      humanText: t.humanText,
    },
    shape: { borderRadius: RADIUS },
    typography: {
      fontFamily: FONT_SANS,
      h1: { fontSize: "2.25rem", fontWeight: 650, letterSpacing: "-0.02em" },
      h2: { fontSize: "1.75rem", fontWeight: 650, letterSpacing: "-0.02em" },
      h3: { fontSize: "1.375rem", fontWeight: 650, letterSpacing: "-0.01em" },
      h4: { fontSize: "1.125rem", fontWeight: 600 },
      h5: { fontSize: "1rem", fontWeight: 600 },
      h6: { fontSize: "0.875rem", fontWeight: 600 },
      subtitle1: { fontSize: "0.9375rem", fontWeight: 500 },
      subtitle2: { fontSize: "0.8125rem", fontWeight: 600, letterSpacing: "0.02em" },
      body1: { fontSize: "0.9375rem", lineHeight: 1.55 },
      body2: { fontSize: "0.8125rem", lineHeight: 1.5 },
      caption: { fontSize: "0.75rem", color: t.muted },
      overline: { fontSize: "0.6875rem", fontWeight: 600, letterSpacing: "0.1em" },
      button: { textTransform: "none", fontWeight: 600, letterSpacing: 0 },
    },
    components: {
      MuiCssBaseline: {
        styleOverrides: { code: { fontFamily: FONT_MONO } },
      },
      MuiButton: {
        defaultProps: { disableElevation: true },
        styleOverrides: {
          root: { borderRadius: RADIUS, paddingInline: 16, minHeight: 38 },
          sizeLarge: { minHeight: 46, paddingInline: 22, fontSize: "0.9375rem" },
          sizeSmall: { minHeight: 30, paddingInline: 12 },
          containedPrimary: { "&:hover": { backgroundColor: alpha(t.primary, 0.88) } },
          outlined: {
            borderColor: t.border,
            color: t.foreground,
            "&:hover": { borderColor: t.muted, backgroundColor: alpha(t.foreground, 0.04) },
          },
          text: { color: t.foreground },
        },
      },
      MuiIconButton: { styleOverrides: { root: { borderRadius: RADIUS } } },
      MuiPaper: {
        defaultProps: { elevation: 0 },
        styleOverrides: { root: { backgroundImage: "none" }, outlined: { borderColor: t.border } },
      },
      MuiCard: {
        defaultProps: { variant: "outlined" },
        styleOverrides: {
          root: { backgroundColor: t.surface, borderColor: t.border, borderRadius: RADIUS + 2 },
        },
      },
      MuiCardHeader: { styleOverrides: { title: { fontSize: "0.9375rem", fontWeight: 600 } } },
      MuiTextField: { defaultProps: { size: "small", variant: "outlined", fullWidth: true } },
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            backgroundColor: t.elevated,
            borderRadius: RADIUS,
            "& fieldset": { borderColor: t.border },
            "&:hover fieldset": { borderColor: t.muted },
            "&.Mui-focused fieldset": { borderColor: t.primaryText, borderWidth: 1 },
          },
        },
      },
      MuiInputLabel: { styleOverrides: { root: { "&.Mui-focused": { color: t.primaryText } } } },
      MuiFormHelperText: { styleOverrides: { root: { marginInline: 2 } } },
      MuiSelect: { defaultProps: { size: "small" } },
      MuiChip: {
        styleOverrides: {
          root: { borderRadius: RADIUS, fontWeight: 500, height: 26 },
          outlined: { borderColor: t.border },
          sizeSmall: { height: 22, fontSize: "0.72rem" },
        },
      },
      MuiTableCell: {
        styleOverrides: {
          root: { borderBottomColor: t.border, padding: "12px 16px" },
          head: {
            color: t.muted,
            fontSize: "0.72rem",
            fontWeight: 600,
            textTransform: "uppercase",
            letterSpacing: "0.08em",
            backgroundColor: "transparent",
          },
        },
      },
      MuiTableRow: { styleOverrides: { root: { "&:last-child td": { borderBottom: 0 } } } },
      MuiTabs: { styleOverrides: { indicator: { height: 2, backgroundColor: t.primaryText } } },
      MuiTab: {
        styleOverrides: {
          root: {
            textTransform: "none",
            fontWeight: 600,
            minHeight: 44,
            "&.Mui-selected": { color: t.foreground },
          },
        },
      },
      MuiDialog: {
        styleOverrides: {
          paper: {
            backgroundColor: t.surface,
            borderRadius: RADIUS + 4,
            border: `1px solid ${t.border}`,
          },
        },
      },
      MuiDialogTitle: { styleOverrides: { root: { fontSize: "1.125rem", fontWeight: 650 } } },
      MuiDrawer: {
        styleOverrides: {
          paper: { backgroundColor: t.background, borderColor: t.border, backgroundImage: "none" },
        },
      },
      MuiAppBar: {
        defaultProps: { elevation: 0, color: "transparent" },
        styleOverrides: {
          root: {
            backgroundColor: alpha(t.background, 0.82),
            backdropFilter: "blur(10px)",
            borderBottom: `1px solid ${t.border}`,
            color: t.foreground,
          },
        },
      },
      MuiTooltip: {
        styleOverrides: {
          tooltip: {
            backgroundColor: t.elevated,
            color: t.foreground,
            border: `1px solid ${t.border}`,
            fontSize: "0.75rem",
          },
        },
      },
      MuiMenu: {
        styleOverrides: { paper: { backgroundColor: t.elevated, border: `1px solid ${t.border}` } },
      },
      MuiListItemButton: { styleOverrides: { root: { borderRadius: RADIUS } } },
      MuiAlert: { styleOverrides: { root: { borderRadius: RADIUS, alignItems: "center" } } },
      MuiLinearProgress: {
        styleOverrides: {
          root: { borderRadius: 99, height: 6, backgroundColor: alpha(t.foreground, 0.1) },
          bar: { borderRadius: 99 },
        },
      },
      MuiSwitch: {
        styleOverrides: {
          root: { "& .MuiSwitch-switchBase.Mui-checked + .MuiSwitch-track": { opacity: 1 } },
        },
      },
      MuiAvatar: { styleOverrides: { root: { fontWeight: 600, fontSize: "0.8125rem" } } },
      MuiSkeleton: { defaultProps: { animation: "wave" } },
    },
  });
}
