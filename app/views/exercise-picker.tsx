"use client";

import { ArrowLeftRight, Check, Plus, Search, Sparkles, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  CUSTOM_CATEGORIES,
  PICKER_CATEGORIES,
  TRACKING_TYPE_OPTIONS,
  activityCatalogItem,
  catalogItemKey,
  customEntryToCatalog,
  findCatalogMatch,
  getCachedExerciseCatalog,
  loadExerciseCatalog,
  normalizeExerciseLookup,
  recentCatalogItems,
  type CatalogExercise,
  type PickerCategory,
} from "../domain/exercise-catalog";
import { lastDoneByKey, usuallyNextKeys, workoutKeys } from "../domain/exercise-suggestions";
import { exerciseIdentity, nameMatchesQuery, nameNearlyMatchesQuery, nameStartsWithQuery } from "../domain/exercise-identity";
import {
  uid,
  type CustomExerciseEntry,
  type ExerciseTrackingType,
  type TrainingState,
  type WorkoutSession,
} from "../domain/training-types";
import { ExerciseThumb } from "./exercise-thumb";
import { FormVideoLink } from "./form-video-link";
import { AddActivityGrid, MoreActivitiesButton } from "./add-activity";
import { CROSSFIT_ITEM } from "../domain/exercise-catalog";
import { OwnActivityForm, ownActivities } from "./own-activity";
import { isUnnamedExercise, swapPreservesLoad } from "../domain/training-workflow";
import { SwitchRow } from "./settings-parts";
import { ChoiceChips } from "./choice-chips";

/** Any exercise but the one being swapped; activities are added, not swapped in. */
const canSwapTo = (item: CatalogExercise, from: string, aliases: TrainingState["exerciseAliases"], ownSlug: string) =>
  !(ownSlug && item.slug === ownSlug) && !item.activityType && item.category !== "Activity" && exerciseIdentity(item.name, aliases) !== exerciseIdentity(from, aliases);

export function ExerciseThumbPreviewDialog({
  item,
  iconStyle = "light",
  onOpenChange,
}: {
  item: { name: string; svg?: string | null; subtitle?: string } | null;
  iconStyle?: "light" | "dark";
  onOpenChange: (open: boolean) => void;
}) {
  const name = item?.name;
  const [steps, setSteps] = useState<{ name: string; lines: readonly string[] } | null>(null);
  useEffect(() => {
    if (!name) return;
    let current = true;
    void Promise.all([import("../domain/how-to"), loadExerciseCatalog()]).then(([{ howTo }, catalog]) => {
      const slug = findCatalogMatch(name, catalog)?.slug;
      if (current) setSteps({ name, lines: slug ? howTo(slug) : [] });
    }).catch(() => { if (current) setSteps(null); });
    return () => { current = false; };
  }, [name]);
  const lines = steps && steps.name === name ? steps.lines : [];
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
            {lines.length > 0 && <ol className="how-to" aria-label="How to">{lines.map((line) => <li key={line}>{line}</li>)}</ol>}
            <FormVideoLink name={item.name} className="form-video-button" />
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** Set when one exercise is chosen to do instead of another. */
export type SwapChoice = { name: string; suggestions: readonly string[]; onSwap: (name: string, machineBusy: boolean) => void; returnFocus?: RefObject<HTMLButtonElement | null> };

export function ExerciseActivityPicker({
  open,
  onOpenChange,
  initialTab,
  title,
  hint,
  state,
  workout = null,
  onAddItems,
  onAddBlankExercise,
  onSaveCustomExercise,
  swap,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialTab: PickerCategory;
  title: string;
  /** Replaces the usual line under the title. */
  hint?: string;
  state: TrainingState;
  /** The workout being built, so the list can start with what usually comes next. */
  workout?: WorkoutSession | null;
  onAddItems: (items: CatalogExercise[]) => void;
  onAddBlankExercise: () => void;
  onSaveCustomExercise: (entry: CustomExerciseEntry) => void;
  swap?: SwapChoice;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open ? (
        <ExerciseActivityPickerContent
          key={initialTab}
          onOpenChange={onOpenChange}
          initialTab={initialTab}
          title={title}
          hint={hint}
          state={state}
          workout={workout}
          onAddItems={onAddItems}
          onAddBlankExercise={onAddBlankExercise}
          onSaveCustomExercise={onSaveCustomExercise}
          swap={swap}
        />
      ) : null}
    </Dialog>
  );
}

function ExerciseActivityPickerContent({
  onOpenChange,
  initialTab,
  title,
  hint,
  state,
  workout,
  onAddItems,
  onAddBlankExercise,
  onSaveCustomExercise,
  swap,
}: {
  onOpenChange: (open: boolean) => void;
  initialTab: PickerCategory;
  title: string;
  /** Replaces the usual line under the title. */
  hint?: string;
  state: TrainingState;
  workout: WorkoutSession | null;
  onAddItems: (items: CatalogExercise[]) => void;
  onAddBlankExercise: () => void;
  onSaveCustomExercise: (entry: CustomExerciseEntry) => void;
  swap?: SwapChoice;
}) {
  const [picked, setPicked] = useState("");
  const [gymBusy, setGymBusy] = useState(true);
  const [creating, setCreating] = useState(false);
  const swapFrom = swap?.name;
  const naming = swap !== undefined && isUnnamedExercise(swap.name);
  const [tiles, setTiles] = useState(initialTab === "Activity");
  const [catalog, setCatalog] = useState<CatalogExercise[]>(() => getCachedExerciseCatalog() ?? []);
  const [loading, setLoading] = useState(() => !getCachedExerciseCatalog());
  const [activeTab, setActiveTab] = useState<PickerCategory>(initialTab);
  const [query, setQuery] = useState("");
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const iconStyle = state.settings.exerciseIconStyle ?? "light";

  // + Custom inline form state
  const [customName, setCustomName] = useState("");
  const [customCategory, setCustomCategory] = useState<string>(() => (initialTab === "Activity" ? "Activity" : "Chest"));
  const [customTracking, setCustomTracking] = useState<ExerciseTrackingType | "tick">(() => (initialTab === "Activity" ? "time" : "weight_reps"));
  const [customSvgSlug, setCustomSvgSlug] = useState<string>("");
  const [iconPickerOpen, setIconPickerOpen] = useState(false);

  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [openedFrom] = useState(() => document.activeElement instanceof HTMLElement && document.activeElement.matches("button") ? document.activeElement : null);
  /** With a keyboard you carry on from the button you opened this with, not from the top of the page. */
  const returnFocus = (event: Event) => {
    const from = swap?.returnFocus?.current ?? openedFrom;
    if (!from?.isConnected) return;
    event.preventDefault();
    from.focus({ preventScroll: true });
  };
  const searchFor = (text: string) => {
    setQuery(text);
    setPicked("");
    // The best matches are first, so a new search always starts at the top.
    listRef.current?.scrollTo({ top: 0, behavior: "instant" });
  };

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

  const aliases = state.exerciseAliases;
  const identity = (name: string) => exerciseIdentity(name, aliases);
  // "Overhead Press" and "Barbell Overhead Press (OHP)" are one lift in the library.
  const ownSlug = useMemo(() => {
    const own = swapFrom ? findCatalogMatch(swapFrom, catalog, state.customExercises ?? [], aliases) : null;
    return own && !own.borrowedPicture ? own.slug : "";
  }, [swapFrom, catalog, state.customExercises, aliases]);
  const allItems = useMemo(() => {
    // An exercise you changed is shown once, your way, and is still found by its other names.
    const twins = new Map(catalog.map((item) => [normalizeExerciseLookup(item.name), item]));
    const own = new Set(customCatalog.map((item) => normalizeExerciseLookup(item.name)));
    const items = [...customCatalog.map((item) => ({ ...item, aliases: twins.get(normalizeExerciseLookup(item.name))?.aliases ?? item.aliases })), ...catalog.filter((item) => !own.has(normalizeExerciseLookup(item.name)))];
    return swapFrom ? items.filter((item) => canSwapTo(item, swapFrom, aliases, ownSlug)) : items;
  }, [customCatalog, catalog, swapFrom, aliases, ownSlug]);

  const recentItems = useMemo(() => {
    const items = recentCatalogItems(state, catalog, 20);
    return swapFrom ? items.filter((item) => canSwapTo(item, swapFrom, aliases, ownSlug)) : items;
  }, [state, catalog, swapFrom, aliases, ownSlug]);

  const suggestionNames = swap?.suggestions.join("|") ?? "";
  const suggested = useMemo(() => suggestionNames.split("|").filter(Boolean).map((name): CatalogExercise => {
    const match = findCatalogMatch(name, catalog, state.customExercises ?? [], aliases);
    return match ? { ...match, name } : { id: `swap-${name}`, slug: "", name, category: "", svg: "", trackingType: "weight_reps", aliases: [] };
  }), [suggestionNames, catalog, state.customExercises, aliases]);

  const filteredItems = useMemo(() => {
    const q = normalizeExerciseLookup(query);
    if (q) {
      const found = (matcher: typeof nameMatchesQuery) => allItems.filter((item) => [item.name, ...item.aliases].some((name) => matcher(name, query)));
      const exact = found(nameMatchesQuery), matches = exact.length ? exact : found(nameNearlyMatchesQuery);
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

  const lastDone = useMemo(() => lastDoneByKey(state, catalog), [state, catalog]);
  const nextKeys = useMemo(() => usuallyNextKeys(state, catalog, workout), [state, catalog, workout]);
  /** The list in named groups: what usually comes next, what you have done, then everything else. */
  const groups = useMemo<{ heading: string; items: CatalogExercise[] }[]>(() => {
    if (normalizeExerciseLookup(query)) return [{ heading: "", items: filteredItems }];
    if (activeTab === "Recent" && swapFrom) {
      const offered = new Set(suggested.map((item) => exerciseIdentity(item.name, aliases)));
      const rest = (recentItems.length ? recentItems : allItems.slice(0, 12)).filter((item) => !offered.has(exerciseIdentity(item.name, aliases)));
      return [{ heading: "Good swaps", items: suggested }, { heading: recentItems.length ? "Recent" : "Popular", items: rest }].filter((group) => group.items.length);
    }
    if (activeTab === "Recent") {
      const here = workoutKeys(state, catalog, workout);
      const recent = recentItems.filter((item) => !here.has(catalogItemKey(item)));
      if (!recent.length) return [{ heading: "Popular", items: allItems.filter((item) => !here.has(catalogItemKey(item))).slice(0, 12) }];
      const byKey = new Map([...allItems, ...recentItems].map((item) => [catalogItemKey(item), item]));
      const next = nextKeys.flatMap((key) => byKey.get(key) ?? []);
      return [
        { heading: "You usually do these next", items: next },
        { heading: "Recent", items: recent.filter((item) => !next.some((shown) => catalogItemKey(shown) === catalogItemKey(item))) },
      ].filter((group) => group.items.length);
    }
    if (activeTab === "All" || activeTab === "+ Custom" || activeTab === "Activity") return [{ heading: "", items: filteredItems }];
    const done = filteredItems.filter((item) => lastDone.has(catalogItemKey(item)));
    if (!done.length) return [{ heading: "", items: filteredItems }];
    return [{ heading: "You have done these", items: done }, { heading: "More", items: filteredItems.filter((item) => !done.includes(item)) }].filter((group) => group.items.length);
  }, [query, activeTab, filteredItems, recentItems, allItems, nextKeys, lastDone, state, catalog, workout, swapFrom, suggested, aliases]);

  const exactMatchExists = useMemo(() => {
    const q = normalizeExerciseLookup(query);
    if (!q) return true;
    return allItems.some(
      (item) =>
        normalizeExerciseLookup(item.name) === q
        || item.aliases.some((a) => normalizeExerciseLookup(a) === q),
    );
  }, [query, allItems]);

  const selectedItems = useMemo(() => {
    // Added in the order they were tapped.
    const byKey = new Map([...recentItems, ...allItems].map((item) => [catalogItemKey(item), item]));
    return selectedKeys.flatMap((key) => byKey.get(key) ?? []);
  }, [selectedKeys, recentItems, allItems]);

  const toggleSelect = (item: CatalogExercise) => {
    const key = catalogItemKey(item);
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
      category: customTracking === "tick" ? "Activity" : customCategory,
      trackingType: customTracking === "tick" ? "time" : customTracking,
      ...(customTracking === "tick" ? { tickOnly: true } : {}),
      svgSlug: customSvgSlug || null,
      updatedAt: new Date().toISOString(),
    };
    onSaveCustomExercise(entry);
    onAddItems([customEntryToCatalog(entry)]);
    onOpenChange(false);
  };

  const ownForm = <OwnActivityForm entry={null} entries={ownActivities(state.customExercises)} iconStyle={iconStyle} onCancel={() => setCreating(false)} onSave={(entry) => { onSaveCustomExercise(entry); onAddItems([customEntryToCatalog(entry)]); onOpenChange(false); }} />;
  if (tiles) return (
    <DialogContent onOpenAutoFocus={(event) => event.preventDefault()} onCloseAutoFocus={returnFocus} className="picker-sheet flex flex-col gap-0 overflow-hidden border-white/10 bg-[#171916] p-0 text-white sm:max-w-lg">
      <DialogHeader className="shrink-0 px-4 pt-4 pb-2 text-left">
        <DialogTitle className="pr-8 text-xl font-extrabold">{creating ? "New activity" : title}</DialogTitle>
        <DialogDescription className="text-white/65">{creating ? "It is added to this workout and gets its own button for next time." : "Tap one to add it."}</DialogDescription>
      </DialogHeader>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
        {creating ? ownForm : <AddActivityGrid onNew={() => setCreating(true)} own={ownActivities(state.customExercises)} onChooseOwn={(entry) => { onAddItems([customEntryToCatalog(entry)]); onOpenChange(false); }} workouts={state.workouts} settings={state.settings} iconStyle={iconStyle} onChoose={(type, crossfit) => { onAddItems([crossfit ? CROSSFIT_ITEM : activityCatalogItem(type)]); onOpenChange(false); }} />}
      </div>
      {!creating && <MoreActivitiesButton onClick={() => setTiles(false)} />}
    </DialogContent>
  );

  return (
      <DialogContent
        onOpenAutoFocus={(event) => event.preventDefault()}
        onCloseAutoFocus={returnFocus}
        className="picker-sheet flex flex-col gap-0 overflow-hidden border-white/10 bg-[#171916] p-0 text-white sm:max-w-lg"
      >
        <DialogHeader className="shrink-0 border-b border-white/8 px-4 pt-4 pb-3">
          <DialogTitle className="pr-8 text-xl font-extrabold">{title}</DialogTitle>
          <DialogDescription className="text-white/65">
            {naming ? "Tap the one you are doing." : swap ? `Your remaining sets move over. Sets you finished stay under ${swap.name}.` : hint ?? "Tap a name to add it, or tap + to pick several."}
          </DialogDescription>
          <div className="relative mt-2">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-white/60" aria-hidden="true" />
            <Input
              ref={searchRef}
              value={query}
              onChange={(event) => searchFor(event.target.value)}
              placeholder={swap ? "Search exercises" : "Search exercises or activities"}
              aria-label={swap ? "Search exercises" : "Search exercises and activities"}
              className="min-h-11 border-white/12 bg-black/30 pr-11 pl-9 text-base text-white placeholder:text-white/60"
            />
            {query && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => searchFor("")}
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
              {PICKER_CATEGORIES.filter((category) => !swap || (category !== "Activity" && category !== "+ Custom")).map((category) => {
                const active = activeTab === category;
                return (
                  <button
                    key={category}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => { setActiveTab(category); listRef.current?.scrollTo({ top: 0, behavior: "instant" }); }}
                    className={`min-h-11 shrink-0 rounded-full border px-3.5 text-xs font-bold whitespace-nowrap transition-colors ${
                      active
                        ? "border-[var(--lime)] bg-[var(--lime)] text-black"
                        : "border-white/12 bg-white/[0.04] text-white/80 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    {category === "Recent" ? "For you" : category === "+ Custom" ? "Create" : category}
                  </button>
                );
              })}
            </div>
          )}
        </DialogHeader>

        <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
          {query.trim() && !exactMatchExists && !(swap && identity(query) === identity(swap.name)) && (
            <Button
              type="button"
              variant="outline"
              onClick={() => swap ? setPicked(query.trim()) : openCustomWithQuery(query.trim())}
              className="mb-3 min-h-11 w-full justify-start border-[var(--lime)]/40 bg-[var(--lime)]/10 text-[var(--lime)] hover:bg-[var(--lime)]/20"
            >
              <Plus className="size-4 shrink-0" />
              <span className="truncate">{swap ? "Use" : "Create"} &ldquo;{query.trim()}&rdquo;{swap ? "" : " as Custom"}</span>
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
                  className="soft-field mt-1.5"
                />
              </label>
              <ChoiceChips label="Category" value={customCategory} options={CUSTOM_CATEGORIES.map((category) => [category as string, category] as const)} onChange={setCustomCategory} />
              <ChoiceChips label="What do you write down?" value={customTracking} onChange={setCustomTracking}
                options={[...TRACKING_TYPE_OPTIONS.map((option) => [option.value as ExerciseTrackingType | "tick", option.short] as const), ["tick", "Nothing, just tick it off"] as const]} />
              <div className="rounded-2xl bg-[var(--card-fill)] p-3">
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
                      className={`flex min-h-12 flex-col items-center justify-center rounded-xl border p-1.5 text-xs font-bold ${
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
                <h3 className="picker-heading">Your custom exercises</h3>
              )}
            </div>
          ) : null}

          {loading && catalog.length === 0 ? (
            <p className="py-8 text-center text-sm text-white/55">Loading exercise library…</p>
          ) : filteredItems.length === 0 && activeTab !== "+ Custom" ? (
            <p className="py-8 text-center text-sm text-white/55">No matching exercises found.</p>
          ) : (
            <div>
              {groups.map((group) => (
                <section key={group.heading || "all"} aria-label={group.heading || undefined}>
                  {group.heading && <h3 className="picker-heading">{group.heading}</h3>}
                  <div className="picker-list">
                    {group.items.map((item) => {
                      const key = catalogItemKey(item);
                      const isSelected = swap ? Boolean(picked) && identity(item.name) === identity(picked) : selectedKeys.includes(key);
                      const last = lastDone.get(key);
                      return (
                        <div key={key} className={`picker-row${isSelected ? " is-selected" : ""}`}>
                          <button type="button" className="picker-row-main" aria-label={swap ? item.name : undefined} aria-pressed={swap ? isSelected : undefined} onClick={() => { if (swap) { setPicked(item.name); return; } onAddItems([item]); onOpenChange(false); }}>
                            <ExerciseThumb name={item.name} svg={item.svg} size={64} iconStyle={iconStyle} />
                            <span>
                              <strong>{item.name}</strong>
                              <small>{last ? `Last: ${last}` : item.category === "Activity" ? "Activity" : lastDone.has(key) ? "Done before" : `${item.category === "Recent" || !item.category ? "" : `${item.category} · `}Not done yet`}</small>
                            </span>
                          </button>
                          {swap ? <span aria-hidden="true" className="picker-row-dot">{isSelected && <Check />}</span> : <button type="button" role="checkbox" aria-checked={isSelected} aria-label={`Select ${item.name}`} className="picker-row-check" onClick={() => toggleSelect(item)}>
                            <span>{isSelected ? <Check aria-hidden="true" /> : <Plus aria-hidden="true" />}</span>
                          </button>}
                        </div>
                      );
                    })}
                  </div>
                </section>
              ))}
              {!swap && activeTab === "Recent" && !query.trim() && (
                <button type="button" className="start-second" onClick={() => { onAddBlankExercise(); onOpenChange(false); }}><Plus aria-hidden="true" /> Blank exercise</button>
              )}
            </div>
          )}
        </div>

        {swap && picked && (
          <div className="picker-footer swap-footer">
            {!naming && <p>{swapPreservesLoad(swap.name, picked) ? "Your planned weights carry over." : "Different equipment, so you enter the weight."}</p>}
            {!naming && <SwitchRow label="The machine was busy" note={`Keeps ${swap.name} in future plans.`} checked={gymBusy} onChange={setGymBusy} />}
            <Button type="button" aria-label={naming ? "Use exercise" : "Swap exercise"} onClick={() => swap.onSwap(picked, gymBusy)} className="today-main-button">{naming ? <Check aria-hidden="true" /> : <ArrowLeftRight aria-hidden="true" />} <span className="truncate">{naming ? "Use" : "Swap to"} {picked}</span></Button>
          </div>
        )}
        {!swap && selectedItems.length > 0 && (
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
              Add {selectedItems.length} {selectedItems.length === 1 ? "exercise" : "exercises"}
            </Button>
          </div>
        )}
      </DialogContent>
  );
}
