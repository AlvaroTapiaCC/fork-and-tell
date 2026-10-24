import ChatBubbleOutlineIcon from "@mui/icons-material/ChatBubbleOutlineOutlined";
import RestaurantIcon from "@mui/icons-material/RestaurantMenu";
import {
  Card,
  CardActionArea,
  CardContent,
  ImageList,
  ImageListItem,
  Link,
  Rating,
  Stack,
  Typography,
} from "@mui/material";
import { Link as RouterLink } from "react-router-dom";

import { activityObject, activityPath, VISIBILITY } from "../../utils/activity.js";
import { formatDateTime, formatHandle, formatRelativeTime } from "../../utils/format.js";
import VisibilityChip from "../common/VisibilityChip.jsx";
import PhotoImage from "../photos/PhotoImage.jsx";

const PHOTO_KIND_LABELS = { dish: "un plato", menu: "el menú", venue: "las instalaciones" };

function activitySentence(type, activity) {
  if (type === "review") {
    return `reseñó ${activity.dish_name}`;
  }
  if (type === "visit") {
    return "hizo check-in";
  }
  if (type === "evaluation") {
    return "evaluó el restaurante";
  }
  const photoCount = activity.photos.length;
  const photoWord = photoCount === 1 ? "una foto" : `${photoCount} fotos`;
  return `publicó ${photoWord} de ${PHOTO_KIND_LABELS[activity.kind] ?? "su visita"}`;
}

function photoAlt(photo, activity) {
  return photo.caption || photo.dish_name || activity.dish_name || `Foto en ${activity.restaurant.name}`;
}

function ActivityPhotos({ type, activity }) {
  const photos = type === "review" ? [activity.photo] : (activity.photos ?? []);
  if (photos.length === 0) {
    return null;
  }
  if (photos.length === 1) {
    return <PhotoImage src={photos[0].content_url} alt={photoAlt(photos[0], activity)} />;
  }
  return (
    <ImageList cols={photos.length === 2 ? 2 : 3} gap={4} sx={{ m: 0 }}>
      {photos.map((photo) => (
        <ImageListItem key={photo.id}>
          <PhotoImage src={photo.content_url} alt={photoAlt(photo, activity)} aspectRatio="1" />
        </ImageListItem>
      ))}
    </ImageList>
  );
}

function ActivityBody({ type, activity }) {
  if (type === "review") {
    return (
      <>
        <Rating value={activity.rating} readOnly size="small" aria-label={`${activity.rating} de 5 estrellas`} />
        <Typography variant="body2">“{activity.text}”</Typography>
      </>
    );
  }
  if (type === "evaluation") {
    const average = activity.ratings.reduce((sum, rating) => sum + rating.rating, 0) / activity.ratings.length;
    return (
      <>
        <Rating value={average} precision={0.5} readOnly size="small" aria-label={`${average.toFixed(1)} de 5`} />
        <Typography variant="body2">“{activity.comment}”</Typography>
      </>
    );
  }
  if (type === "visit") {
    return (
      <Typography variant="body2" color="text.secondary">
        Estuvo ahí el {formatDateTime(activity.occurred_at)}
      </Typography>
    );
  }
  return null;
}

// One card for the four classes of activity, used by the feed, the profile
// and every detail view, as the statement requires.
export default function ActivityCard({ activityItem, linkToDetail = true }) {
  const { type } = activityItem;
  const activity = activityObject(activityItem);
  const author = activity.author;

  const header = (
    <CardContent sx={{ pb: 1 }}>
      <Typography variant="body2">
        <Link component={RouterLink} to={`/users/${author.handle}`} color="inherit" sx={{ fontWeight: 500 }}>
          {formatHandle(author.handle)}
        </Link>{" "}
        {activitySentence(type, activity)}
      </Typography>
      <Stack direction="row" spacing={1} sx={{ alignItems: "center", mt: 0.5 }}>
        <RestaurantIcon fontSize="small" color="primary" aria-hidden="true" />
        <Link
          component={RouterLink}
          to={`/restaurants/${activity.restaurant.id}`}
          variant="subtitle2"
          color="inherit"
          underline="hover"
          sx={{ flexGrow: 1 }}
        >
          {activity.restaurant.name}
        </Link>
        <Typography variant="caption" color="text.secondary" component="time" dateTime={activityItem.published_at}>
          {formatRelativeTime(activityItem.published_at)}
        </Typography>
      </Stack>
    </CardContent>
  );

  const body = (
    <CardContent sx={{ pt: 0 }}>
      <Stack spacing={1}>
        <ActivityPhotos type={type} activity={activity} />
        <ActivityBody type={type} activity={activity} />
        <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between" }}>
          <VisibilityChip visibility={activity.visibility} />
          {/* Only public photos take comments; a review is discussed on its photo. */}
          {(type === "review" || type === "photo") && activity.visibility === VISIBILITY.PUBLIC ? (
            <ChatBubbleOutlineIcon fontSize="small" color="action" titleAccess="Admite comentarios" />
          ) : null}
        </Stack>
      </Stack>
    </CardContent>
  );

  // The header holds links of its own (author, restaurant), so only the body
  // opens the detail: an anchor cannot contain another anchor.
  return (
    <Card component="article">
      {header}
      {linkToDetail ? (
        <CardActionArea component={RouterLink} to={activityPath(type, activity)} aria-label="Ver el detalle">
          {body}
        </CardActionArea>
      ) : (
        body
      )}
    </Card>
  );
}
