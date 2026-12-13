import { esES } from "@mui/material/locale";
import { createTheme } from "@mui/material/styles";

// Material Theme Builder tokens of the Entrega 1 Figma file ("Schemes/*"
// variables). This is the only file of the app allowed to contain colors.
const scheme = {
  primary: "#236a4c",
  onPrimary: "#ffffff",
  onPrimaryContainer: "#005236",
  tertiary: "#3d6473",
  error: "#ba1a1a",
  background: "#f5fbf5",
  surface: "#ffffff",
  onSurface: "#171d19",
  onSurfaceVariant: "#404943",
  outlineVariant: "#c0c9c1",
  surfaceContainerHigh: "#e4eae3",
  surfaceContainerHighest: "#dee4de",
  avatar: "#bdbdbd",
  // Light mint of the buttons on the green auth screens.
  primaryContainer: "#cfe9d9",
  errorContainerOnDark: "#ffb4ab",
};

const themeOptions = {
  palette: {
    mode: "light",
    primary: { main: scheme.primary, dark: scheme.onPrimaryContainer, contrastText: scheme.onPrimary },
    secondary: { main: scheme.tertiary, contrastText: scheme.onPrimary },
    error: { main: scheme.error },
    background: { default: scheme.background, paper: scheme.surface },
    text: { primary: scheme.onSurface, secondary: scheme.onSurfaceVariant },
    divider: scheme.outlineVariant,
    // Surfaces of the Figma placeholders and chips, used through
    // `theme.palette.surface.*` instead of hex values in components.
    surface: {
      containerHigh: scheme.surfaceContainerHigh,
      containerHighest: scheme.surfaceContainerHighest,
      avatar: scheme.avatar,
      // Tinted card of the restaurant rating summary.
      primaryContainer: scheme.primaryContainer,
    },
    appBar: { main: scheme.onPrimaryContainer, contrastText: scheme.onPrimary },
  },
  typography: {
    fontFamily: '"Roboto", "Helvetica", "Arial", sans-serif',
    // Material 3 type scale used by the Figma screens.
    h1: { fontSize: 28, lineHeight: "36px", fontWeight: 400 },
    h2: { fontSize: 22, lineHeight: "28px", fontWeight: 400 },
    h3: { fontSize: 16, lineHeight: "24px", fontWeight: 500 },
    subtitle1: { fontSize: 16, lineHeight: "24px", fontWeight: 500 },
    subtitle2: { fontSize: 14, lineHeight: "20px", fontWeight: 500, letterSpacing: 0.1 },
    body1: { fontSize: 16, lineHeight: "24px" },
    body2: { fontSize: 14, lineHeight: "20px" },
    caption: { fontSize: 12, lineHeight: "16px" },
    button: { fontSize: 15, lineHeight: "26px", fontWeight: 500, letterSpacing: 0.46 },
  },
  shape: { borderRadius: 4 },
  components: {
    // The document does not bounce past its edges, so the top and bottom bars
    // never move, as in a native app. Where a browser still shows the canvas
    // behind the page (a Safari tab), it is painted like the bars.
    MuiCssBaseline: {
      styleOverrides: {
        html: { backgroundColor: scheme.onPrimaryContainer, overscrollBehaviorY: "none" },
        body: { overscrollBehaviorY: "none" },
      },
    },
    MuiCard: {
      defaultProps: { elevation: 0 },
      styleOverrides: { root: { borderRadius: 12 } },
    },
    MuiButton: {
      defaultProps: { disableElevation: true },
    },
    MuiTextField: {
      defaultProps: { fullWidth: true },
    },
    // The Figma draws every rating with the brand green, not MUI's amber.
    MuiRating: {
      styleOverrides: { iconFilled: { color: scheme.primary } },
    },
    // Público/Privado is a pill whose selected half is filled, as in the Figma.
    MuiToggleButtonGroup: {
      styleOverrides: { root: { borderRadius: 999 } },
    },
    MuiToggleButton: {
      styleOverrides: {
        root: {
          paddingInline: 16,
          "&:first-of-type": { borderTopLeftRadius: 999, borderBottomLeftRadius: 999 },
          "&:last-of-type": { borderTopRightRadius: 999, borderBottomRightRadius: 999 },
          "&.Mui-selected, &.Mui-selected:hover": {
            backgroundColor: scheme.primary,
            color: scheme.onPrimary,
          },
        },
      },
    },
  },
};

// esES localizes the texts MUI generates itself, such as the accessible
// labels of the Rating stars, which screen readers announce.
const theme = createTheme(themeOptions, esES);

// The welcome, login and registration screens of the Figma sit on the brand
// green with light controls; a dark variant of the same theme gives MUI's
// inputs and buttons the right contrast there without per-component colors.
export const authTheme = createTheme(theme, {
  palette: {
    mode: "dark",
    primary: { main: scheme.primaryContainer, contrastText: scheme.onPrimaryContainer },
    background: { default: scheme.primary, paper: scheme.primary },
    text: { primary: scheme.onPrimary, secondary: scheme.onPrimary },
    error: { main: scheme.errorContainerOnDark },
  },
});

export default theme;
