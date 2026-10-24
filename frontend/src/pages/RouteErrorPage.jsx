import ErrorOutlineIcon from "@mui/icons-material/ErrorOutlineOutlined";
import { Box, Button } from "@mui/material";
import { useEffect } from "react";
import { useRouteError } from "react-router-dom";

import { EmptyState } from "../components/common/StateView.jsx";

// Shown instead of React Router's developer screen when a view throws while
// rendering. A full reload (not a router link) gives the app a clean start.
export default function RouteErrorPage() {
  const error = useRouteError();

  useEffect(() => {
    console.error("Unexpected error rendering a view", error);
  }, [error]);

  return (
    <Box sx={{ p: 2, minHeight: "100dvh", bgcolor: "background.default" }} role="alert">
      <EmptyState
        icon={<ErrorOutlineIcon fontSize="large" />}
        title="Algo salió mal"
        description="Esta pantalla tuvo un problema inesperado. Vuelve al inicio e inténtalo de nuevo."
        action={
          <Button variant="contained" fullWidth href="/">
            Volver al inicio
          </Button>
        }
      />
    </Box>
  );
}
