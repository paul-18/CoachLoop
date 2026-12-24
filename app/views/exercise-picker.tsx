"use client";

import { Check, Plus, Search, Sparkles, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import {
  CUSTOM_CATEGORIES,
  PICKER_CATEGORIES,
  TRACKING_TYPE_OPTIONS,
  customEntryToCatalog,
  exerciseSvgUrl,
  getCachedExerciseCatalog,
  loadExerciseCatalog,
  normalizeExerciseLookup,
  recentCatalogItems,
  trackingShortLabel,
  type CatalogExercise,
  type PickerCategory,
} from "../domain/exercise-catalog";
import { nameMatchesQuery, nameStartsWithQuery } from "../domain/exercise-identity";
import {
  uid,
  type CustomExerciseEntry,
  type ExerciseTrackingType,
  type TrainingState,
} from "../domain/training-types";

function initialsForName(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "EX";
  if (words.length === 1) return words[0]!.slice(0, 2).toUpperCase();
  return `${words[0]![0] ?? ""}${words[1]![0] ?? ""}`.toUpperCase();
}

export function ExerciseThumb({
  name,
  svg,
  size = 64,
  iconStyle = "light",
  className = "",
}: {
  name: string;
  svg?: string | null;
  size?: number;
  iconStyle?: "light" | "dark";
  className?: string;
}) {
  const url = exerciseSvgUrl(svg);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const showImage = Boolean(url) && failedUrl !== url;
  const tileClass = showImage && iconStyle === "light"
    ? "border-black/10 bg-[#f2f3ee]"
    : "border-white/10 bg-white/[0.04]";

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-xl border ${tileClass} ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      {showImage ? (
        <img
          src={url!}
          alt=""
          width={size}
          height={size}
          loading="lazy"
          decoding="async"
          onError={() => setFailedUrl(url)}
          className={`exercise-thumb ${iconStyle === "dark" ? "exercise-thumb-dark" : ""} h-full w-full p-1`}
        />
      ) : (
        <span
          className="font-black tracking-tight text-[var(--lime)]"
          style={{ fontSize: Math.max(11, Math.round(size * 0.3)) }}
        >
          {initialsForName(name)}
        </span>
      )}
    </span>
  );
}

export function ExerciseThumbPreviewDialog({
  item,
  iconStyle = "light",
  onOpenChange,
}: {
  item: { name: string; svg?: string | null; subtitle?: string } | null;
  iconStyle?: "light" | "dark";
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={Boolean(item)} onOpenChange={onOpenChange}>
      <DialogContent className="border-white/10 bg-[#171916] text-white sm:max-w-xs">
        <DialogHeader>
          <DialogTitle className="pr-8 text-base">{item?.name ?? "Exercise"}</DialogTitle>
          <DialogDescription className="text-white/60">
            {item?.subtitle || "Exercise form illustration"}
          </DialogDescription>
        </DialogHeader>
        {item && (
          <div className="flex flex-col items-center gap-3 py-2">
            <ExerciseThumb name={item.name} svg={item.svg} size={200} iconStyle={iconStyle} className="rounded-2xl p-3" />
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function ExerciseActivityPicker({
  open,
  onOpenChange,
  initialTab,
  title,
  state,
  onAddItems,
  onAddBlankExercise,
  onSaveCustomExercise,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialTab: PickerCategory;
  title: string;
  state: TrainingState;
  onAddItems: (items: CatalogExercise[]) => void;
  onAddBlankExercise: () => void;
  onSaveCustomExercise: (entry: CustomExerciseEntry) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open ? (
        <ExerciseActivityPickerContent
          key={initialTab}
          onOpenChange={onOpenChange}
          initialTab={initialTab}
          title={title}
          state={state}
          onAddItems={onAddItems}
          onAddBlankExercise={onAddBlankExercise}
          onSaveCustomExercise={onSaveCustomExercise}
        />
      ) : null}
    </Dialog>
  );
}

function ExerciseActivityPickerContent({
  onOpenChange,
  initialTab,
  title,
  state,
  onAddItems,
  onAddBlankExercise,
  onSaveCustomExercise,
}: {
  onOpenChange: (open: boolean) => void;
  initialTab: PickerCategory;
  title: string;
  state: TrainingState;
  onAddItems: (items: CatalogExercise[]) => void;
  onAddBlankExercise: () => void;
  onSaveCustomExercise: (entry: CustomExerciseEntry) => void;
}) {
  const [catalog, setCatalog] = useState<CatalogExercise[]>(() => getCachedExerciseCatalog() ?? []);
  const [loading, setLoading] = useState(() => !getCachedExerciseCatalog());
  const [activeTab, setActiveTab] = useState<PickerCategory>(initialTab);
  const [query, setQuery] = useState("");
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const iconStyle = state.settings.exerciseIconStyle ?? "light";

  // + Custom inline form state
  const [customName, setCustomName] = useState("");
  const [customCategory, setCustomCategory] = useState<string>(() => (initialTab === "Activity" ? "Activity" : "Chest"));
  const [customTracking, setCustomTracking] = useState<ExerciseTrackingType>(() => (initialTab === "Activity" ? "time" : "weight_reps"));
  const [customSvgSlug, setCustomSvgSlug] = useState<string>("");
  const [iconPickerOpen, setIconPickerOpen] = useState(false);

  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (getCachedExerciseCatalog()) return;
    let active = true;
    void loadExerciseCatalog().then((items) => {
      if (!active) return;
      setCatalog(items);
      setLoading(false);
    });
    return () => { active = false; };
  }, []);

  const customCatalog = useMemo(
    () => (state.customExercises ?? []).filter((e) => !e.deletedAt).map(customEntryToCatalog),
    [state.customExercises],
  );

  const allItems = useMemo(() => [...customCatalog, ...catalog], [customCatalog, catalog]);

  const recentItems = useMemo(
    () => recentCatalogItems(state, catalog, 20),
    [state, catalog],
  );

  const filteredItems = useMemo(() => {
    const q = normalizeExerciseLookup(query);
    if (q) {
      const matches = allItems.filter((item) =>
        nameMatchesQuery(item.name, query) || item.aliases.some((alias) => nameMatchesQuery(alias, query)),
      );
      const isClose = (item: CatalogExercise) => [item.name, ...item.aliases].some((name) => nameStartsWithQuery(name, query));
      return [...matches.filter(isClose), ...matches.filter((item) => !isClose(item))];
    }
    if (activeTab === "Recent") {
      return recentItems.length > 0 ? recentItems : allItems.slice(0, 12);
    }
    if (activeTab === "All") return allItems;
    if (activeTab === "+ Custom") return customCatalog;
    return allItems.filter((item) => item.category === activeTab);
  }, [query, activeTab, allItems, recentItems, customCatalog]);

  const exactMatchExists = useMemo(() => {
    const q = normalizeExerciseLookup(query);
    if (!q) return true;
    return allItems.some(
      (item) =>
        normalizeExerciseLookup(item.name) === q
        || item.aliases.some((a) => normalizeExerciseLookup(a) === q),
    );
  }, [query, allItems]);

  const itemKey = (item: CatalogExercise) => `${item.isCustom ? "c" : "b"}:${item.slug || normalizeExerciseLookup(item.name)}`;

  const selectedItems = useMemo(() => {
    // Added in the order they were tapped.
    const byKey = new Map(allItems.map((item) => [itemKey(item), item]));
    return selectedKeys.flatMap((key) => byKey.get(key) ?? []);
  }, [selectedKeys, allItems]);

  const toggleSelect = (item: CatalogExercise) => {
    const key = itemKey(item);
    setSelectedKeys((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  };

  const openCustomWithQuery = (prefill: string) => {
    setCustomName(prefill);
    // The form only shows with an empty search.
    setQuery("");
    setCustomCategory(initialTab === "Activity" ? "Activity" : "Chest");
    setCustomTracking(initialTab === "Activity" ? "time" : "weight_reps");
    setActiveTab("+ Custom");
  };

  const handleSaveCustom = () => {
    const trimmed = customName.trim();
    if (!trimmed) return;
    const entry: CustomExerciseEntry = {
      id: uid("cex"),
      name: trimmed,
      category: customCategory,
      trackingType: customTracking,
      svgSlug: customSvgSlug || null,
      updatedAt: new Date().toISOString(),
    };
    onSaveCustomExercise(entry);
    onAddItems([customEntryToCatalog(entry)]);
    onOpenChange(false);
  };

  return (
      <DialogContent
        onOpenAutoFocus={(event) => event.preventDefault()}
        className="flex max-h-[88dvh] flex-col gap-0 overflow-hidden border-white/10 bg-[#171916] p-0 text-white sm:max-w-lg"
      >
        <DialogHeader className="shrink-0 border-b border-white/8 px-4 pt-4 pb-3">
          <DialogTitle className="pr-8">{title}</DialogTitle>
          <DialogDescription className="text-xs text-white/60">
            Tap any item to add immediately, or check multiple to add together.
          </DialogDescription>
          <div className="relative mt-2">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-white/45" aria-hidden="true" />
            <Input
              ref={searchRef}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search 115+ exercises, aliases, or activities…"
              aria-label="Search exercises and activities"
              className="min-h-11 border-white/12 bg-black/30 pr-11 pl-9 text-base text-white placeholder:text-white/45"
            />
            {query && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setQuery("")}
                className="absolute top-1/2 right-0 flex size-11 -translate-y-1/2 items-center justify-center rounded-lg text-white/55 hover:bg-white/10 hover:text-white"
              >
                <X className="size-4" />
              </button>
            )}
          </div>
          {!query.trim() && (
            <div
              className="picker-category-strip mt-2.5 flex gap-1.5 overflow-x-auto pb-0.5"
              role="tablist"
              aria-label="Exercise categories"
            >
              {PICKER_CATEGORIES.map((category) => {
                const active = activeTab === category;
                return (
                  <button
                    key={category}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveTab(category)}
                    className={`min-h-11 shrink-0 rounded-full border px-3.5 text-xs font-bold whitespace-nowrap transition-colors ${
                      active
                        ? "border-[var(--lime)] bg-[var(--lime)] text-black"
                        : "border-white/12 bg-white/[0.04] text-white/80 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    {category}
                  </button>
                );
              })}
            </div>
          )}
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
          {query.trim() && !exactMatchExists && (
            <Button
              type="button"
              variant="outline"
              onClick={() => openCustomWithQuery(query.trim())}
              className="mb-3 min-h-11 w-full justify-start border-[var(--lime)]/40 bg-[var(--lime)]/10 text-[var(--lime)] hover:bg-[var(--lime)]/20"
            >
              <Plus className="size-4 shrink-0" />
              <span className="truncate">Create &ldquo;{query.trim()}&rdquo; as Custom</span>
            </Button>
          )}

          {activeTab === "+ Custom" && !query.trim() ? (
            <div className="space-y-3 pb-2">
              <label className="field-label block">
                Exercise or activity name
                <Input
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder="e.g. Jefferson Curl, Zercher Squat…"
                  aria-label="Custom exercise name"
                  className="mt-1.5 min-h-11 border-white/12 bg-black/30 text-base text-white"
                />
              </label>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="field-label block">
                  Category
                  <NativeSelect
                    value={customCategory}
                    onChange={(e) => setCustomCategory(e.target.value)}
                    aria-label="Custom exercise category"
                    className="mt-1.5 min-h-11 border-white/12 bg-black/30 text-base text-white"
                  >
                    {CUSTOM_CATEGORIES.map((cat) => (
                      <NativeSelectOption key={cat} value={cat}>{cat}</NativeSelectOption>
                    ))}
                  </NativeSelect>
                </label>
                <label className="field-label block">
                  Tracking type
                  <NativeSelect
                    value={customTracking}
                    onChange={(e) => setCustomTracking(e.target.value as ExerciseTrackingType)}
                    aria-label="Custom exercise tracking type"
                    className="mt-1.5 min-h-11 border-white/12 bg-black/30 text-base text-white"
                  >
                    {TRACKING_TYPE_OPTIONS.map((opt) => (
                      <NativeSelectOption key={opt.value} value={opt.value}>{opt.short}</NativeSelectOption>
                    ))}
                  </NativeSelect>
                </label>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.025] p-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <ExerciseThumb name={customName || "Custom"} svg={customSvgSlug || null} size={48} iconStyle={iconStyle} />
                    <div>
                      <p className="text-sm font-bold text-white">{customSvgSlug ? "Selected library icon" : "Initials badge (default)"}</p>
                      <p className="text-xs text-white/55">Optional: choose any pack illustration</p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setIconPickerOpen((prev) => !prev)}
                    className="min-h-11 border-white/12 bg-black/25 text-white"
                  >
                    {iconPickerOpen ? "Hide icons" : "Pick icon"}
                  </Button>
                </div>
                {iconPickerOpen && (
                  <div className="mt-3 grid max-h-48 grid-cols-4 gap-2 overflow-y-auto pt-1 sm:grid-cols-5">
                    <button
                      type="button"
                      onClick={() => setCustomSvgSlug("")}
                      className={`flex min-h-12 flex-col items-center justify-center rounded-xl border p-1.5 text-[11px] font-bold ${
                        !customSvgSlug ? "border-[var(--lime)] bg-[var(--lime)]/15 text-[var(--lime)]" : "border-white/10 bg-black/20 text-white/70"
                      }`}
                    >
                      Initials
                    </button>
                    {catalog.filter((c) => Boolean(c.svg)).map((item) => {
                      const active = customSvgSlug === item.slug;
                      return (
                        <button
                          key={item.slug}
                          type="button"
                          title={item.name}
                          aria-label={`Use ${item.name} icon`}
                          onClick={() => setCustomSvgSlug(item.slug)}
                          className={`flex items-center justify-center rounded-xl border p-1 ${
                            active ? "border-[var(--lime)] bg-[var(--lime)]/15" : "border-white/10 bg-black/20"
                          }`}
                        >
                          <ExerciseThumb name={item.name} svg={item.svg} size={44} iconStyle={iconStyle} className={iconStyle === "dark" ? "border-0 bg-transparent" : ""} />
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
              <Button
                type="button"
                disabled={!customName.trim()}
                onClick={handleSaveCustom}
                className="min-h-11 w-full bg-[var(--lime)] font-bold text-black hover:bg-[var(--lime)]/90"
              >
                <Sparkles className="size-4" /> Save &amp; add to workout
              </Button>
              {customCatalog.length > 0 && (
                <div className="pt-2">
                  <p className="mb-2 text-xs font-bold tracking-wide text-white/55 uppercase">Your custom exercises</p>
                </div>
              )}
            </div>
          ) : null}

          {activeTab === "Recent" && !query.trim() && (
            <div className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-white/8 bg-white/[0.02] px-3 py-2">
              <p className="text-xs text-white/65">
                {recentItems.length > 0
                  ? "Recently logged movements"
                  : "No recent history yet — showing popular picks below."}
              </p>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  onAddBlankExercise();
                  onOpenChange(false);
                }}
                className="min-h-11 shrink-0 text-xs font-bold text-[var(--lime)] hover:bg-[var(--lime)]/10"
              >
                <Plus className="size-3.5" /> Blank exercise
              </Button>
            </div>
          )}

          {loading && catalog.length === 0 ? (
            <p className="py-8 text-center text-sm text-white/55">Loading exercise library…</p>
          ) : filteredItems.length === 0 && activeTab !== "+ Custom" ? (
            <p className="py-8 text-center text-sm text-white/55">No matching exercises found.</p>
          ) : (
            <div className="space-y-2">
              {filteredItems.map((item) => {
                const key = itemKey(item);
                const isSelected = selectedKeys.includes(key);
                return (
                  <div
                    key={key}
                    className={`flex items-center gap-2.5 rounded-2xl border p-2 transition-colors ${
                      isSelected
                        ? "border-[var(--lime)]/55 bg-[var(--lime)]/10"
                        : "border-white/8 bg-white/[0.025] hover:bg-white/[0.05]"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onAddItems([item]);
                        onOpenChange(false);
                      }}
                      className="flex min-h-[64px] min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      <ExerciseThumb name={item.name} svg={item.svg} size={64} iconStyle={iconStyle} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-white">{item.name}</p>
                        <p className="mt-0.5 truncate text-xs text-white/55">
                          {item.category} · {trackingShortLabel(item.trackingType)}
                          {item.isCustom ? " · Custom" : ""}
                        </p>
                      </div>
                    </button>
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={isSelected}
                      aria-label={`Select ${item.name}`}
                      onClick={() => toggleSelect(item)}
                      className={`flex size-11 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                        isSelected
                          ? "border-[var(--lime)] bg-[var(--lime)] text-black"
                          : "border-white/15 bg-black/25 text-white/50 hover:text-white"
                      }`}
                    >
                      {isSelected ? <Check className="size-4 stroke-[2.5]" /> : <Plus className="size-4" />}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {selectedItems.length > 0 && (
          <div className="flex shrink-0 items-center justify-between gap-3 border-t border-white/10 bg-[#141613] px-4 py-3">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setSelectedKeys([])}
              className="min-h-11 text-white/70 hover:text-white"
            >
              Clear ({selectedItems.length})
            </Button>
            <Button
              type="button"
              onClick={() => {
                onAddItems(selectedItems);
                onOpenChange(false);
              }}
              className="min-h-11 flex-1 bg-[var(--lime)] font-bold text-black hover:bg-[var(--lime)]/90"
            >
              Add {selectedItems.length} {selectedItems.length === 1 ? "item" : "items"}
            </Button>
          </div>
        )}
      </DialogContent>
  );
}
