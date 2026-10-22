import SearchOffIcon from "@mui/icons-material/SearchOff";
import { Box, Button } from "@mui/material";
import { Link as RouterLink } from "react-router-dom";

import { EmptyState } from "../components/common/StateView.jsx";
import TopBar from "../components/navigation/TopBar.jsx";

export default function NotFoundPage() {
  return (
    <>
      <TopBar title="Fork & Tell" showBack />
      <Box sx={{ p: 2 }}>
        <EmptyState
          icon={<SearchOffIcon fontSize="large" />}
          title="Esta página no existe"
          description="Revisa la dirección o vuelve al inicio."
          action={
            <Button variant="contained" fullWidth component={RouterLink} to="/">
              Ir al feed
            </Button>
          }
        />
      </Box>
    </>
  );
}
