"use client";
import { ArrowLeftRight, BarChart3, Bot, CalendarDays, Camera, Check, ChevronRight, Clipboard, ClipboardCheck, Compass, Copy, DatabaseBackup, Dumbbell, Eye, FileJson, Flame, FlaskConical, Hand, History, Info, LayoutGrid, Layers, Lightbulb, ListChecks, MapPin, MessageCircle, MoreHorizontal, NotebookText, Palette, PersonStanding, Play, Plus, Repeat, Scale, Search, Share, SlidersHorizontal, Smartphone, Sparkles, Target, Timer, UserRound, WifiOff, Wrench, X, type LucideIcon } from "lucide-react";
import { GUIDE_GROUPS, guideTopic, searchGuide, type GuidePicture, type GuideTopic, type GuideTopicId } from "../domain/guide";
import { ExerciseThumb } from "./exercise-thumb";
import { SettingsGroup, SettingsRow } from "./settings-parts";
import { navItems } from "./shared";

const ICONS: Record<GuideTopicId, LucideIcon> = {
  tabs: Compass, coach: Bot, "ai-week": CalendarDays, "ai-results": MessageCircle, "ai-gym": MapPin, "ai-include": Eye, "ai-options": SlidersHorizontal, "ai-templates": NotebookText, "ai-photo": Camera, "ai-fix": Wrench, workout: Dumbbell, activity: Timer, ai: Sparkles, set: ListChecks, swap: ArrowLeftRight, superset: Layers, form: PersonStanding, boxes: ClipboardCheck, template: Repeat,
  progress: BarChart3, history: History, streak: Flame, "about-you": UserRound, units: Scale, buttons: LayoutGrid, colors: Palette, backup: DatabaseBackup, phone: Smartphone, offline: WifiOff,
};
const ROW_ICONS = { goals: Target, you: UserRound, defaults: Dumbbell, colors: Palette, visible: LayoutGrid, backup: DatabaseBackup, about: Info } as const;
const BUTTON_ICONS = { play: Play, plus: Plus, copy: Copy, paste: Clipboard, file: FileJson } as const;

/** Small copies of the real buttons. They follow the chosen colors, and screen readers skip them: the words beside them say the same. */
function Picture({ picture }: { picture: GuidePicture }) {
  const tap = (on: boolean) => on ? "is-tap" : undefined;
  let drawing;
  if (picture.kind === "button") {
    const Icon = picture.icon ? BUTTON_ICONS[picture.icon] : null;
    drawing = <span className={`guide-button is-tap${picture.quiet ? " is-quiet" : ""}`}>{Icon && <Icon />}{picture.label}</span>;
  } else if (picture.kind === "tab") {
    drawing = <span className="guide-tabs">{navItems.map(({ value, label, icon: Icon }) => <span key={value} className={value === picture.tab ? "is-on" : undefined}><Icon />{label}</span>)}</span>;
  } else if (picture.kind === "set") {
    drawing = <span className="guide-set"><b className={tap(picture.tap === "number")}>1</b><i className={tap(picture.tap === "boxes")}><span>135</span><span>8</span></i><em className={`${picture.done ? "is-done" : ""}${picture.tap === "check" ? " is-tap" : ""}`}><Check /></em></span>;
  } else if (picture.kind === "exercise") {
    drawing = <span className="guide-exercise"><span className={tap(picture.tap === "picture")}><ExerciseThumb name="Bench press" svg="bench-press" size={40} /></span><strong>Bench Press</strong><span className={tap(picture.tap === "swap")}><ArrowLeftRight /></span><span className={tap(picture.tap === "dots")}><MoreHorizontal /></span></span>;
  } else if (picture.kind === "menu") {
    drawing = <span className="guide-menu">{picture.items.map((item, index) => <span key={item} className={tap(index === picture.tap)}>{item}</span>)}</span>;
  } else if (picture.kind === "row") {
    const Icon = ROW_ICONS[picture.icon], save = picture.icon === "backup" && picture.label !== "Backup and restore";
    drawing = <span className={`guide-row${save ? "" : " is-tap"}`}><span className="settings-row-icon"><Icon /></span><span>{picture.label}</span>{save ? <span className="guide-button is-tap">Save</span> : <ChevronRight />}</span>;
  } else if (picture.kind === "chips") {
    drawing = <span className="guide-chips">{picture.items.map((item, index) => <span key={item} className={index === picture.on ? "is-on" : undefined}>{item}</span>)}</span>;
  } else if (picture.kind === "streak") {
    drawing = <span className="guide-streak is-tap"><Flame /><b>6w</b> · 3 of 3 days</span>;
  } else {
    drawing = <span className="guide-share is-tap"><Share /></span>;
  }
  return <div className="guide-picture" aria-hidden="true">{drawing}</div>;
}

export function GuideHome({ query, onQuery, onOpen, onShow }: { query: string; onQuery: (query: string) => void; onOpen: (topic: GuideTopicId) => void; onShow?: (topic: GuideTopicId) => void }) {
  const found = searchGuide(query), searching = query.trim().length > 0;
  const row = (topic: GuideTopic) => <SettingsRow key={topic.id} id={`guide-${topic.id}`} icon={ICONS[topic.id]} label={topic.title} onOpen={() => onOpen(topic.id)} />;
  return <>
    <div className="guide-search">
      <Search aria-hidden="true" />
      <input type="text" inputMode="search" enterKeyHint="search" autoComplete="off" autoCorrect="off" aria-label="Search the guide" placeholder="What do you want to do?" value={query} onChange={(event) => onQuery(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} />
      {searching && <button type="button" aria-label="Clear search" onClick={() => onQuery("")}><X aria-hidden="true" /></button>}
    </div>
    {searching
      ? <div role="status" aria-live="polite">{found.length ? <SettingsGroup title={found.length === 1 ? "1 answer" : `${found.length} answers`}>{found.map(row)}</SettingsGroup> : <p className="guide-none">Nothing found. Try one word, such as “rest” or “backup”.</p>}</div>
      : <>
        {onShow && <section className="guide-hero" aria-label="New here?">
          <h2>New here?</h2>
          <p>Do a practice workout. It takes about a minute, and nothing goes into your log.</p>
          <button type="button" className="start-main" onClick={() => onShow("workout")}><Hand aria-hidden="true" /> Start practice</button>
        </section>}
        {GUIDE_GROUPS.map((group) => <SettingsGroup key={group.title} title={group.title}>{group.topics.map((id) => row(guideTopic(id)))}</SettingsGroup>)}
      </>}
  </>;
}

export function GuideTopicPage({ id, onOpen, onShow }: { id: GuideTopicId; onOpen: (topic: GuideTopicId) => void; onShow?: (topic: GuideTopicId) => void }) {
  const topic = guideTopic(id);
  const group = GUIDE_GROUPS.find((item) => item.topics.includes(id))!;
  // The ones that come next in its group, and then around to the first.
  const at = group.topics.indexOf(id), more = [...group.topics.slice(at + 1), ...group.topics.slice(0, at)].slice(0, 3);
  const List = topic.list ? "ul" : "ol";
  return <>
    <List className={`guide-steps${topic.list ? " is-list" : ""}`}>{topic.steps.map((step, index) => <li key={step.title}>
      {!topic.list && <span className="guide-number" aria-hidden="true">{index + 1}</span>}
      <div><h2>{step.title}</h2>{step.text && <p>{step.text}</p>}{step.picture && <Picture picture={step.picture} />}</div>
    </li>)}</List>
    {topic.tour && onShow && <section className="guide-try">
      <button type="button" className="start-main" onClick={() => onShow(id)}>{topic.tour.sample ? <><FlaskConical aria-hidden="true" /> Try it on sample data</> : <><Hand aria-hidden="true" /> Show me where</>}</button>
      <p>{topic.tour.sample ? "A ring shows what to tap. Your own log is not touched." : "Opens the real screen. A ring shows what to tap."}</p>
    </section>}
    {topic.tips && <section className="guide-tips" aria-label="Good to know"><Lightbulb aria-hidden="true" /><ul>{topic.tips.map((tip) => <li key={tip}>{tip}</li>)}</ul></section>}
    <SettingsGroup title="More like this">{more.map((other) => <SettingsRow key={other} icon={ICONS[other]} label={guideTopic(other).title} onOpen={() => onOpen(other)} />)}</SettingsGroup>
  </>;
}
