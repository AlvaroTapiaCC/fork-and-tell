import AddIcon from "@mui/icons-material/Add";
import HomeIcon from "@mui/icons-material/Home";
import { Alert, Box, Button, Fab, Stack } from "@mui/material";
import { useCallback, useEffect, useState } from "react";
import { Link as RouterLink } from "react-router-dom";

import ActivityList from "../components/activity/ActivityList.jsx";
import { EmptyState } from "../components/common/StateView.jsx";
import TopBar from "../components/navigation/TopBar.jsx";
import { SESSION_STATUS, useSession } from "../contexts/SessionContext.jsx";
import { LIST_STATUS, useCursorList } from "../hooks/useCursorList.js";
import { api } from "../services/apiClient.js";
import { offlineFeedStore } from "../services/offlineFeedStore.js";
import { formatDateTime } from "../utils/format.js";

// Without a connection the feed falls back to the copy saved by the last
// verified session of this same user, read-only and marked as stale.
function useOfflineFeedSnapshot({ shouldLoad, userId }) {
  const [snapshot, setSnapshot] = useState(null);
  useEffect(() => {
    if (!shouldLoad) {
      return;
    }
    offlineFeedStore
      .getSnapshot()
      .then((storedSnapshot) => {
        // A copy that belongs to someone else is never shown.
        setSnapshot(storedSnapshot && storedSnapshot.userId === userId ? storedSnapshot : null);
      })
      .catch((error) => console.error("Could not read the offline feed", error));
  }, [shouldLoad, userId]);
  return snapshot;
}

function FeedEmptyState() {
  return (
    <EmptyState
      icon={<HomeIcon fontSize="large" />}
      title="Tu feed está vacío"
      description="Sigue a otras personas o restaurantes para ver aquí su actividad."
      action={
        <Button variant="contained" fullWidth component={RouterLink} to="/search?tab=people">
          Buscar personas
        </Button>
      }
    />
  );
}

export default function FeedPage() {
  const { user, status: sessionStatus } = useSession();
  const fetchFeedPage = useCallback(
    ({ cursor, signal }) => api.users.feed({ cursor }, { signal }),
    [],
  );
  const feed = useCursorList(fetchFeedPage, [user?.id]);

  const isNetworkFailure = feed.status === LIST_STATUS.ERROR && feed.error?.kind === "network";
  const isOffline = sessionStatus === SESSION_STATUS.OFFLINE || isNetworkFailure;
  const offlineSnapshot = useOfflineFeedSnapshot({ shouldLoad: isOffline, userId: user?.id });

  // Every successful online load of the first page refreshes the offline copy.
  useEffect(() => {
    if (feed.status !== LIST_STATUS.READY || sessionStatus !== SESSION_STATUS.AUTHENTICATED) {
      return;
    }
    offlineFeedStore
      .save({
        userId: user.id,
        userHandle: user.handle,
        items: feed.items.slice(0, 20),
        fetchPhoto: (url) => api.fetchPhotoBlob(url),
      })
      .catch((error) => console.error("Could not save the offline feed", error));
    // Saved once per load, not on every page appended afterwards.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feed.status, sessionStatus, user?.id]);

  return (
    <>
      <TopBar title="Fork & Tell" />
      <Box sx={{ p: 2, flexGrow: 1 }}>
        {isOffline && offlineSnapshot ? (
          <Stack spacing={2}>
            <Alert severity="info" role="status">
              Estás viendo una copia guardada, actualizada el {formatDateTime(offlineSnapshot.updatedAt)}.
              Puede estar desactualizada y es solo de lectura.
            </Alert>
            <ActivityList
              list={{ status: LIST_STATUS.READY, items: offlineSnapshot.items, hasMore: false }}
              emptyState={<FeedEmptyState />}
            />
          </Stack>
        ) : (
          <ActivityList list={feed} emptyState={<FeedEmptyState />} loadingLabel="Cargando tu feed…" />
        )}
      </Box>
      <Fab
        color="primary"
        aria-label="Publicar actividad"
        component={RouterLink}
        to="/search?intent=publish"
        sx={{ position: "fixed", bottom: 88, right: "max(16px, calc(50% - 284px))" }}
      >
        <AddIcon />
      </Fab>
    </>
  );
}
