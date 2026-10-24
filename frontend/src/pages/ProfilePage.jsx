import RestaurantIcon from "@mui/icons-material/RestaurantMenu";
import { Box, Button, Card, CardContent, Stack, Tab, Tabs, Typography } from "@mui/material";
import { useCallback, useState } from "react";
import { Link as RouterLink, useParams } from "react-router-dom";

import ActivityList from "../components/activity/ActivityList.jsx";
import FollowButton from "../components/common/FollowButton.jsx";
import { EmptyState, ErrorState, LoadingState } from "../components/common/StateView.jsx";
import TopBar from "../components/navigation/TopBar.jsx";
import UserAvatar from "../components/users/UserAvatar.jsx";
import { useFeedback } from "../contexts/FeedbackContext.jsx";
import { useSession } from "../contexts/SessionContext.jsx";
import { REQUEST_STATUS, useApiRequest } from "../hooks/useApiRequest.js";
import { useCursorList } from "../hooks/useCursorList.js";
import { api } from "../services/apiClient.js";
import { activityObject } from "../utils/activity.js";
import { errorMessage, flagEmoji, formatHandle } from "../utils/format.js";

const ACTIVITY_TABS = Object.freeze({ PUBLIC: "public", PRIVATE: "private" });

function ProfileCounter({ value, label }) {
  return (
    <Stack sx={{ alignItems: "center" }}>
      <Typography variant="subtitle2" component="span">
        {value}
      </Typography>
      <Typography variant="caption" color="text.secondary">
        {label}
      </Typography>
    </Stack>
  );
}

function ProfileHeader({ profile, onFollowingChange, onLogout, isLoggingOut }) {
  const nationalityName = profile.nationality.name ?? profile.nationality.code;
  return (
    <Card>
      <CardContent>
        <Stack spacing={1} sx={{ alignItems: "center" }}>
          <UserAvatar user={profile} size={64} />
          <Typography variant="h3" component="h2">
            {profile.name}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {formatHandle(profile.handle)} · <span aria-hidden="true">{flagEmoji(profile.nationality.code)}</span>{" "}
            {nationalityName}
          </Typography>
          <Stack direction="row" spacing={3} sx={{ py: 1 }}>
            <ProfileCounter value={profile.counters.activity} label="Actividad" />
            <ProfileCounter value={profile.counters.followers} label="Seguidores" />
            <ProfileCounter value={profile.counters.following} label="Siguiendo" />
          </Stack>
          {profile.viewer.is_self ? (
            <Button variant="contained" color="error" onClick={onLogout} disabled={isLoggingOut}>
              {isLoggingOut ? "Cerrando sesión…" : "Cerrar sesión"}
            </Button>
          ) : (
            <FollowButton
              isFollowing={profile.viewer.following}
              label={formatHandle(profile.handle)}
              onFollow={() => api.users.follow(profile.handle)}
              onUnfollow={() => api.users.unfollow(profile.handle)}
              onChange={onFollowingChange}
            />
          )}
        </Stack>
      </CardContent>
    </Card>
  );
}

function NoActivityState({ isSelf }) {
  return (
    <EmptyState
      icon={<RestaurantIcon fontSize="large" />}
      title={isSelf ? "Aún no tienes actividad" : "Sin actividad para mostrar"}
      description={
        isSelf
          ? "Registra tu primera visita, foto o reseña para verla aquí."
          : "Esta persona todavía no ha compartido actividad pública."
      }
      action={
        isSelf ? (
          <Button variant="contained" fullWidth component={RouterLink} to="/search">
            Explorar restaurantes
          </Button>
        ) : null
      }
    />
  );
}

export default function ProfilePage() {
  const { handle } = useParams();
  const { logout } = useSession();
  const { showMessage } = useFeedback();
  const [activityTab, setActivityTab] = useState(ACTIVITY_TABS.PUBLIC);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const profile = useApiRequest((signal) => api.users.profile(handle, { signal }), [handle]);
  const fetchActivityPage = useCallback(
    ({ cursor, signal }) => api.users.activity(handle, { cursor }, { signal }),
    [handle],
  );
  const activity = useCursorList(fetchActivityPage, [handle]);

  async function handleLogout() {
    setIsLoggingOut(true);
    try {
      await logout();
    } catch (error) {
      setIsLoggingOut(false);
      showMessage(errorMessage(error, "No fue posible cerrar la sesión."), "error");
    }
  }

  function updateFollowing(isFollowing) {
    profile.updateData((currentProfile) => ({
      ...currentProfile,
      viewer: { ...currentProfile.viewer, following: isFollowing },
      counters: {
        ...currentProfile.counters,
        followers: currentProfile.counters.followers + (isFollowing ? 1 : -1),
      },
    }));
  }

  if (profile.status === REQUEST_STATUS.LOADING) {
    return (
      <>
        <TopBar title="Perfil" showBack />
        <LoadingState label="Cargando perfil…" />
      </>
    );
  }
  if (profile.status === REQUEST_STATUS.ERROR) {
    return (
      <>
        <TopBar title="Perfil" showBack />
        <ErrorState error={profile.error} onRetry={profile.reload} />
      </>
    );
  }

  const isSelf = profile.data.viewer.is_self;
  // The owner sees public and private activity mixed; the tabs of the Figma
  // separate them. Other people only ever receive public activity.
  const visibleActivity = isSelf
    ? activity.items.filter((item) => activityObject(item).visibility === activityTab)
    : activity.items;

  return (
    <>
      <TopBar title={isSelf ? "Mi perfil" : formatHandle(profile.data.handle)} showBack={!isSelf} />
      <Box sx={{ p: 2 }}>
        <Stack spacing={2}>
          <ProfileHeader
            profile={profile.data}
            onFollowingChange={updateFollowing}
            onLogout={handleLogout}
            isLoggingOut={isLoggingOut}
          />
          {isSelf ? (
            <Tabs value={activityTab} onChange={(_event, tab) => setActivityTab(tab)} variant="fullWidth">
              <Tab label="Pública" value={ACTIVITY_TABS.PUBLIC} />
              <Tab label="Privada" value={ACTIVITY_TABS.PRIVATE} />
            </Tabs>
          ) : (
            <Typography variant="subtitle1" component="h2">
              Actividad pública
            </Typography>
          )}
          <ActivityList
            list={activity}
            items={visibleActivity}
            emptyState={<NoActivityState isSelf={isSelf} />}
            loadingLabel="Cargando actividad…"
          />
        </Stack>
      </Box>
    </>
  );
}
