import { api } from "../services/apiClient.js";
import { useApiRequest } from "./useApiRequest.js";

// The evaluation criteria are data of the backend; screens never hard-code them.
export function useRatingCriteria() {
  const criteria = useApiRequest((signal) => api.activity.ratingCriteria({ signal }), []);
  const criterionNames = Object.fromEntries((criteria.data ?? []).map((criterion) => [criterion.slug, criterion.name]));
  return { ...criteria, criterionNames };
}
