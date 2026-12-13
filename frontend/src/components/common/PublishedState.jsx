import CheckIcon from "@mui/icons-material/Check";
import { Avatar, Button, Stack, Typography } from "@mui/material";
import { Link as RouterLink } from "react-router-dom";

// "¡Publicado!" screen of the Figma, shown after any activity is registered.
export default function PublishedState({ title = "¡Publicado!", description, primaryAction, secondaryAction }) {
  return (
    <Stack spacing={2} sx={{ alignItems: "center", py: 8, px: 2, textAlign: "center" }} role="status" aria-live="polite">
      {/* On the green access screens (dark theme) the circle takes the mint of
          their buttons, as in the Figma; elsewhere a light surface. */}
      <Avatar
        sx={{
          width: 72,
          height: 72,
          bgcolor: (theme) => (theme.palette.mode === "dark" ? theme.palette.primary.main : theme.palette.surface.containerHigh),
          color: (theme) => (theme.palette.mode === "dark" ? theme.palette.primary.contrastText : theme.palette.primary.main),
        }}
      >
        <CheckIcon fontSize="large" />
      </Avatar>
      <Typography variant="h3" component="h2">
        {title}
      </Typography>
      <Typography variant="body2" color="text.secondary">
        {description}
      </Typography>
      <Button variant="contained" fullWidth component={RouterLink} to={primaryAction.to}>
        {primaryAction.label}
      </Button>
      {secondaryAction ? (
        <Button fullWidth component={RouterLink} to={secondaryAction.to}>
          {secondaryAction.label}
        </Button>
      ) : null}
    </Stack>
  );
}
