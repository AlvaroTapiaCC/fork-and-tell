import { Box, Typography } from "@mui/material";
import { useParams } from "react-router-dom";

import ActivityOptionList from "../components/activity/ActivityOptionList.jsx";
import { ErrorState, LoadingState } from "../components/common/StateView.jsx";
import TopBar from "../components/navigation/TopBar.jsx";
import { REQUEST_STATUS, useApiRequest } from "../hooks/useApiRequest.js";
import { api } from "../services/apiClient.js";

// Reached from a restaurant's page: the place is known, only the action is chosen.
export default function NewActivityPage() {
  const { restaurantId } = useParams();
  const restaurant = useApiRequest((signal) => api.restaurants.detail(restaurantId, { signal }), [restaurantId]);

  let content;
  if (restaurant.status === REQUEST_STATUS.LOADING) {
    content = <LoadingState />;
  } else if (restaurant.status === REQUEST_STATUS.ERROR) {
    content = <ErrorState error={restaurant.error} onRetry={restaurant.reload} />;
  } else {
    content = (
      <>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
          En {restaurant.data.name}
        </Typography>
        <ActivityOptionList linkFor={(action) => action.path(restaurantId)} />
      </>
    );
  }

  return (
    <>
      <TopBar title="Nueva actividad" showBack />
      <Box sx={{ p: 2 }}>{content}</Box>
    </>
  );
}
