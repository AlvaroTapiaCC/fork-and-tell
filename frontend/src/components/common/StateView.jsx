import CloudOffIcon from "@mui/icons-material/CloudOff";
import ErrorOutlineIcon from "@mui/icons-material/ErrorOutlineOutlined";
import { Avatar, Box, Button, CircularProgress, Stack, Typography } from "@mui/material";

import { errorMessage } from "../../utils/format.js";

// The four states every view that loads data must distinguish: loading,
// content (rendered by the caller), empty and error.

export function LoadingState({ label = "Cargando…" }) {
  return (
    <Stack alignItems="center" spacing={2} sx={{ py: 6 }} role="status" aria-live="polite">
      <CircularProgress aria-hidden="true" />
      <Typography variant="body2" color="text.secondary">
        {label}
      </Typography>
    </Stack>
  );
}

export function EmptyState({ icon, title, description, action }) {
  return (
    <Stack
      alignItems="center"
      spacing={1.5}
      sx={{ py: 5, px: 2, textAlign: "center", bgcolor: "background.paper", borderRadius: 3 }}
      role="status"
    >
      {icon ? (
        <Avatar sx={{ width: 72, height: 72, bgcolor: "surface.containerHighest", color: "text.secondary" }}>
          {icon}
        </Avatar>
      ) : null}
      <Typography variant="subtitle1" component="p">
        {title}
      </Typography>
      {description ? (
        <Typography variant="body2" color="text.secondary">
          {description}
        </Typography>
      ) : null}
      {action ? <Box sx={{ width: "100%", pt: 1 }}>{action}</Box> : null}
    </Stack>
  );
}

export function ErrorState({ error, onRetry, fallback }) {
  const isNetworkError = error?.kind === "network";
  return (
    <Stack alignItems="center" spacing={1.5} sx={{ py: 5, px: 2, textAlign: "center" }} role="alert">
      {isNetworkError ? (
        <CloudOffIcon color="action" fontSize="large" />
      ) : (
        <ErrorOutlineIcon color="error" fontSize="large" />
      )}
      <Typography variant="subtitle1" component="p">
        {isNetworkError ? "Sin conexión" : "No pudimos cargar esto"}
      </Typography>
      <Typography variant="body2" color="text.secondary">
        {errorMessage(error, fallback)}
      </Typography>
      {onRetry ? (
        <Button variant="outlined" onClick={onRetry}>
          Reintentar
        </Button>
      ) : null}
    </Stack>
  );
}
