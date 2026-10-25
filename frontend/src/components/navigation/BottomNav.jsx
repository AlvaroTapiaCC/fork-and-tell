import HomeIcon from "@mui/icons-material/Home";
import MapIcon from "@mui/icons-material/Map";
import PersonIcon from "@mui/icons-material/Person";
import SearchIcon from "@mui/icons-material/Search";
import { BottomNavigation, BottomNavigationAction, Paper } from "@mui/material";
import { useLocation, useNavigate } from "react-router-dom";

import { useSession } from "../../contexts/SessionContext.jsx";
import { REFRESH_FEED_EVENT } from "../../utils/events.js";

function sectionOf(pathname, ownProfilePath) {
  if (pathname.startsWith("/search")) {
    return "/search";
  }
  if (pathname.startsWith("/map") || pathname.startsWith("/nearby")) {
    return "/map";
  }
  if (pathname === ownProfilePath) {
    return ownProfilePath;
  }
  return pathname === "/" ? "/" : null;
}

const navigationActionSx = {
  color: "appBar.contrastText",
  opacity: 0.8,
  "&.Mui-selected": { color: "appBar.contrastText", opacity: 1 },
  "&.Mui-selected .MuiSvgIcon-root": { bgcolor: "primary.main", borderRadius: 4, px: 2, width: 56 },
};

export default function BottomNav() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { user } = useSession();
  const ownProfilePath = user ? `/users/${user.handle}` : "/profile";

  return (
    <Paper
      component="nav"
      aria-label="Navegación principal"
      elevation={0}
      // The iPhone home indicator sits below; the bar's green fills that strip.
      sx={{ position: "sticky", bottom: 0, bgcolor: "appBar.main", pb: "env(safe-area-inset-bottom)" }}
    >
      <BottomNavigation
        showLabels
        value={sectionOf(pathname, ownProfilePath)}
        onChange={(_event, path) => {
          // Tapping "Feed" while on the feed refreshes it instead.
          if (path === "/" && pathname === "/") {
            window.dispatchEvent(new Event(REFRESH_FEED_EVENT));
            return;
          }
          navigate(path);
        }}
        sx={{ bgcolor: "appBar.main", height: 72 }}
      >
        <BottomNavigationAction label="Feed" value="/" icon={<HomeIcon />} sx={navigationActionSx} />
        <BottomNavigationAction label="Buscar" value="/search" icon={<SearchIcon />} sx={navigationActionSx} />
        <BottomNavigationAction label="Mapa" value="/map" icon={<MapIcon />} sx={navigationActionSx} />
        <BottomNavigationAction
          label="Perfil"
          value={ownProfilePath}
          icon={<PersonIcon />}
          sx={navigationActionSx}
        />
      </BottomNavigation>
    </Paper>
  );
}
