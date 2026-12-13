import { Suspense, lazy } from "react";
import { createBrowserRouter } from "react-router-dom";

import { LoadingState } from "../components/common/StateView.jsx";
import AppShell from "../components/navigation/AppShell.jsx";
import AccountCreatedPage from "../pages/AccountCreatedPage.jsx";
import ActivityDetailPage from "../pages/ActivityDetailPage.jsx";
import CheckInPage from "../pages/CheckInPage.jsx";
import EvaluationCreatePage from "../pages/EvaluationCreatePage.jsx";
import FeedPage from "../pages/FeedPage.jsx";
import LoginPage from "../pages/LoginPage.jsx";
import NewActivityPage from "../pages/NewActivityPage.jsx";
import NotFoundPage from "../pages/NotFoundPage.jsx";
import PhotoPage from "../pages/PhotoPage.jsx";
import PhotoUploadPage from "../pages/PhotoUploadPage.jsx";
import ProfilePage from "../pages/ProfilePage.jsx";
import PublishPage from "../pages/PublishPage.jsx";
import PublishPlacePage from "../pages/PublishPlacePage.jsx";
import RegisterPage from "../pages/RegisterPage.jsx";
import RestaurantPage from "../pages/RestaurantPage.jsx";
import RouteErrorPage from "../pages/RouteErrorPage.jsx";
import ReviewCreatePage from "../pages/ReviewCreatePage.jsx";
import SearchPage from "../pages/SearchPage.jsx";
import WelcomePage from "../pages/WelcomePage.jsx";
import RootLayout from "./RootLayout.jsx";
import { ProtectedRoute, PublicOnlyRoute } from "./routeGuards.jsx";

// Screens that use Google Maps are loaded on demand, so the Maps library is
// not part of the shell every other screen downloads.
const MapPage = lazy(() => import("../pages/MapPage.jsx"));
const NearbyPage = lazy(() => import("../pages/NearbyPage.jsx"));
const RestaurantCreatePage = lazy(() => import("../pages/RestaurantCreatePage.jsx"));

function withSuspense(page) {
  return <Suspense fallback={<LoadingState />}>{page}</Suspense>;
}

// Every view has its own URL, so the back button, shared links and
// notificationclick all open the same screen. `/api` stays reserved for the
// backend behind the gateway.
export const router = createBrowserRouter([
  {
    element: <RootLayout />,
    errorElement: <RouteErrorPage />,
    children: [
      { path: "/welcome", element: <PublicOnlyRoute><WelcomePage /></PublicOnlyRoute> },
      { path: "/login", element: <PublicOnlyRoute><LoginPage /></PublicOnlyRoute> },
      { path: "/register", element: <PublicOnlyRoute><RegisterPage /></PublicOnlyRoute> },
      { path: "/account-created", element: <ProtectedRoute><AccountCreatedPage /></ProtectedRoute> },
      {
        element: (
          <ProtectedRoute>
            <AppShell />
          </ProtectedRoute>
        ),
        children: [
          { path: "/", element: <FeedPage /> },
          { path: "/search", element: <SearchPage /> },
          { path: "/publish", element: <PublishPage /> },
          { path: "/publish/:actionKey", element: <PublishPlacePage /> },
          { path: "/map", element: withSuspense(<MapPage />) },
          { path: "/nearby", element: withSuspense(<NearbyPage />) },
          { path: "/users/:handle", element: <ProfilePage /> },
          { path: "/restaurants/new", element: withSuspense(<RestaurantCreatePage />) },
          { path: "/restaurants/:restaurantId", element: <RestaurantPage /> },
          { path: "/restaurants/:restaurantId/activity", element: <NewActivityPage /> },
          { path: "/restaurants/:restaurantId/check-in", element: <CheckInPage /> },
          { path: "/restaurants/:restaurantId/photos/new", element: <PhotoUploadPage /> },
          { path: "/restaurants/:restaurantId/evaluate", element: <EvaluationCreatePage /> },
          { path: "/photos/:photoId", element: <PhotoPage /> },
          { path: "/photos/:photoId/review", element: <ReviewCreatePage /> },
          { path: "/visits/:activityId", element: <ActivityDetailPage type="visit" /> },
          { path: "/reviews/:activityId", element: <ActivityDetailPage type="review" /> },
          { path: "/evaluations/:activityId", element: <ActivityDetailPage type="evaluation" /> },
          { path: "*", element: <NotFoundPage /> },
        ],
      },
    ],
  },
]);
