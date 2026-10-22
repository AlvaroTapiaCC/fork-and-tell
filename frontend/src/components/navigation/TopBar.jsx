import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import NotificationsActiveIcon from "@mui/icons-material/NotificationsActive";
import NotificationsNoneIcon from "@mui/icons-material/NotificationsNone";
import { AppBar, IconButton, Toolbar, Typography } from "@mui/material";
import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { usePush } from "../../hooks/usePush.js";
import { PUSH_STATES } from "../../services/pushController.js";
import PushDialog from "./PushDialog.jsx";

// Header of every screen, as in the Figma: back arrow, centered title and the
// bell, which here opens the Web Push settings (the backend has no inbox).
export default function TopBar({ title, showBack = false }) {
  const navigate = useNavigate();
  const [isPushDialogOpen, setIsPushDialogOpen] = useState(false);
  const { pushState, enablePush } = usePush();
  const isPushActive = pushState?.status === PUSH_STATES.ACTIVE;

  return (
    <AppBar position="sticky" elevation={0} sx={{ bgcolor: "appBar.main", color: "appBar.contrastText" }}>
      <Toolbar>
        {showBack ? (
          <IconButton edge="start" color="inherit" aria-label="Volver" onClick={() => navigate(-1)}>
            <ArrowBackIcon />
          </IconButton>
        ) : null}
        <Typography
          variant="h2"
          component="h1"
          noWrap
          sx={{ flexGrow: 1, textAlign: "center", px: showBack ? 0 : 6 }}
        >
          {title}
        </Typography>
        <IconButton
          edge="end"
          color="inherit"
          aria-label={isPushActive ? "Notificaciones activas" : "Configurar notificaciones"}
          onClick={() => setIsPushDialogOpen(true)}
        >
          {isPushActive ? <NotificationsActiveIcon /> : <NotificationsNoneIcon />}
        </IconButton>
      </Toolbar>
      <PushDialog
        open={isPushDialogOpen}
        onClose={() => setIsPushDialogOpen(false)}
        pushState={pushState}
        onEnable={enablePush}
      />
    </AppBar>
  );
}
