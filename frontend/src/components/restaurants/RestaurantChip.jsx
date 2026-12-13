import RestaurantIcon from "@mui/icons-material/RestaurantMenu";
import { Chip, Skeleton } from "@mui/material";

// Which restaurant a form is registering activity in.
export default function RestaurantChip({ restaurant }) {
  if (!restaurant) {
    return <Skeleton variant="rounded" width={180} height={32} />;
  }
  return (
    <Chip
      icon={<RestaurantIcon />}
      label={restaurant.name}
      sx={{ alignSelf: "flex-start", bgcolor: "surface.containerHigh", fontWeight: 500 }}
    />
  );
}
