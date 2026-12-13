import AddIcon from "@mui/icons-material/Add";
import PlaceIcon from "@mui/icons-material/Place";
import { Box, Card, CardContent, Chip, Divider, Fab, Skeleton, Stack, Typography } from "@mui/material";
import { useCallback } from "react";
import { Link as RouterLink, useParams } from "react-router-dom";

import ActivityList from "../components/activity/ActivityList.jsx";
import FollowButton from "../components/common/FollowButton.jsx";
import { ErrorState, LoadingState } from "../components/common/StateView.jsx";
import TopBar from "../components/navigation/TopBar.jsx";
import PhotoGallery from "../components/photos/PhotoGallery.jsx";
import PhotoImage from "../components/photos/PhotoImage.jsx";
import KnownVisitors from "../components/restaurants/KnownVisitors.jsx";
import RatingSummary from "../components/restaurants/RatingSummary.jsx";
import { REQUEST_STATUS, useApiRequest } from "../hooks/useApiRequest.js";
import { useCursorList } from "../hooks/useCursorList.js";
import { useRatingCriteria } from "../hooks/useRatingCriteria.js";
import { api } from "../services/apiClient.js";
import { PHOTO_KINDS, toActivityItem, VISIBILITY } from "../utils/activity.js";
import { formatCount } from "../utils/format.js";

function Section({ title, children }) {
  return (
    <Stack component="section" spacing={1.5}>
      <Typography variant="subtitle1" component="h2">
        {title}
      </Typography>
      {children}
    </Stack>
  );
}

function RestaurantHeader({ restaurant, onFollowingChange }) {
  return (
    <Stack spacing={1}>
      <Stack direction="row" spacing={2} sx={{ alignItems: "flex-start" }}>
        <Box sx={{ flexGrow: 1 }}>
          <Typography variant="h2" component="h1">
            {restaurant.name}
          </Typography>
          <Stack direction="row" spacing={0.5} sx={{ alignItems: "center", color: "text.secondary" }}>
            <PlaceIcon fontSize="small" aria-hidden="true" />
            <Typography variant="body2">{restaurant.address}</Typography>
          </Stack>
        </Box>
        <FollowButton
          isFollowing={restaurant.viewer.following}
          label={restaurant.name}
          onFollow={() => api.restaurants.follow(restaurant.id)}
          onUnfollow={() => api.restaurants.unfollow(restaurant.id)}
          onChange={onFollowingChange}
        />
      </Stack>
      <Stack direction="row" sx={{ flexWrap: "wrap", gap: 1 }}>
        {restaurant.cuisine_styles.map((style) => (
          <Chip key={style.slug} label={style.name} size="small" sx={{ bgcolor: "surface.containerHigh" }} />
        ))}
      </Stack>
      <Typography variant="caption" color="text.secondary">
        {formatCount(restaurant.counters.visits, "visita", "visitas")} ·{" "}
        {formatCount(restaurant.counters.photos, "foto", "fotos")} ·{" "}
        {formatCount(restaurant.counters.followers, "seguidor", "seguidores")}
      </Typography>
    </Stack>
  );
}

function RecentEvaluations({ restaurantId }) {
  const fetchPage = useCallback(
    ({ cursor, signal }) =>
      api.restaurants.evaluations(restaurantId, { cursor }, { signal }).then((page) => ({
        ...page,
        items: page.items.map((evaluation) => toActivityItem("evaluation", evaluation)),
      })),
    [restaurantId],
  );
  const evaluations = useCursorList(fetchPage, [restaurantId]);
  return (
    <ActivityList
      list={evaluations}
      loadingLabel="Cargando evaluaciones…"
      emptyState={
        <Typography variant="body2" color="text.secondary">
          Aún nadie ha evaluado este restaurante. ¡Sé el primero!
        </Typography>
      }
    />
  );
}

// Cover kinds in order of preference: the place itself, then a dish. Menu
// photos are left out, a page of text does not work as a cover.
const COVER_PHOTO_KINDS = [PHOTO_KINDS.VENUE, PHOTO_KINDS.DISH];

async function findCoverPhoto(restaurantId, signal) {
  for (const kind of COVER_PHOTO_KINDS) {
    const page = await api.restaurants.photos(restaurantId, { kind }, { signal });
    const photo = page.items.find((item) => item.visibility === VISIBILITY.PUBLIC);
    if (photo) {
      return photo;
    }
  }
  return null;
}

// The hero image of the Figma. Restaurants have no photo of their own, so the
// latest public community photo stands in; without one the page simply has
// no cover, and a failed load is not worth an error on top of the page. While
// it loads, a placeholder of the same size keeps the page from jumping.
function CoverPhoto({ restaurantId, restaurantName }) {
  const cover = useApiRequest((signal) => findCoverPhoto(restaurantId, signal), [restaurantId]);
  if (cover.status === REQUEST_STATUS.LOADING) {
    return <Skeleton variant="rectangular" sx={{ width: "100%", height: "auto", aspectRatio: "16 / 9" }} aria-hidden="true" />;
  }
  if (cover.status !== REQUEST_STATUS.SUCCESS || !cover.data) {
    return null;
  }
  return (
    <Box component={RouterLink} to={`/photos/${cover.data.id}`} sx={{ display: "block" }}>
      <PhotoImage
        src={cover.data.content_url}
        alt={cover.data.caption ?? cover.data.dish_name ?? `Foto de ${restaurantName}`}
        aspectRatio="16 / 9"
        rounded={false}
      />
    </Box>
  );
}

export default function RestaurantPage() {
  const { restaurantId } = useParams();
  const restaurant = useApiRequest((signal) => api.restaurants.detail(restaurantId, { signal }), [restaurantId]);
  const ratingCriteria = useRatingCriteria();

  function updateFollowing(isFollowing) {
    restaurant.updateData((current) => ({ ...current, viewer: { ...current.viewer, following: isFollowing } }));
  }

  let content;
  if (restaurant.status === REQUEST_STATUS.LOADING) {
    content = <LoadingState label="Cargando restaurante…" />;
  } else if (restaurant.status === REQUEST_STATUS.ERROR) {
    content = <ErrorState error={restaurant.error} onRetry={restaurant.reload} />;
  } else {
    content = (
      <Card>
        <CardContent>
          <Stack spacing={3} divider={<Divider flexItem />}>
            <RestaurantHeader restaurant={restaurant.data} onFollowingChange={updateFollowing} />
            <Section title="Evaluaciones">
              {/* Waits for the criterion names, not to flash their internal slugs. */}
              {ratingCriteria.status === REQUEST_STATUS.LOADING ? (
                <Skeleton variant="rounded" height={104} sx={{ borderRadius: 3 }} aria-hidden="true" />
              ) : (
                <RatingSummary ratings={restaurant.data.ratings} criterionNames={ratingCriteria.criterionNames} />
              )}
            </Section>
            <Section title="Personas que sigues estuvieron aquí">
              <KnownVisitors knownVisitors={restaurant.data.known_visitors} />
            </Section>
            <Section title="Fotos de la comunidad">
              <PhotoGallery restaurantId={restaurantId} />
            </Section>
            <Section title="Evaluaciones recientes">
              <RecentEvaluations restaurantId={restaurantId} />
            </Section>
          </Stack>
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      <TopBar title="Restaurante" showBack />
      {restaurant.data ? <CoverPhoto restaurantId={restaurantId} restaurantName={restaurant.data.name} /> : null}
      <Box sx={{ p: 2, pb: 10 }}>{content}</Box>
      {restaurant.data ? (
        <Fab
          color="primary"
          aria-label="Registrar actividad en este restaurante"
          component={RouterLink}
          to={`/restaurants/${restaurantId}/activity`}
          sx={{ position: "fixed", bottom: 88, right: "max(16px, calc(50% - 284px))" }}
        >
          <AddIcon />
        </Fab>
      ) : null}
    </>
  );
}
