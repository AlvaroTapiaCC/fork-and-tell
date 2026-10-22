import { Stack } from "@mui/material";

import { LIST_STATUS } from "../../hooks/useCursorList.js";
import { activityKey } from "../../utils/activity.js";
import LoadMoreButton from "../common/LoadMoreButton.jsx";
import { ErrorState, LoadingState } from "../common/StateView.jsx";
import ActivityCard from "./ActivityCard.jsx";

// Loading, error, empty and content states of a paginated list of activity.
export default function ActivityList({ list, items = list.items, emptyState, loadingLabel }) {
  if (list.status === LIST_STATUS.LOADING) {
    return <LoadingState label={loadingLabel} />;
  }
  if (list.status === LIST_STATUS.ERROR) {
    return <ErrorState error={list.error} onRetry={list.reload} />;
  }
  if (items.length === 0 && !list.hasMore) {
    return emptyState;
  }
  return (
    <Stack spacing={2}>
      {items.map((activityItem) => (
        <ActivityCard key={activityKey(activityItem)} activityItem={activityItem} />
      ))}
      <LoadMoreButton list={list} />
    </Stack>
  );
}
