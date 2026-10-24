import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import RestaurantIcon from "@mui/icons-material/RestaurantMenu";
import { Button, Stack, Typography } from "@mui/material";
import { Link as RouterLink } from "react-router-dom";

import AuthLayout from "../components/common/AuthLayout.jsx";

export default function WelcomePage() {
  return (
    <AuthLayout showHeader={false}>
      <Stack spacing={2} sx={{ alignItems: "center", justifyContent: "center", minHeight: "70dvh", textAlign: "center" }}>
        <RestaurantIcon sx={{ fontSize: 40 }} aria-hidden="true" />
        <Typography variant="h1">Fork &amp; Tell</Typography>
        <Typography variant="subtitle2" component="p">
          Descubre, registra y comparte tus experiencias gastronómicas.
        </Typography>
        <Stack spacing={1.5} sx={{ pt: 2, width: 200 }}>
          <Button variant="contained" component={RouterLink} to="/login" endIcon={<ChevronRightIcon />}>
            Iniciar sesión
          </Button>
          <Button variant="outlined" component={RouterLink} to="/register" endIcon={<ChevronRightIcon />}>
            Crear cuenta
          </Button>
        </Stack>
      </Stack>
    </AuthLayout>
  );
}
