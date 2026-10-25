import { List, Stack, Typography } from "@mui/material";

import { useSession } from "../../contexts/SessionContext.jsx";
import { REQUEST_STATUS, useApiRequest } from "../../hooks/useApiRequest.js";
import { api } from "../../services/apiClient.js";
import { activityObject } from "../../utils/activity.js";
import { formatHandle } from "../../utils/format.js";
import FollowButton from "../common/FollowButton.jsx";
import { ListSkeleton } from "../common/Skeletons.jsx";
import UserListItem from "./UserListItem.jsx";

const ACTIVE_PEOPLE_LIMIT = 6;

// The people behind the latest entries of the feed, without the viewer. The
// feed also brings activity from followed restaurants, so some of them are
// people the viewer does not follow yet; each profile says which.
async function loadActivePeople(viewerId, signal) {
  const feed = await api.users.feed({ limit: 30 }, { signal });
  const authors = new Map();
  for (const item of feed.items) {
    const author = activityObject(item).author;
    if (author.id !== viewerId && !authors.has(author.id)) {
      authors.set(author.id, author);
    }
  }
  const people = [...authors.values()].slice(0, ACTIVE_PEOPLE_LIMIT);
  const profiles = await Promise.all(people.map((person) => api.users.profile(person.handle, { signal })));
  return profiles.map((profile) => ({ ...profile, following: profile.viewer.following }));
}

// What the people tab shows before a handle is typed. A convenience: a
// failed load or an empty feed fall back to the usual hint.
export default function ActiveInFeed({ fallback }) {
  // Opened offline with no saved copy, the app does not know who the user is.
  const { user } = useSession();
  const viewerId = user?.id;
  const people = useApiRequest(
    (signal) => (viewerId ? loadActivePeople(viewerId, signal) : Promise.resolve([])),
    [viewerId],
  );

  if (
    !viewerId ||
    people.status === REQUEST_STATUS.ERROR ||
    (people.status === REQUEST_STATUS.SUCCESS && !people.data.length)
  ) {
    return fallback;
  }
  const isLoading = people.status === REQUEST_STATUS.LOADING;

  function setFollowing(handle, isFollowing) {
    people.updateData((current) =>
      current.map((person) => (person.handle === handle ? { ...person, following: isFollowing } : person)),
    );
  }

  return (
    <Stack spacing={1} sx={{ pt: 1 }} aria-busy={isLoading}>
      <Typography variant="subtitle2" component="h2">
        Activos en tu feed
      </Typography>
      {isLoading ? (
        <ListSkeleton rows={4} />
      ) : (
        <List sx={{ bgcolor: "background.paper", borderRadius: 3 }}>
          {people.data.map((person) => (
            <UserListItem
              key={person.handle}
              user={person}
              action={
                <FollowButton
                  size="small"
                  isFollowing={person.following}
                  label={formatHandle(person.handle)}
                  onFollow={() => api.users.follow(person.handle)}
                  onUnfollow={() => api.users.unfollow(person.handle)}
                  onChange={(isFollowing) => setFollowing(person.handle, isFollowing)}
                />
              }
            />
          ))}
        </List>
      )}
    </Stack>
  );
}
