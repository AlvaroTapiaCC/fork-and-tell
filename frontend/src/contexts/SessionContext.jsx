import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

import { api } from "../services/apiClient.js";
import { offlineFeedStore } from "../services/offlineFeedStore.js";
import { createPushController } from "../services/pushController.js";
import { getServiceWorkerRegistration } from "../services/serviceWorker.js";

export const SESSION_STATUS = Object.freeze({
  LOADING: "loading",
  AUTHENTICATED: "authenticated",
  ANONYMOUS: "anonymous",
  // The backend could not be reached. The app still opens so the feed can be
  // read from its offline copy, but the session is not considered verified.
  OFFLINE: "offline",
});

const SessionContext = createContext(null);

async function forgetLocalUserData() {
  const pushController = createPushController({ api, getServiceWorkerRegistration });
  // Push is removed first: once the session cookie is gone the backend can no
  // longer tell whose subscription it is deleting.
  await pushController.disableForLogout();
  await offlineFeedStore.clear();
}

// Asks the backend who is signed in and translates the answer into the
// session state of the app.
async function fetchSessionState() {
  try {
    const session = await api.auth.session();
    return { status: SESSION_STATUS.AUTHENTICATED, user: session.user };
  } catch (error) {
    if (error.kind !== "network") {
      return { status: SESSION_STATUS.ANONYMOUS, user: null };
    }
    // The offline copy belongs to the last verified session; its owner is
    // the only identity the app can show until the backend answers again.
    const snapshot = await offlineFeedStore.getSnapshot().catch(() => null);
    const offlineUser = snapshot ? { id: snapshot.userId, handle: snapshot.userHandle } : null;
    return { status: SESSION_STATUS.OFFLINE, user: offlineUser };
  }
}

const ANONYMOUS_SESSION = Object.freeze({ status: SESSION_STATUS.ANONYMOUS, user: null });
// A session the user closed on purpose: the next login starts from the feed
// instead of returning to the page where they logged out (maybe someone
// else's profile, seen from a different account).
const LOGGED_OUT_SESSION = Object.freeze({ ...ANONYMOUS_SESSION, loggedOut: true });

export function SessionProvider({ children }) {
  const [session, setSession] = useState({ status: SESSION_STATUS.LOADING, user: null });

  const loadSession = useCallback(() => fetchSessionState().then(setSession), []);

  useEffect(() => {
    fetchSessionState().then(setSession);
    api.setUnauthorizedHandler(() => setSession(ANONYMOUS_SESSION));
    // Offline is never a permanent session: coming back online revalidates it.
    const revalidateSession = () => fetchSessionState().then(setSession);
    window.addEventListener("online", revalidateSession);
    return () => window.removeEventListener("online", revalidateSession);
  }, []);

  const login = useCallback(
    async (credentials) => {
      await api.auth.login(credentials);
      await loadSession();
    },
    [loadSession],
  );

  // `isNewAccount` sends the brand-new user to "¡Cuenta creada!" instead of
  // straight to the feed (see PublicOnlyRoute).
  const register = useCallback(async (account) => {
    const newSession = await api.auth.register(account);
    setSession({ status: SESSION_STATUS.AUTHENTICATED, user: newSession.user, isNewAccount: true });
  }, []);

  const logout = useCallback(async () => {
    await forgetLocalUserData();
    await api.auth.logout();
    setSession(LOGGED_OUT_SESSION);
  }, []);

  const value = useMemo(
    () => ({
      status: session.status,
      user: session.user,
      loggedOut: Boolean(session.loggedOut),
      isNewAccount: Boolean(session.isNewAccount),
      login,
      register,
      logout,
    }),
    [session, login, register, logout],
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  return useContext(SessionContext);
}
