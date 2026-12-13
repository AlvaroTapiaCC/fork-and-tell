import CameraAltIcon from "@mui/icons-material/CameraAlt";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import PhotoLibraryIcon from "@mui/icons-material/PhotoLibrary";
import StarIcon from "@mui/icons-material/Star";
import { Avatar, List, ListItem, ListItemAvatar, ListItemButton, ListItemText } from "@mui/material";
import { Link as RouterLink } from "react-router-dom";

import { ACTIVITY_ACTIONS } from "../../utils/activityActions.js";

const ICONS = {
  "check-in": <CheckCircleIcon />,
  dish: <CameraAltIcon />,
  menu: <PhotoLibraryIcon />,
  evaluate: <StarIcon />,
};

// The list of registration actions; `linkFor` decides where each one leads.
export default function ActivityOptionList({ linkFor }) {
  return (
    <List sx={{ bgcolor: "background.paper", borderRadius: 3 }}>
      {ACTIVITY_ACTIONS.map((action) => (
        <ListItem key={action.key} disablePadding>
          <ListItemButton component={RouterLink} to={linkFor(action)}>
            <ListItemAvatar>
              <Avatar sx={{ bgcolor: "surface.containerHigh", color: "text.primary" }}>{ICONS[action.key]}</Avatar>
            </ListItemAvatar>
            <ListItemText primary={action.title} secondary={action.description} />
          </ListItemButton>
        </ListItem>
      ))}
    </List>
  );
}
