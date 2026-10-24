import RestaurantIcon from "@mui/icons-material/RestaurantMenu";
import { Avatar, ListItem, ListItemAvatar, ListItemButton, ListItemText } from "@mui/material";
import { Link as RouterLink } from "react-router-dom";

import { cuisineStyleNames, formatDistance } from "../../utils/format.js";

// A row of every restaurant list: search, nearby results and "¿Dónde estás?".
export default function RestaurantListItem({ restaurant, to = `/restaurants/${restaurant.id}` }) {
  const details = [cuisineStyleNames(restaurant), restaurant.address];
  if (restaurant.distance_m !== undefined) {
    details.push(formatDistance(restaurant.distance_m));
  }
  return (
    <ListItem disablePadding>
      <ListItemButton component={RouterLink} to={to}>
        <ListItemAvatar>
          <Avatar sx={{ bgcolor: "surface.containerHigh", color: "primary.main" }}>
            <RestaurantIcon aria-hidden="true" />
          </Avatar>
        </ListItemAvatar>
        <ListItemText primary={restaurant.name} secondary={details.filter(Boolean).join(" · ")} />
      </ListItemButton>
    </ListItem>
  );
}
