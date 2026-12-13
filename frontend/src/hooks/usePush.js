import { useEffect, useMemo, useState } from "react";

import { api } from "../services/apiClient.js";
import { createPushController } from "../services/pushController.js";
import { getServiceWorkerRegistration } from "../services/serviceWorker.js";

// Web Push state of this installation. Nothing here asks for permission on its
// own: `enablePush` is only called from an explicit button.
export function usePush() {
  const [pushState, setPushState] = useState(null);
  const pushController = useMemo(
    () => createPushController({ api, getServiceWorkerRegistration, onStateChange: setPushState }),
    [],
  );

  useEffect(() => {
    pushController.refresh();
  }, [pushController]);

  return { pushState, enablePush: pushController.enable };
}
