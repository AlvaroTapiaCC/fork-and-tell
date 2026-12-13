import LockIcon from "@mui/icons-material/Lock";
import PublicIcon from "@mui/icons-material/Public";
import { FormControl, FormHelperText, FormLabel, ToggleButton, ToggleButtonGroup } from "@mui/material";
import { useId } from "react";

import { VISIBILITY } from "../../utils/activity.js";

const VISIBILITY_HELP = {
  [VISIBILITY.PUBLIC]:
    "Cualquier persona podrá verlo en tu perfil, en la ficha del restaurante y en el feed de quienes te siguen, y se les notificará.",
  [VISIBILITY.PRIVATE]: "Solo tú podrás verlo, en tu perfil. No aparece en feeds ni notifica a nadie.",
};

// The backend never assumes a visibility, so every form that registers
// activity shows this choice with its effect spelled out.
export default function VisibilitySelect({ value, onChange, disabled = false, privateOnlyReason }) {
  const labelId = useId();
  const helpId = useId();
  return (
    <FormControl component="fieldset" disabled={disabled}>
      <FormLabel id={labelId} component="legend" sx={{ typography: "subtitle2", mb: 1 }}>
        Visibilidad
      </FormLabel>
      <ToggleButtonGroup
        exclusive
        size="small"
        color="primary"
        value={value}
        onChange={(_event, newValue) => {
          if (newValue) {
            onChange(newValue);
          }
        }}
        aria-labelledby={labelId}
        aria-describedby={helpId}
      >
        <ToggleButton value={VISIBILITY.PUBLIC} disabled={disabled || Boolean(privateOnlyReason)}>
          <PublicIcon fontSize="small" sx={{ mr: 0.5 }} />
          Público
        </ToggleButton>
        <ToggleButton value={VISIBILITY.PRIVATE} disabled={disabled}>
          <LockIcon fontSize="small" sx={{ mr: 0.5 }} />
          Privado
        </ToggleButton>
      </ToggleButtonGroup>
      <FormHelperText id={helpId} sx={{ mx: 0 }}>
        {privateOnlyReason ?? VISIBILITY_HELP[value]}
      </FormHelperText>
    </FormControl>
  );
}
