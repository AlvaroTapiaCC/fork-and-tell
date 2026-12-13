import SearchIcon from "@mui/icons-material/Search";
import { Box, Stack, Tab, Tabs, TextField, Typography } from "@mui/material";
import { useCallback, useState } from "react";
import { useSearchParams } from "react-router-dom";

import FollowButton from "../components/common/FollowButton.jsx";
import SearchResults from "../components/common/SearchResults.jsx";
import { EmptyState } from "../components/common/StateView.jsx";
import TopBar from "../components/navigation/TopBar.jsx";
import RestaurantSearch from "../components/restaurants/RestaurantSearch.jsx";
import RestaurantsHome from "../components/restaurants/RestaurantsHome.jsx";
import ActiveInFeed from "../components/users/ActiveInFeed.jsx";
import UserListItem from "../components/users/UserListItem.jsx";
import { useSession } from "../contexts/SessionContext.jsx";
import { useCursorList } from "../hooks/useCursorList.js";
import { useDebouncedValue } from "../hooks/useDebouncedValue.js";
import { api } from "../services/apiClient.js";
import { formatHandle } from "../utils/format.js";
import { emptyPage, MINIMUM_TERM_LENGTH } from "../utils/search.js";

const SEARCH_TABS = Object.freeze({ RESTAURANTS: "restaurants", PEOPLE: "people" });

const SHORT_TERM_HINT = (
  <Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>
    Escribe al menos {MINIMUM_TERM_LENGTH} caracteres para buscar.
  </Typography>
);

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
      shortTermHint={<ActiveInFeed fallback={SHORT_TERM_HINT} />}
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
  const [term, setTerm] = useState("");
  const debouncedTerm = useDebouncedValue(term.trim());

  function changeTab(_event, newTab) {
    setTerm("");
    setSearchParams({ tab: newTab }, { replace: true });
  }

  return (
    <>
      <TopBar title="Buscar" />
      <Box sx={{ p: 2 }}>
        <Stack spacing={2}>
          <Tabs value={tab} onChange={changeTab} variant="fullWidth" aria-label="Qué buscar">
            <Tab label="Restaurantes" value={SEARCH_TABS.RESTAURANTS} />
            <Tab label="Personas" value={SEARCH_TABS.PEOPLE} />
          </Tabs>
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
            <RestaurantSearch term={debouncedTerm} shortTermHint={<RestaurantsHome />} hintOffersCreate />
          )}
        </Stack>
      </Box>
    </>
  );
}
