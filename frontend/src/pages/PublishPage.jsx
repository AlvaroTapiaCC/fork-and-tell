import { Box, Typography } from "@mui/material";

import ActivityOptionList from "../components/activity/ActivityOptionList.jsx";
import TopBar from "../components/navigation/TopBar.jsx";

// First step of the "+" button: what to register. The restaurant is asked
// next, in "¿Dónde estás?".
export default function PublishPage() {
  return (
    <>
      <TopBar title="Nueva actividad" showBack />
      <Box sx={{ p: 2 }}>
        <Typography variant="subtitle1" component="h2">
          ¿Qué quieres registrar?
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Elige una opción y luego el restaurante donde ocurrió. En cada caso decides si es público o privado.
        </Typography>
        <ActivityOptionList linkFor={(action) => `/publish/${action.key}`} />
      </Box>
    </>
  );
}
