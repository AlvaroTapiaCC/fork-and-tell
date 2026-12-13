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
// `backTo` replaces the history step, for screens shown after a form was sent:
// going "back" must not reopen a form that was already submitted.
export default function TopBar({ title, showBack = false, backTo }) {
  const navigate = useNavigate();
  const [isPushDialogOpen, setIsPushDialogOpen] = useState(false);
  const { pushState, enablePush } = usePush();
  const isPushActive = pushState?.status === PUSH_STATES.ACTIVE;

  function goBack() {
    if (backTo) {
      navigate(backTo, { replace: true });
    } else {
      navigate(-1);
    }
  }

  return (
    <AppBar
      position="sticky"
      elevation={0}
      // On an installed iPhone app the bar extends under the status bar.
      sx={{ bgcolor: "appBar.main", color: "appBar.contrastText", pt: "env(safe-area-inset-top)" }}
    >
      <Toolbar sx={{ position: "relative" }}>
        {showBack ? (
          <IconButton edge="start" color="inherit" aria-label="Volver" onClick={goBack}>
            <ArrowBackIcon />
          </IconButton>
        ) : null}
        {/* Centered on the whole bar, not on the space between the icons. */}
        <Typography
          variant="h2"
          component="h1"
          noWrap
          sx={{ position: "absolute", left: 0, right: 0, px: 7, textAlign: "center", pointerEvents: "none" }}
        >
          {title}
        </Typography>
        <IconButton
          edge="end"
          color="inherit"
          aria-label={isPushActive ? "Notificaciones activas" : "Configurar notificaciones"}
          onClick={() => setIsPushDialogOpen(true)}
          sx={{ ml: "auto" }}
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
