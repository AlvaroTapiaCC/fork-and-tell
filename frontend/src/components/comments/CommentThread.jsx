import SendIcon from "@mui/icons-material/Send";
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Divider,
  IconButton,
  InputAdornment,
  Link,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { useFormik } from "formik";
import { useCallback, useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import * as Yup from "yup";

import { useApiRequest } from "../../hooks/useApiRequest.js";
import { LIST_STATUS, useCursorList } from "../../hooks/useCursorList.js";
import { useOnlineStatus } from "../../hooks/useOnlineStatus.js";
import { api } from "../../services/apiClient.js";
import { errorMessage, formatCount, formatHandle, formatRelativeTime } from "../../utils/format.js";
import { textFieldProps } from "../../utils/formik.js";
import LoadMoreButton from "../common/LoadMoreButton.jsx";
import { ErrorState, LoadingState } from "../common/StateView.jsx";
import UserAvatar from "../users/UserAvatar.jsx";

const commentSchema = Yup.object({
  text: Yup.string().trim().required("Escribe un comentario.").max(1000, "Máximo 1000 caracteres."),
});

function Comment({ comment, onReply }) {
  return (
    <Stack direction="row" spacing={1.5} component="article">
      <UserAvatar user={comment.author} size={32} />
      <Box sx={{ flexGrow: 1 }}>
        <Stack direction="row" spacing={1} sx={{ alignItems: "baseline" }}>
          <Link
            component={RouterLink}
            to={`/users/${comment.author.handle}`}
            variant="subtitle2"
            color="inherit"
            underline="hover"
          >
            {formatHandle(comment.author.handle)}
          </Link>
          <Typography variant="caption" color="text.secondary" component="time" dateTime={comment.created_at}>
            {formatRelativeTime(comment.created_at)}
          </Typography>
        </Stack>
        <Typography variant="body2" sx={{ overflowWrap: "anywhere" }}>
          {comment.text}
        </Typography>
        {onReply ? (
          <Button
            size="small"
            color="inherit"
            onClick={() => onReply(comment)}
            sx={{ minWidth: 0, px: 0, textTransform: "none", typography: "caption", fontWeight: 500 }}
          >
            Responder
          </Button>
        ) : null}
      </Box>
    </Stack>
  );
}

// Second level of the thread: the first replies arrive with the comment, and
// the rest are requested only if the user asks for them.
function Replies({ thread, onReply }) {
  const [extraReplies, setExtraReplies] = useState([]);
  const [nextCursor, setNextCursor] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const replies = [...thread.replies, ...extraReplies];
  const hiddenCount = thread.reply_count - replies.length;

  async function loadMoreReplies() {
    setIsLoading(true);
    setLoadError(null);
    try {
      // The first page repeats the replies that came embedded; skip those.
      const page = await api.comments.replies(thread.comment.id, { cursor: nextCursor });
      const knownIds = new Set(replies.map((reply) => reply.id));
      setExtraReplies((current) => [...current, ...page.items.filter((reply) => !knownIds.has(reply.id))]);
      setNextCursor(page.next_cursor);
    } catch (error) {
      setLoadError(error);
    } finally {
      setIsLoading(false);
    }
  }

  if (replies.length === 0) {
    return null;
  }
  return (
    <Stack spacing={1.5} sx={{ pl: 5.5 }}>
      {replies.map((reply) => (
        <Comment key={reply.id} comment={reply} onReply={onReply ? () => onReply(thread.comment) : null} />
      ))}
      {loadError ? <Alert severity="error">{errorMessage(loadError)}</Alert> : null}
      {hiddenCount > 0 ? (
        <Button size="small" onClick={loadMoreReplies} disabled={isLoading} sx={{ alignSelf: "flex-start" }}>
          {isLoading ? "Cargando…" : `Ver ${formatCount(hiddenCount, "respuesta", "respuestas")} más`}
        </Button>
      ) : null}
    </Stack>
  );
}

function CommentForm({ photoId, replyingTo, onCancelReply, onPublished }) {
  const isOnline = useOnlineStatus();
  const formik = useFormik({
    initialValues: { text: "" },
    validationSchema: commentSchema,
    onSubmit: async (values, { resetForm, setStatus }) => {
      setStatus(null);
      try {
        await api.comments.create(photoId, { text: values.text.trim(), parent_id: replyingTo?.id ?? null });
        resetForm();
        onPublished();
      } catch (error) {
        setStatus(errorMessage(error, "No fue posible publicar el comentario."));
      }
    },
  });

  return (
    <Stack component="form" spacing={1} noValidate onSubmit={formik.handleSubmit}>
      {replyingTo ? (
        <Chip
          label={`Respondiendo a ${formatHandle(replyingTo.author.handle)}`}
          onDelete={onCancelReply}
          size="small"
          sx={{ alignSelf: "flex-start" }}
        />
      ) : null}
      {formik.status ? <Alert severity="error">{formik.status}</Alert> : null}
      {/* As in the Figma: a placeholder instead of a floating label (which
          the send button inside a multiline field would misplace), and the
          name of the field for screen readers on the textarea itself. */}
      <TextField
        placeholder={replyingTo ? "Escribe tu respuesta" : "Escribe un comentario"}
        multiline
        maxRows={5}
        {...textFieldProps(formik, "text")}
        slotProps={{
          htmlInput: { "aria-label": replyingTo ? "Tu respuesta" : "Escribe un comentario" },
          input: {
            endAdornment: (
              <InputAdornment position="end">
                <IconButton
                  type="submit"
                  color="primary"
                  edge="end"
                  aria-label={replyingTo ? "Publicar respuesta" : "Publicar comentario"}
                  disabled={formik.isSubmitting || !isOnline}
                >
                  {formik.isSubmitting ? <CircularProgress size={20} aria-hidden="true" /> : <SendIcon />}
                </IconButton>
              </InputAdornment>
            ),
          },
        }}
      />
    </Stack>
  );
}

// Two-level conversation about a public photo (épica 17).
export default function CommentThread({ photoId }) {
  const [replyingTo, setReplyingTo] = useState(null);
  // Only a public photo accepts comments; its own visibility decides, not the
  // visibility of a review written about it.
  const photo = useApiRequest((signal) => api.activity.photo(photoId, { signal }), [photoId]);
  const canComment = photo.data?.visibility === "public";
  const fetchPage = useCallback(
    ({ cursor, signal }) => api.comments.list(photoId, { cursor }, { signal }),
    [photoId],
  );
  const threads = useCursorList(fetchPage, [photoId]);

  function handlePublished() {
    setReplyingTo(null);
    threads.reload();
  }

  let threadList;
  if (threads.status === LIST_STATUS.LOADING) {
    threadList = <LoadingState label="Cargando comentarios…" />;
  } else if (threads.status === LIST_STATUS.ERROR) {
    threadList = <ErrorState error={threads.error} onRetry={threads.reload} />;
  } else if (threads.items.length === 0) {
    threadList = (
      <Typography variant="body2" color="text.secondary">
        Aún no hay comentarios. ¡Inicia la conversación!
      </Typography>
    );
  } else {
    threadList = (
      <Stack spacing={2} divider={<Divider flexItem />}>
        {threads.items.map((thread) => (
          <Stack key={thread.comment.id} spacing={1.5}>
            <Comment comment={thread.comment} onReply={canComment ? setReplyingTo : null} />
            <Replies thread={thread} onReply={canComment ? setReplyingTo : null} />
          </Stack>
        ))}
        <LoadMoreButton list={threads} />
      </Stack>
    );
  }

  return (
    <Stack component="section" spacing={2} aria-label="Comentarios">
      <Typography variant="subtitle1" component="h2">
        Comentarios
      </Typography>
      <Box aria-live="polite">{threadList}</Box>
      {canComment ? (
        <CommentForm
          photoId={photoId}
          replyingTo={replyingTo}
          onCancelReply={() => setReplyingTo(null)}
          onPublished={handlePublished}
        />
      ) : photo.data ? (
        <Typography variant="caption" color="text.secondary">
          Solo las fotos públicas admiten comentarios.
        </Typography>
      ) : null}
    </Stack>
  );
}
