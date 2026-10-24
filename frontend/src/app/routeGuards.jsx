import { Navigate, useLocation } from "react-router-dom";

import { LoadingState } from "../components/common/StateView.jsx";
import { SESSION_STATUS, useSession } from "../contexts/SessionContext.jsx";

// Hiding a route is a convenience for the user; the backend still authorizes
// every request on its own and answers 401 without a session.
export function ProtectedRoute({ children }) {
  const { status, loggedOut } = useSession();
  const location = useLocation();

  if (status === SESSION_STATUS.LOADING) {
    return <LoadingState label="Verificando tu sesión…" />;
  }
  if (status === SESSION_STATUS.ANONYMOUS) {
    // Only an expired session remembers where it was; logging out on purpose
    // starts over.
    if (location.pathname === "/" || loggedOut) {
      return <Navigate to="/welcome" replace />;
    }
    const nextPath = `${location.pathname}${location.search}`;
    return <Navigate to={`/login?next=${encodeURIComponent(nextPath)}`} replace />;
  }
  return children;
}

// Login and registration make no sense with a session already open.
export function PublicOnlyRoute({ children }) {
  const { status, isNewAccount } = useSession();
  const location = useLocation();

  if (status === SESSION_STATUS.LOADING) {
    return <LoadingState label="Verificando tu sesión…" />;
  }
  if (status === SESSION_STATUS.AUTHENTICATED) {
    if (isNewAccount) {
      return <Navigate to="/account-created" replace />;
    }
    const nextPath = new URLSearchParams(location.search).get("next");
    // Only same-app paths are followed, never an absolute URL.
    const isSafeNextPath = nextPath?.startsWith("/") && !nextPath.startsWith("//");
    return <Navigate to={isSafeNextPath ? nextPath : "/"} replace />;
  }
  return children;
}
