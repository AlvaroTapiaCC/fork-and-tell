import { Box } from "@mui/material";
import { Outlet } from "react-router-dom";

import BottomNav from "./BottomNav.jsx";

// Layout of every authenticated screen: the page (with its own TopBar) and
// the global bottom navigation.
export default function AppShell() {
  return (
    <>
      <Box sx={{ flexGrow: 1, display: "flex", flexDirection: "column" }}>
        <Outlet />
      </Box>
      <BottomNav />
    </>
  );
}
