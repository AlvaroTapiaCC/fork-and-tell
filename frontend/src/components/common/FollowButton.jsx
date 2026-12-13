import { Button } from "@mui/material";
import { useState } from "react";

import { useFeedback } from "../../contexts/FeedbackContext.jsx";
import { useOnlineStatus } from "../../hooks/useOnlineStatus.js";
import { errorMessage } from "../../utils/format.js";

// One button for both directions, for people and restaurants alike. The new
// state shows immediately and is reverted if the backend rejects it.
export default function FollowButton({ isFollowing, onFollow, onUnfollow, onChange, label, size = "medium" }) {
  const [isPending, setIsPending] = useState(false);
  const isOnline = useOnlineStatus();
  const { showMessage } = useFeedback();

  async function toggleFollow() {
    const nextIsFollowing = !isFollowing;
    setIsPending(true);
    onChange(nextIsFollowing);
    try {
      await (nextIsFollowing ? onFollow() : onUnfollow());
    } catch (error) {
      onChange(isFollowing);
      showMessage(errorMessage(error, "No fue posible actualizar el seguimiento."), "error");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <Button
      size={size}
      variant="contained"
      color={isFollowing ? "error" : "primary"}
      sx={{ whiteSpace: "nowrap", flexShrink: 0 }}
      onClick={toggleFollow}
      disabled={isPending || !isOnline}
      aria-pressed={isFollowing}
      aria-label={`${isFollowing ? "Dejar de seguir" : "Seguir"} ${label}`}
    >
      {isFollowing ? "Dejar de seguir" : "Seguir"}
    </Button>
  );
}
