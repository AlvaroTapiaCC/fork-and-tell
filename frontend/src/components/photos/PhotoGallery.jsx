import ChatBubbleOutlineIcon from "@mui/icons-material/ChatBubbleOutlineOutlined";
import { ImageList, ImageListItem, ImageListItemBar, Stack, Tab, Tabs, Typography } from "@mui/material";
import { useCallback, useState } from "react";
import { Link as RouterLink } from "react-router-dom";

import { LIST_STATUS, useCursorList } from "../../hooks/useCursorList.js";
import { api } from "../../services/apiClient.js";
import { PHOTO_KINDS } from "../../utils/activity.js";
import { formatCount } from "../../utils/format.js";
import LoadMoreButton from "../common/LoadMoreButton.jsx";
import { ErrorState, LoadingState } from "../common/StateView.jsx";
import PhotoImage from "./PhotoImage.jsx";

const KIND_LABELS = { [PHOTO_KINDS.DISH]: "Platos", [PHOTO_KINDS.MENU]: "Menú", [PHOTO_KINDS.VENUE]: "Instalaciones" };

// Community photos of a restaurant, one kind at a time, paginated by cursor.
export default function PhotoGallery({ restaurantId }) {
  const [kind, setKind] = useState(PHOTO_KINDS.DISH);
  const fetchPage = useCallback(
    ({ cursor, signal }) => api.restaurants.photos(restaurantId, { cursor, kind }, { signal }),
    [restaurantId, kind],
  );
  const photos = useCursorList(fetchPage, [restaurantId, kind]);

  let content;
  if (photos.status === LIST_STATUS.LOADING) {
    content = <LoadingState label="Cargando fotos…" />;
  } else if (photos.status === LIST_STATUS.ERROR) {
    content = <ErrorState error={photos.error} onRetry={photos.reload} />;
  } else if (photos.items.length === 0) {
    content = (
      <Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>
        Aún no hay fotos de {KIND_LABELS[kind].toLowerCase()}.
      </Typography>
    );
  } else {
    content = (
      <>
        <ImageList cols={3} gap={8} sx={{ m: 0 }}>
          {photos.items.map((photo) => (
            <ImageListItem key={photo.id} component={RouterLink} to={`/photos/${photo.id}`}>
              <PhotoImage
                src={photo.content_url}
                alt={photo.dish_name ?? `Foto de ${KIND_LABELS[photo.kind].toLowerCase()} por @${photo.author.handle}`}
                aspectRatio="1"
              />
              {photo.comments_count > 0 ? (
                // An icon and the number fit the narrow thumbnail; the full
                // phrase stays available to screen readers.
                <ImageListItemBar
                  subtitle={
                    <Stack direction="row" spacing={0.5} sx={{ alignItems: "center" }}>
                      <ChatBubbleOutlineIcon sx={{ fontSize: 16 }} aria-hidden="true" />
                      <span aria-hidden="true">{photo.comments_count}</span>
                    </Stack>
                  }
                  aria-label={formatCount(photo.comments_count, "comentario", "comentarios")}
                  sx={{ borderRadius: "0 0 8px 8px" }}
                />
              ) : null}
            </ImageListItem>
          ))}
        </ImageList>
        <LoadMoreButton list={photos} />
      </>
    );
  }

  return (
    <>
      <Tabs
        value={kind}
        onChange={(_event, newKind) => setKind(newKind)}
        variant="scrollable"
        scrollButtons={false}
        aria-label="Tipo de foto"
      >
        {Object.values(PHOTO_KINDS).map((photoKind) => (
          // Tabs as wide as their labels: "Instalaciones" does not fit a
          // third of a narrow phone, so the row scrolls instead of clipping.
          <Tab
            key={photoKind}
            value={photoKind}
            label={KIND_LABELS[photoKind]}
            sx={{ minWidth: 0, px: 1.5, typography: "subtitle2" }}
          />
        ))}
      </Tabs>
      {content}
    </>
  );
}
