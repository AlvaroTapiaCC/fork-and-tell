import SearchIcon from "@mui/icons-material/Search";
import { Alert, Box, Button, List, Stack, Tab, Tabs, TextField, Typography } from "@mui/material";
import { useCallback, useState } from "react";
import { Link as RouterLink, useSearchParams } from "react-router-dom";

import FollowButton from "../components/common/FollowButton.jsx";
import LoadMoreButton from "../components/common/LoadMoreButton.jsx";
import { EmptyState, ErrorState, LoadingState } from "../components/common/StateView.jsx";
import TopBar from "../components/navigation/TopBar.jsx";
import RestaurantListItem from "../components/restaurants/RestaurantListItem.jsx";
import UserListItem from "../components/users/UserListItem.jsx";
import { useSession } from "../contexts/SessionContext.jsx";
import { LIST_STATUS, useCursorList } from "../hooks/useCursorList.js";
import { useDebouncedValue } from "../hooks/useDebouncedValue.js";
import { api } from "../services/apiClient.js";
import { formatHandle } from "../utils/format.js";

const SEARCH_TABS = Object.freeze({ RESTAURANTS: "restaurants", PEOPLE: "people" });
// The backend rejects shorter terms with 422 instead of returning everything.
const MINIMUM_TERM_LENGTH = 2;

function SearchResults({ list, term, renderItem, emptyState }) {
  if (term.length < MINIMUM_TERM_LENGTH) {
    return (
      <Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>
        Escribe al menos {MINIMUM_TERM_LENGTH} caracteres para buscar.
      </Typography>
    );
  }
  if (list.status === LIST_STATUS.LOADING) {
    return <LoadingState label="Buscando…" />;
  }
  if (list.status === LIST_STATUS.ERROR) {
    return <ErrorState error={list.error} onRetry={list.reload} />;
  }
  if (list.items.length === 0) {
    return emptyState;
  }
  return (
    <>
      <Typography variant="subtitle2" component="h2" sx={{ pt: 1 }}>
        Resultados
      </Typography>
      <List sx={{ bgcolor: "background.paper", borderRadius: 3 }} aria-live="polite">
        {list.items.map(renderItem)}
      </List>
      <LoadMoreButton list={list} />
    </>
  );
}

// An empty term resolves immediately to an empty page instead of a request.
function emptyPage() {
  return Promise.resolve({ items: [], next_cursor: null });
}

function RestaurantSearch({ term, isPublishing }) {
  const fetchPage = useCallback(
    ({ cursor, signal }) =>
      term.length < MINIMUM_TERM_LENGTH ? emptyPage() : api.restaurants.search({ q: term, cursor }, { signal }),
    [term],
  );
  const results = useCursorList(fetchPage, [term]);
  const createPath = `/restaurants/new?name=${encodeURIComponent(term)}`;

  return (
    <Stack spacing={2}>
      <SearchResults
        list={results}
        term={term}
        renderItem={(restaurant) => (
          <RestaurantListItem
            key={restaurant.id}
            restaurant={restaurant}
            to={isPublishing ? `/restaurants/${restaurant.id}/activity` : undefined}
          />
        )}
        emptyState={
          <EmptyState
            icon={<SearchIcon fontSize="large" />}
            title="Sin resultados"
            description="No encontramos restaurantes con ese nombre. ¿Quieres crearlo tú?"
            action={
              <Button variant="contained" fullWidth component={RouterLink} to={createPath}>
                Crear restaurante
              </Button>
            }
          />
        }
      />
      {results.items.length > 0 ? (
        <Button variant="contained" component={RouterLink} to={createPath}>
          Crear restaurante
        </Button>
      ) : null}
    </Stack>
  );
}

function PeopleSearch({ term }) {
  const fetchPage = useCallback(
    ({ cursor, signal }) =>
      term.length < MINIMUM_TERM_LENGTH ? emptyPage() : api.users.search({ q: term, cursor }, { signal }),
    [term],
  );
  const results = useCursorList(fetchPage, [term]);
  const { user: viewer } = useSession();

  function setFollowing(handle, isFollowing) {
    results.setItems((people) =>
      people.map((person) => (person.handle === handle ? { ...person, following: isFollowing } : person)),
    );
  }

  return (
    <SearchResults
      list={results}
      term={term}
      renderItem={(person) => {
        // The search also finds the viewer, who cannot follow themselves.
        const isViewer = person.id === viewer?.id;
        return (
          <UserListItem
            key={person.id}
            user={person}
            secondaryText={isViewer ? `${person.name} · Tú` : undefined}
            action={
              isViewer ? null : (
                <FollowButton
                  size="small"
                  isFollowing={person.following}
                  label={formatHandle(person.handle)}
                  onFollow={() => api.users.follow(person.handle)}
                  onUnfollow={() => api.users.unfollow(person.handle)}
                  onChange={(isFollowing) => setFollowing(person.handle, isFollowing)}
                />
              )
            }
          />
        );
      }}
      emptyState={
        <EmptyState
          icon={<SearchIcon fontSize="large" />}
          title="Sin resultados"
          description="No hay personas con un handle parecido."
        />
      }
    />
  );
}

export default function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = searchParams.get("tab") === SEARCH_TABS.PEOPLE ? SEARCH_TABS.PEOPLE : SEARCH_TABS.RESTAURANTS;
  const isPublishing = searchParams.get("intent") === "publish";
  const [term, setTerm] = useState("");
  const debouncedTerm = useDebouncedValue(term.trim());

  function changeTab(_event, newTab) {
    setTerm("");
    setSearchParams({ tab: newTab }, { replace: true });
  }

  return (
    <>
      <TopBar title={isPublishing ? "¿Dónde estás?" : "Buscar"} showBack={isPublishing} />
      <Box sx={{ p: 2 }}>
        <Stack spacing={2}>
          {isPublishing ? <Alert severity="info">Elige el restaurante donde quieres publicar.</Alert> : null}
          {isPublishing ? null : (
            <Tabs value={tab} onChange={changeTab} aria-label="Qué buscar">
              <Tab label="Restaurantes" value={SEARCH_TABS.RESTAURANTS} />
              <Tab label="Personas" value={SEARCH_TABS.PEOPLE} />
            </Tabs>
          )}
          <TextField
            label={tab === SEARCH_TABS.PEOPLE ? "Handle (@usuario)" : "Nombre del restaurante"}
            placeholder={tab === SEARCH_TABS.PEOPLE ? "@usuario" : "Ej. La Picada"}
            value={term}
            onChange={(event) => setTerm(event.target.value)}
            type="search"
            autoComplete="off"
          />
          {tab === SEARCH_TABS.PEOPLE ? (
            <PeopleSearch term={debouncedTerm} />
          ) : (
            <RestaurantSearch term={debouncedTerm} isPublishing={isPublishing} />
          )}
        </Stack>
      </Box>
    </>
  );
}
