"use client";

import {
  ClearFiltersButton,
  FilterPill,
  SearchPill,
} from "@/components/filter-pills";
import {
  hasActiveAdminArticlesFilters,
  type AdminArticlesFilters,
} from "../lib/admin-articles-filters";
import {
  ARTICLE_STATUSES,
  articleStatusLabel,
  type ArticleStatus,
} from "../lib/articles";
import { useDebouncedSearch } from "../lib/use-debounced-search";

type AdminArticlesToolbarProps = {
  filters: AdminArticlesFilters;
  onChange: (changes: Partial<Omit<AdminArticlesFilters, "page">>) => void;
  onClear: () => void;
};

const STATUS_OPTIONS = ARTICLE_STATUSES.map((status) => ({
  value: status,
  label: articleStatusLabel(status),
}));

export function AdminArticlesToolbar({
  filters,
  onChange,
  onClear,
}: AdminArticlesToolbarProps) {
  const [q, setQ] = useDebouncedSearch(filters.q, (next) =>
    onChange({ q: next }),
  );

  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <SearchPill
        label="Buscar por título"
        placeholder="buscar por título"
        value={q}
        onChange={setQ}
      />

      <FilterPill
        label="Status"
        allLabel="Todos os status"
        options={STATUS_OPTIONS}
        value={filters.status}
        onChange={(status) =>
          onChange({ status: status as ArticleStatus | null })
        }
      />

      {hasActiveAdminArticlesFilters(filters) && (
        <ClearFiltersButton onClick={onClear} />
      )}
    </div>
  );
}
