import CameraAltIcon from "@mui/icons-material/CameraAlt";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import PhotoLibraryIcon from "@mui/icons-material/PhotoLibrary";
import StarIcon from "@mui/icons-material/Star";
import {
  Avatar,
  Box,
  List,
  ListItem,
  ListItemAvatar,
  ListItemButton,
  ListItemText,
  Typography,
} from "@mui/material";
import { Link as RouterLink, useParams } from "react-router-dom";

import { ErrorState, LoadingState } from "../components/common/StateView.jsx";
import TopBar from "../components/navigation/TopBar.jsx";
import { REQUEST_STATUS, useApiRequest } from "../hooks/useApiRequest.js";
import { api } from "../services/apiClient.js";

function activityOptions(restaurantId) {
  return [
    {
      to: `/restaurants/${restaurantId}/check-in`,
      icon: <CheckCircleIcon />,
      title: "Hacer check-in",
      description: "Registra tu visita a este restaurante",
    },
    {
      to: `/restaurants/${restaurantId}/photos/new?kind=dish`,
      icon: <CameraAltIcon />,
      title: "Publicar foto de un plato",
      description: "Sube una foto y opcionalmente reséñala",
    },
    {
      to: `/restaurants/${restaurantId}/photos/new?kind=menu`,
      icon: <PhotoLibraryIcon />,
      title: "Publicar fotos del menú o instalaciones",
      description: "Muestra la oferta o los espacios",
    },
    {
      to: `/restaurants/${restaurantId}/evaluate`,
      icon: <StarIcon />,
      title: "Evaluar el restaurante",
      description: "Califica comida, servicio, ambiente y precio",
    },
  ];
}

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
        <List sx={{ bgcolor: "background.paper", borderRadius: 3 }}>
          {activityOptions(restaurantId).map((option) => (
            <ListItem key={option.to} disablePadding>
              <ListItemButton component={RouterLink} to={option.to}>
                <ListItemAvatar>
                  <Avatar sx={{ bgcolor: "surface.containerHigh", color: "text.primary" }}>{option.icon}</Avatar>
                </ListItemAvatar>
                <ListItemText primary={option.title} secondary={option.description} />
              </ListItemButton>
            </ListItem>
          ))}
        </List>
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
