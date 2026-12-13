// The backend rejects shorter terms with 422 instead of returning everything.
export const MINIMUM_TERM_LENGTH = 2;

// An empty term resolves immediately to an empty page instead of a request.
export function emptyPage() {
  return Promise.resolve({ items: [], next_cursor: null });
}
