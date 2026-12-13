export const VISIBILITY = Object.freeze({ PUBLIC: "public", PRIVATE: "private" });
export const PHOTO_KINDS = Object.freeze({ DISH: "dish", MENU: "menu", VENUE: "venue" });

// The activity envelope keeps its object under a key named like its type:
// `{ type: "visit", visit: {...} }`. These helpers are the only place that
// knows which classes carry photographs and where.

export function activityObject(activityItem) {
  return activityItem[activityItem.type];
}

export function activityPhotos(activityItem) {
  const activity = activityObject(activityItem);
  if (activityItem.type === "review") {
    return [activity.photo];
  }
  if (activityItem.type === "photo" || activityItem.type === "evaluation") {
    return activity.photos;
  }
  return [];
}

function replaceUrl(photo, offlineUrls) {
  return { ...photo, content_url: offlineUrls.get(photo.content_url) ?? photo.content_url };
}

// Returns a copy of the item whose photo URLs point at locally stored blobs.
export function withOfflinePhotoUrls(activityItem, offlineUrls) {
  const activity = activityObject(activityItem);
  let offlineActivity = activity;
  if (activityItem.type === "review") {
    offlineActivity = { ...activity, photo: replaceUrl(activity.photo, offlineUrls) };
  } else if (activityItem.type === "photo" || activityItem.type === "evaluation") {
    offlineActivity = {
      ...activity,
      photos: activity.photos.map((photo) => replaceUrl(photo, offlineUrls)),
    };
  }
  return { ...activityItem, [activityItem.type]: offlineActivity };
}

export function activityKey(activityItem) {
  const activity = activityObject(activityItem);
  if (activityItem.type === "photo") {
    return `photo-${activity.photos[0]?.id}`;
  }
  return `${activityItem.type}-${activity.id}`;
}

// Detail endpoints answer the bare object; wrapping it as an envelope lets
// the same ActivityCard render it.
export function toActivityItem(type, activity) {
  const publishedAt = activity.created_at ?? activity.occurred_at;
  return {
    type,
    occurred_at: activity.occurred_at ?? publishedAt,
    published_at: publishedAt,
    [type]: activity,
  };
}

// The route that shows one activity on its own; push notifications open the
// same routes.
export function activityPath(type, activity) {
  if (type === "photo") {
    return `/photos/${activity.photos[0].id}`;
  }
  return `/${type}s/${activity.id}`;
}
