import { Box, Stack } from "@mui/material";
import { useParams } from "react-router-dom";

import ActivityCard from "../components/activity/ActivityCard.jsx";
import CommentThread from "../components/comments/CommentThread.jsx";
import { ErrorState, LoadingState } from "../components/common/StateView.jsx";
import TopBar from "../components/navigation/TopBar.jsx";
import { REQUEST_STATUS, useApiRequest } from "../hooks/useApiRequest.js";
import { api } from "../services/apiClient.js";
import { toActivityItem } from "../utils/activity.js";

const ACTIVITY_FETCHERS = {
  visit: (activityId, signal) => api.activity.visit(activityId, { signal }),
  review: (activityId, signal) => api.activity.review(activityId, { signal }),
  evaluation: (activityId, signal) => api.activity.evaluation(activityId, { signal }),
};

const ACTIVITY_TITLES = { visit: "Visita", review: "Reseña", evaluation: "Evaluación" };

// Addressable view of one visit, review or evaluation. Push notifications
// and reloaded deep URLs land here.
export default function ActivityDetailPage({ type }) {
  const { activityId } = useParams();
  const activity = useApiRequest((signal) => ACTIVITY_FETCHERS[type](activityId, signal), [type, activityId]);

  let content;
  if (activity.status === REQUEST_STATUS.LOADING) {
    content = <LoadingState />;
  } else if (activity.status === REQUEST_STATUS.ERROR) {
    content = <ErrorState error={activity.error} onRetry={activity.reload} />;
  } else {
    const isReview = type === "review";
    content = (
      <Stack spacing={3}>
        <ActivityCard activityItem={toActivityItem(type, activity.data)} linkToDetail={false} />
        {isReview ? <CommentThread photoId={activity.data.photo.id} /> : null}
      </Stack>
    );
  }

  return (
    <>
      <TopBar title={ACTIVITY_TITLES[type]} showBack />
      <Box sx={{ p: 2 }}>{content}</Box>
    </>
  );
}
