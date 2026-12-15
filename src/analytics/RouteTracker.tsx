import { useEffect } from "react";
import { useLocation } from "react-router-dom";

import { pageView, routeTemplate } from "./index";

/**
 * Reports a page view whenever the route TEMPLATE changes. Works under both
 * routers (BrowserRouter on web, HashRouter on desktop) because it only reads
 * the router's own pathname; query-string dialogs do not count as pages.
 */
export function RouteTracker() {
  const { pathname } = useLocation();
  const template = routeTemplate(pathname);

  useEffect(() => {
    pageView(template);
  }, [template]);

  return null;
}
