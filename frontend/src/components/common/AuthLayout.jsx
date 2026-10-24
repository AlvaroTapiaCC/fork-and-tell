import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import { AppBar, Box, CssBaseline, IconButton, Toolbar, Typography } from "@mui/material";
import { ThemeProvider } from "@mui/material/styles";
import { useNavigate } from "react-router-dom";

import { authTheme } from "../../theme/theme.js";

// Green layout of the welcome, login and registration screens of the Figma.
export default function AuthLayout({ title, showHeader = true, children }) {
  const navigate = useNavigate();
  return (
    <ThemeProvider theme={authTheme}>
      <CssBaseline />
      <Box
        sx={{
          flexGrow: 1,
          bgcolor: "background.default",
          color: "text.primary",
          // Without a header, the green page itself sits under the iPhone status bar.
          pt: showHeader ? 0 : "env(safe-area-inset-top)",
        }}
      >
        {showHeader ? (
          // Fixed at the top while the keyboard scrolls the form, so in a
          // Safari tab the status bar (painted with theme-color) always sits
          // on the same green as this bar.
          <AppBar
            position="sticky"
            elevation={0}
            sx={{ bgcolor: "appBar.main", color: "appBar.contrastText", pt: "env(safe-area-inset-top)" }}
          >
            <Toolbar>
              <IconButton edge="start" color="inherit" aria-label="Volver" onClick={() => navigate("/welcome")}>
                <ArrowBackIcon />
              </IconButton>
              <Typography variant="h2" component="p" sx={{ flexGrow: 1, textAlign: "center", pr: 5 }}>
                Fork &amp; Tell
              </Typography>
            </Toolbar>
          </AppBar>
        ) : null}
        <Box sx={{ px: 3, py: 4 }}>
          {title ? (
            <Typography variant="h3" component="h1" sx={{ mb: 1 }}>
              {title}
            </Typography>
          ) : null}
          {children}
        </Box>
      </Box>
    </ThemeProvider>
  );
}
