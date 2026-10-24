import { Box, Button, Card, CardContent, Link, Stack, Typography } from "@mui/material";
import { Link as RouterLink, useParams } from "react-router-dom";

import CommentThread from "../components/comments/CommentThread.jsx";
import { ErrorState, LoadingState } from "../components/common/StateView.jsx";
import VisibilityChip from "../components/common/VisibilityChip.jsx";
import TopBar from "../components/navigation/TopBar.jsx";
import PhotoImage from "../components/photos/PhotoImage.jsx";
import UserAvatar from "../components/users/UserAvatar.jsx";
import { useSession } from "../contexts/SessionContext.jsx";
import { REQUEST_STATUS, useApiRequest } from "../hooks/useApiRequest.js";
import { api } from "../services/apiClient.js";
import { formatHandle, formatRelativeTime } from "../utils/format.js";

const KIND_TITLES = { dish: "Foto de plato", menu: "Foto del menú", venue: "Foto del local" };

function PhotoReviewAction({ photo, isAuthor }) {
  if (photo.review_id) {
    return (
      <Button variant="outlined" component={RouterLink} to={`/reviews/${photo.review_id}`}>
        Ver reseña
      </Button>
    );
  }
  if (isAuthor && photo.kind === "dish") {
    return (
      <Button variant="contained" component={RouterLink} to={`/photos/${photo.id}/review`}>
        Reseñar este plato
      </Button>
    );
  }
  return null;
}

export default function PhotoPage() {
  const { photoId } = useParams();
  const { user } = useSession();
  const photo = useApiRequest((signal) => api.activity.photo(photoId, { signal }), [photoId]);

  let content;
  if (photo.status === REQUEST_STATUS.LOADING) {
    content = <LoadingState />;
  } else if (photo.status === REQUEST_STATUS.ERROR) {
    content = <ErrorState error={photo.error} onRetry={photo.reload} />;
  } else {
    const photoData = photo.data;
    content = (
      <Stack spacing={3}>
        <Card>
          <PhotoImage
            src={photoData.content_url}
            alt={photoData.caption || photoData.dish_name || KIND_TITLES[photoData.kind]}
            rounded={false}
          />
          <CardContent>
            <Stack spacing={1.5}>
              <Stack direction="row" spacing={1.5} sx={{ alignItems: "center" }}>
                <UserAvatar user={photoData.author} size={32} />
                <Box sx={{ flexGrow: 1 }}>
                  <Link
                    component={RouterLink}
                    to={`/users/${photoData.author.handle}`}
                    color="inherit"
                    variant="subtitle2"
                  >
                    {formatHandle(photoData.author.handle)}
                  </Link>
                  <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>
                    {formatRelativeTime(photoData.created_at)}
                  </Typography>
                </Box>
                <VisibilityChip visibility={photoData.visibility} />
              </Stack>
              {photoData.dish_name ? (
                <Typography variant="h3" component="h2">
                  {photoData.dish_name}
                </Typography>
              ) : null}
              {photoData.caption ? <Typography variant="body2">{photoData.caption}</Typography> : null}
              <PhotoReviewAction photo={photoData} isAuthor={photoData.author.id === user?.id} />
            </Stack>
          </CardContent>
        </Card>
        <CommentThread photoId={photoData.id} />
      </Stack>
    );
  }

  return (
    <>
      <TopBar title="Publicación" showBack />
      <Box sx={{ p: 2 }}>{content}</Box>
    </>
  );
}
