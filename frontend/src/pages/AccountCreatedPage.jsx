import { Box } from "@mui/material";

import AuthLayout from "../components/common/AuthLayout.jsx";
import PublishedState from "../components/common/PublishedState.jsx";

// "¡Cuenta creada!" screen of the Figma, on the green of the access screens.
// Registration already opened the session, so it only leads into the app.
export default function AccountCreatedPage() {
  return (
    <AuthLayout showHeader={false}>
      <Box sx={{ minHeight: "70dvh", display: "flex", alignItems: "center" }}>
        <PublishedState
          title="¡Cuenta creada!"
          description="Ya puedes empezar a descubrir restaurantes y compartir tus experiencias gastronómicas."
          primaryAction={{ to: "/", label: "Empezar a explorar" }}
        />
      </Box>
    </AuthLayout>
  );
}
