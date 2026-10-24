import { Alert, Box, Button, Snackbar } from "@mui/material";
import { Outlet } from "react-router-dom";

import { useOnlineStatus } from "../hooks/useOnlineStatus.js";
import { useServiceWorker } from "../hooks/useServiceWorker.js";

// Wraps every route, authenticated or not, so the service worker and the
// connectivity indicator are present from the very first screen.
export default function RootLayout() {
  const isOnline = useOnlineStatus();
  const { isUpdateReady, applyUpdate } = useServiceWorker();

  return (
    <Box
      sx={{
        minHeight: "100dvh",
        display: "flex",
        flexDirection: "column",
        maxWidth: 600,
        mx: "auto",
        bgcolor: "background.default",
      }}
    >
      <Box role="status" aria-live="polite">
        {isOnline ? null : (
          <Alert severity="warning" square sx={{ pt: "calc(6px + env(safe-area-inset-top))" }}>
            Sin conexión: puedes consultar lo guardado, pero no publicar.
          </Alert>
        )}
      </Box>
      <Box component="main" sx={{ flexGrow: 1, display: "flex", flexDirection: "column" }}>
        <Outlet />
      </Box>
      <Snackbar open={isUpdateReady} anchorOrigin={{ vertical: "bottom", horizontal: "center" }} sx={{ mb: 10 }}>
        <Alert
          severity="info"
          action={
            <Button color="inherit" size="small" onClick={applyUpdate}>
              Actualizar
            </Button>
          }
        >
          Hay una nueva versión de la aplicación.
        </Alert>
      </Snackbar>
    </Box>
  );
}
