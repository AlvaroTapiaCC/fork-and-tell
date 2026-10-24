import {
  Alert,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Stack,
} from "@mui/material";

import { PUSH_STATES } from "../../services/pushController.js";

const ENABLEABLE_STATES = [PUSH_STATES.DEFAULT, PUSH_STATES.GRANTED_UNSUBSCRIBED, PUSH_STATES.ERROR];

function severityOf(status) {
  if (status === PUSH_STATES.ACTIVE) {
    return "success";
  }
  if (status === PUSH_STATES.ERROR || status === PUSH_STATES.DENIED) {
    return "warning";
  }
  return "info";
}

// The browser's permission prompt only ever appears as a consequence of the
// "Activar" button in this dialog.
export default function PushDialog({ open, onClose, pushState, onEnable }) {
  const status = pushState?.status;
  const canEnable = ENABLEABLE_STATES.includes(status);
  const isSubscribing = status === PUSH_STATES.SUBSCRIBING;

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>Notificaciones</DialogTitle>
      <DialogContent>
        <DialogContentText sx={{ mb: 2 }}>
          {status === PUSH_STATES.ACTIVE
            ? "Te avisaremos aquí cuando alguien que sigues, o un restaurante que sigues, publique algo público. Al tocar un aviso se abre esa publicación."
            : "Te avisamos cuando alguien a quien sigues, o un restaurante que sigues, publica actividad pública, incluso con la aplicación cerrada."}
        </DialogContentText>
        {pushState ? (
          <Alert severity={severityOf(status)} role="status" aria-live="polite">
            {pushState.message}
          </Alert>
        ) : (
          <Stack direction="row" spacing={1.5} sx={{ alignItems: "center" }} role="status" aria-live="polite">
            <CircularProgress size={20} aria-hidden="true" />
            <DialogContentText>Revisando el estado de las notificaciones…</DialogContentText>
          </Stack>
        )}
        {/* The backend sends notifications but keeps no inbox to list them. */}
        {status === PUSH_STATES.ACTIVE ? (
          <DialogContentText variant="caption" component="p" sx={{ mt: 2 }}>
            Los avisos no se guardan en la app: lo que publican quienes sigues queda siempre en tu feed.
          </DialogContentText>
        ) : null}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cerrar</Button>
        {canEnable || isSubscribing ? (
          <Button variant="contained" onClick={onEnable} disabled={isSubscribing}>
            {isSubscribing ? "Activando…" : "Activar notificaciones"}
          </Button>
        ) : null}
      </DialogActions>
    </Dialog>
  );
}
