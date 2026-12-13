import AddIcon from "@mui/icons-material/Add";
import HomeIcon from "@mui/icons-material/Home";
import { Alert, Box, Button, CircularProgress, Fab, Stack } from "@mui/material";
import { visuallyHidden } from "@mui/utils";
import { useCallback, useEffect, useState } from "react";
import { Link as RouterLink } from "react-router-dom";

import ActivityList from "../components/activity/ActivityList.jsx";
import { EmptyState } from "../components/common/StateView.jsx";
import TopBar from "../components/navigation/TopBar.jsx";
import { useFeedback } from "../contexts/FeedbackContext.jsx";
import { SESSION_STATUS, useSession } from "../contexts/SessionContext.jsx";
import { LIST_STATUS, useCursorList } from "../hooks/useCursorList.js";
import { useOnlineStatus } from "../hooks/useOnlineStatus.js";
import { PULL_THRESHOLD_PX, usePullToRefresh } from "../hooks/usePullToRefresh.js";
import { api } from "../services/apiClient.js";
import { offlineFeedStore } from "../services/offlineFeedStore.js";
import { REFRESH_FEED_EVENT } from "../utils/events.js";
import { errorMessage, formatDateTime } from "../utils/format.js";

// The spinner above the feed: it fills up while pulling and spins while the
// new page loads.
function PullIndicator({ pullDistance, isRefreshing }) {
  const height = isRefreshing ? 48 : pullDistance;
  return (
    <Box
      aria-hidden="true"
      sx={{
        height,
        overflow: "hidden",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        transition: pullDistance ? "none" : "height 200ms ease-out",
      }}
    >
      {height > 0 ? (
        <CircularProgress
          size={24}
          variant={isRefreshing ? "indeterminate" : "determinate"}
          value={Math.min(100, (pullDistance / PULL_THRESHOLD_PX) * 100)}
        />
      ) : null}
    </Box>
  );
}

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
  const isOnline = useOnlineStatus();
  const { showMessage } = useFeedback();

  const saveOfflineCopy = useCallback(
    (items) => {
      offlineFeedStore
        .save({
          userId: user.id,
          userHandle: user.handle,
          items: items.slice(0, 20),
          fetchPhoto: (url) => api.fetchPhotoBlob(url),
        })
        .catch((error) => console.error("Could not save the offline feed", error));
    },
    [user],
  );

  // Every successful online load of the first page refreshes the offline copy.
  useEffect(() => {
    if (feed.status !== LIST_STATUS.READY || sessionStatus !== SESSION_STATUS.AUTHENTICATED) {
      return;
    }
    saveOfflineCopy(feed.items);
    // Saved once per load, not on every page appended afterwards.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feed.status, sessionStatus, user?.id]);

  // A refresh keeps the current entries on screen until the new ones arrive,
  // and so does a failure, which is reported without losing the feed.
  const refreshFeed = useCallback(async () => {
    try {
      const page = await feed.refresh();
      if (sessionStatus === SESSION_STATUS.AUTHENTICATED) {
        saveOfflineCopy(page.items);
      }
    } catch (error) {
      showMessage(errorMessage(error, "No fue posible actualizar el feed."), "error");
    }
  }, [feed, sessionStatus, saveOfflineCopy, showMessage]);

  const canRefresh = isOnline && !isOffline && feed.status === LIST_STATUS.READY;
  const { pullDistance, isRefreshing } = usePullToRefresh(refreshFeed, { disabled: !canRefresh });

  useEffect(() => {
    const handleTabTapped = () => {
      window.scrollTo({ top: 0, behavior: "smooth" });
      if (canRefresh) {
        refreshFeed();
      }
    };
    window.addEventListener(REFRESH_FEED_EVENT, handleTabTapped);
    return () => window.removeEventListener(REFRESH_FEED_EVENT, handleTabTapped);
  }, [canRefresh, refreshFeed]);

  return (
    <>
      <TopBar title="Fork & Tell" />
      <Box sx={{ p: 2, flexGrow: 1 }}>
        <PullIndicator pullDistance={pullDistance} isRefreshing={isRefreshing} />
        <Box component="span" role="status" aria-live="polite" sx={visuallyHidden}>
          {isRefreshing ? "Actualizando el feed…" : ""}
        </Box>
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
        to="/publish"
        sx={{ position: "fixed", bottom: 88, right: "max(16px, calc(50% - 284px))" }}
      >
        <AddIcon />
      </Fab>
    </>
  );
}
