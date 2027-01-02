import type { MainView } from "../views/shared";

/** Something on a real screen: the first visible match, with this text in it when given. */
export type GuideTarget = { css: string; text?: string };
/** One stop of a hands-on tour. Without `look`, the tour moves on when the person taps the real thing. */
export type GuideStop = { at: GuideTarget; say: string; look?: boolean; /** Skipped when it is not on this device or log. */ optional?: boolean };
/** `sample` runs on the sample log, so practice never reaches the real one. */
export type GuideTour = { view: MainView; sample?: boolean; stops: readonly GuideStop[] };

/** A small drawing of the real button, in the app's own style. `tap` marks what to touch. */
export type GuidePicture =
  | { kind: "button"; label: string; icon?: "play" | "plus" | "copy" | "paste" | "file"; quiet?: boolean }
  | { kind: "tab"; tab: MainView }
  | { kind: "set"; tap: "number" | "boxes" | "check"; done?: boolean }
  | { kind: "exercise"; tap: "picture" | "swap" | "dots" }
  | { kind: "menu"; items: readonly string[]; tap: number }
  | { kind: "row"; icon: "goals" | "you" | "defaults" | "colors" | "visible" | "backup" | "about"; label: string }
  | { kind: "chips"; items: readonly string[]; on: number }
  | { kind: "streak" }
  | { kind: "share" };

export type GuideStep = { title: string; text?: string; picture?: GuidePicture };
export type GuideTopicId = "tabs" | "workout" | "activity" | "set" | "superset" | "swap" | "form" | "boxes" | "template" | "coach" | "ai" | "ai-week" | "ai-results" | "ai-gym" | "ai-include" | "ai-options" | "ai-templates" | "ai-photo" | "ai-fix" | "about-you" | "progress" | "streak" | "history" | "units" | "colors" | "buttons" | "backup" | "phone" | "offline";
export type GuideTopic = { id: GuideTopicId; title: string; /** Other words people search for. */ words: string; steps: readonly GuideStep[]; /** Steps are numbered unless they are simply a list. */ list?: boolean; tips?: readonly string[]; tour?: GuideTour };

const START: GuideStop = { at: { css: '#panel-today button[aria-label^="Start "]' }, say: "This is a sample workout. Tap Start workout." };
const OPTIONS: GuideTarget = { css: '.exercise-card button[aria-label^="Options for Barbell Bench Press"][aria-haspopup="menu"]:not(.set-number)' };
const MENU = '[role="menuitem"]';
const tab = (view: MainView): GuideTarget => ({ css: `#mobile-tab-${view}, #desktop-tab-${view}` });
const OPEN_COACH: GuideStop = { at: tab("coach"), say: "Tap Coach." };
const SEE_OR_CHANGE: GuideStop = { at: { css: ".coach-change > summary" }, say: "Tap See or change." };
const ALL_OPTIONS: GuideStop = { at: { css: ".coach-change button", text: "All options and templates" }, say: "Tap All options and templates." };
const WANTS = ["My next workout", "A week of workouts", "Talk about my results"] as const;
const COACH_TAB: GuidePicture = { kind: "tab", tab: "coach" };
const COPY: GuideStep = { title: "Tap Copy for AI", text: "Then paste it into any AI chat and send it.", picture: { kind: "button", label: "Copy for AI", icon: "copy" } };

const TOPICS: readonly GuideTopic[] = [
  {
    id: "tabs", title: "What each tab is for", words: "start basics overview menu navigation today history coach progress settings", list: true,
    steps: [
      { title: "Today", text: "Start a workout, or log a run or anything else.", picture: { kind: "tab", tab: "today" } },
      { title: "History", text: "Every workout you finished. Open one to change or share it.", picture: { kind: "tab", tab: "history" } },
      { title: "Coach", text: "Copy a summary for your AI chat, and paste the workout it writes.", picture: { kind: "tab", tab: "coach" } },
      { title: "Progress", text: "Your lifts, runs, muscles and bodyweight over time.", picture: { kind: "tab", tab: "progress" } },
      { title: "Settings", text: "Goals, units, colors and your backup.", picture: { kind: "tab", tab: "settings" } },
    ],
    tour: { view: "today", stops: [
      { at: tab("today"), look: true, say: "Today: start a workout or log anything." },
      { at: tab("history"), look: true, say: "History: everything you finished." },
      { at: tab("coach"), look: true, say: "Coach: get a workout from your AI chat." },
      { at: tab("progress"), look: true, say: "Progress: see what is going up." },
      { at: tab("settings"), look: true, say: "Settings: your goals, units and backup. This guide is there too." },
    ] },
  },
  {
    id: "workout", title: "Log a workout", words: "start begin lift strength sets reps weight finish rest timer blank tick complete save",
    steps: [
      { title: "Start on Today", text: "Tap Start workout on your plan. No plan? Tap Log something, then Blank workout.", picture: { kind: "button", label: "Start workout", icon: "play" } },
      { title: "Type weight and reps", text: "Grey numbers are your plan. If you did just that, leave them.", picture: { kind: "set", tap: "boxes" } },
      { title: "Tap the check mark", text: "The set is saved and your rest starts.", picture: { kind: "set", tap: "check", done: true } },
      { title: "Tap Finish workout", text: "It is at the bottom. Review, at the top, does the same.", picture: { kind: "button", label: "Finish workout" } },
    ],
    tips: ["You can close the app in the middle. The workout waits on Today.", "Finished too early? Tap Undo and keep training on the Session saved card."],
    tour: { view: "today", sample: true, stops: [
      START,
      { at: { css: ".set-row.is-next .set-input" }, look: true, say: "Type the weight here, and the reps beside it. Grey numbers are the plan. Did just that? Leave them." },
      { at: { css: ".set-row.is-next .set-check" }, say: "Done with the set? Tap the check mark." },
      { at: { css: ".set-row.is-next:not(.is-warmup) .set-check" }, say: "That was the warm-up. Now tick your first real set." },
      { at: { css: ".rest-timer" }, look: true, optional: true, say: "Your rest counts down here. You can turn off the sound or skip it." },
      { at: { css: ".workout-header button", text: "Review" }, look: true, say: "When you are done, tap Review here or Finish workout at the bottom. That is all." },
    ] },
  },
  {
    id: "activity", title: "Log a run, ride or sport", words: "cardio run bike swim walk yoga hyrox crossfit soccer distance time intervals activity ruck",
    steps: [
      { title: "On Today, tap Log something", text: "With a plan for today it says Log something else.", picture: { kind: "button", label: "Log something else", icon: "plus", quiet: true } },
      { title: "Pick what you did", text: "Not there? Tap New and make your own.", picture: { kind: "chips", items: ["Run", "Bike", "Yoga"], on: 0 } },
      { title: "Type the distance and time", text: "Only know one of them? Leave the other empty." },
      { title: "Tap Save", text: "The button says what you did, such as Save run.", picture: { kind: "button", label: "Save run" } },
    ],
    tips: ["Tap Choose which come first in that list to keep your favorites on top."],
    tour: { view: "today", sample: true, stops: [
      { at: { css: ".log-something-else" }, say: "Tap Log something else." },
      { at: { css: '[role="dialog"] .activity-tile', text: "Run" }, say: "Pick what you did. Tap Run." },
      { at: { css: '[data-v156="quick-activity-review"] input' }, look: true, say: "Type the distance here, and the time below. What you don’t know can stay empty." },
      { at: { css: '[data-v156="quick-activity-review"] button', text: "Save run" }, look: true, say: "Then tap Save run. That is all." },
    ] },
  },
  {
    id: "set", title: "Mark a warm-up or drop set", words: "warmup failure skip set type note remove insert number w plate",
    steps: [
      { title: "Tap the set number", text: "It is at the left of the set.", picture: { kind: "set", tap: "number" } },
      { title: "Pick the kind of set", text: "Warm-ups are kept apart from your hard sets.", picture: { kind: "chips", items: ["Normal", "Warm-up", "Failure", "Drop"], on: 1 } },
      { title: "Or pick something else below", text: "Skip the set, add a note, put a set before or after it, or remove it.", picture: { kind: "menu", items: ["Insert set after", "Skip this set", "Add set note"], tap: 1 } },
    ],
    tips: ["Bodyweight move with a vest or belt? Add weight is in the same menu."],
    tour: { view: "today", sample: true, stops: [
      START,
      { at: { css: ".set-row.is-next .set-number" }, say: "Tap the set number." },
      { at: { css: '[role="menu"] [aria-label="Set type"]' }, look: true, say: "Pick the kind of set here. Skip, notes and remove are in the list below." },
    ] },
  },
  {
    id: "superset", title: "Pair two exercises (superset)", words: "superset pair a1 a2 circuit together link unlink back to back",
    steps: [
      { title: "Tap the three dots on an exercise", picture: { kind: "exercise", tap: "dots" } },
      { title: "Tap Superset with…", picture: { kind: "menu", items: ["Rep ladder", "Superset with…", "Move up"], tap: 1 } },
      { title: "Pick the other exercise", text: "They become A1 and A2. Do one set of each, then rest." },
    ],
    tips: ["For three in a row, open the dots again and tap Add to superset…", "Unlink superset, in the same menu, takes them apart."],
    tour: { view: "today", sample: true, stops: [
      START,
      { at: OPTIONS, say: "Tap the three dots on this exercise." },
      { at: { css: MENU, text: "Superset with" }, say: "Tap Superset with…" },
      { at: { css: '[role="dialog"]' }, look: true, say: "Pick any exercise here. The two then take turns as A1 and A2." },
    ] },
  },
  {
    id: "swap", title: "Swap an exercise", words: "replace change busy machine substitute other equipment taken",
    steps: [
      { title: "Tap the two arrows", text: "They are beside the exercise.", picture: { kind: "exercise", tap: "swap" } },
      { title: "Pick a good swap, or search", text: "Sets you finished stay with the first exercise." },
    ],
    tips: ["Want it later instead? Open the three dots and tap Do later."],
    tour: { view: "today", sample: true, stops: [
      START,
      { at: { css: ".exercise-card .swap-exercise-btn" }, say: "Machine taken? Tap the two arrows." },
      { at: { css: '[role="dialog"]' }, look: true, say: "Good swaps are listed here. You can also search for any other." },
    ] },
  },
  {
    id: "form", title: "See how to do an exercise", words: "form technique video youtube how to picture tips help",
    steps: [
      { title: "Tap the exercise’s picture", picture: { kind: "exercise", tap: "picture" } },
      { title: "Read the short steps", text: "Or tap Watch form on YouTube. That needs the internet." },
    ],
    tips: ["No picture? The video link is under the exercise’s three dots."],
    tour: { view: "today", sample: true, stops: [
      START,
      { at: { css: '.exercise-card button[aria-label^="Preview illustration"]' }, say: "Tap the picture." },
      { at: { css: '[role="dialog"]' }, look: true, say: "Short steps, and a video if you want one." },
    ] },
  },
  {
    id: "boxes", title: "Fix an exercise with the wrong boxes", words: "not showing right hold seconds time plank distance bodyweight wrong log as timer",
    steps: [
      { title: "Tap the three dots on the exercise", picture: { kind: "exercise", tap: "dots" } },
      { title: "Tap Not showing right?", picture: { kind: "menu", items: ["Skip the sets left", "Not showing right?", "Remove exercise"], tap: 1 } },
      { title: "Pick how you log it", text: "Such as Hold for time, or Just tick it off. The app remembers it." },
    ],
    tour: { view: "today", sample: true, stops: [
      START,
      { at: OPTIONS, say: "Tap the three dots on this exercise." },
      { at: { css: MENU, text: "Not showing right" }, say: "Tap Not showing right?" },
      { at: { css: '[role="dialog"]' }, look: true, say: "Pick what you want to write down. It is remembered for this exercise." },
    ] },
  },
  {
    id: "template", title: "Save a workout to use again", words: "template repeat routine split reuse favorite program",
    steps: [
      { title: "In a workout, tap the three dots at the top", picture: { kind: "menu", items: ["Change workout date", "Save as template"], tap: 1 } },
      { title: "Start it from Today", text: "Scroll down to Templates and tap its name." },
    ],
    tips: ["Lifted more than the template? After you finish, tap Keep to start there next time.", "Split rotation, also under Templates, puts them in order, such as push, pull, legs."],
    tour: { view: "today", sample: true, stops: [
      START,
      { at: { css: 'button[aria-label="Workout options"]' }, say: "Tap the three dots at the top." },
      { at: { css: MENU, text: "Save as template" }, look: true, say: "This keeps the workout. You find it on Today, under Templates." },
    ] },
  },
  {
    id: "coach", title: "What each part of Coach does", words: "coach tab open options overview what is", list: true,
    steps: [
      { title: "Open Coach", text: "It is the middle tab at the bottom. It makes a summary of your training for any AI chat.", picture: COACH_TAB },
      { title: "My next workout", text: "Asks your AI for one workout." },
      { title: "A week of workouts", text: "Asks for 2 to 5 workouts at once." },
      { title: "Talk about my results", text: "Copies what you did, so you can ask about it." },
      { title: "See or change", text: "What goes into the summary, how much energy you have, and all other options." },
      { title: "Paste workout", text: "Puts your AI’s answer into the app." },
    ],
    tips: ["The app never sends anything by itself. You copy and paste."],
    tour: { view: "today", stops: [
      OPEN_COACH,
      { at: { css: ".coach-wants" }, look: true, say: "Pick what you want from your AI: one workout, a week, or a talk." },
      { at: { css: "#panel-coach button", text: "Copy for AI" }, look: true, say: "This copies your summary for the AI chat." },
      { at: { css: ".coach-change > summary" }, look: true, say: "See or change what is in the summary." },
      { at: { css: "#panel-coach button", text: "Paste workout" }, look: true, say: "Your AI’s answer goes in here." },
    ] },
  },
  {
    id: "ai", title: "Get your next workout from your AI", words: "chatgpt claude gemini ai coach copy paste import fitlog plan summary chat",
    steps: [
      { title: "Open Coach and pick My next workout", picture: { kind: "menu", items: WANTS, tap: 0 } },
      { title: "Pick how many days your AI sees", text: "Last days is how much of your training goes in.", picture: { kind: "chips", items: ["7", "14", "30", "60"], on: 0 } },
      { title: "Add a note if you like", text: "Such as: 45 min, sore legs." },
      COPY,
      { title: "Copy the AI’s whole answer", text: "From the first line to the last." },
      { title: "Back on Coach, tap Paste workout", text: "Check the preview, then save or start it. Nothing is saved before that.", picture: { kind: "button", label: "Paste workout", icon: "paste", quiet: true } },
    ],
    tips: ["Nothing is sent by itself. Your AI sees only what you paste."],
    tour: { view: "today", stops: [
      OPEN_COACH,
      { at: { css: ".coach-wants button", text: "My next workout" }, say: "Tap My next workout." },
      { at: { css: '#panel-coach [aria-label="Anything to add for your AI"]' }, look: true, say: "Add a note here if you like." },
      { at: { css: "#panel-coach button", text: "Copy for AI" }, look: true, say: "This copies your summary. Paste it into your AI chat." },
      { at: { css: "#panel-coach button", text: "Paste workout" }, look: true, say: "When your AI has answered, copy all of it and tap here." },
    ] },
  },
  {
    id: "ai-week", title: "Get a week of workouts", words: "ai coach several multiple days plan program split schedule",
    steps: [
      { title: "Open Coach and pick A week of workouts", picture: { kind: "menu", items: WANTS, tap: 1 } },
      { title: "Pick how many", picture: { kind: "chips", items: ["2", "3", "4", "5"], on: 1 } },
      COPY,
      { title: "Copy the whole answer, then tap Paste workout", text: "You see every workout before anything is saved.", picture: { kind: "button", label: "Paste workout", icon: "paste", quiet: true } },
    ],
    tips: ["Want them on certain days? Write it in the note, such as Mon, Wed, Fri."],
    tour: { view: "today", sample: true, stops: [
      OPEN_COACH,
      { at: { css: ".coach-wants button", text: "A week of workouts" }, say: "Tap A week of workouts." },
      { at: { css: '#panel-coach [aria-label="How many workouts"]' }, look: true, say: "Pick how many you want." },
      { at: { css: "#panel-coach button", text: "Copy for AI" }, look: true, say: "Then copy it for your AI chat." },
    ] },
  },
  {
    id: "ai-results", title: "Ask your AI about your results", words: "talk feedback review analyze how did i do coach question extract",
    steps: [
      { title: "Open Coach and pick Talk about my results", picture: { kind: "menu", items: WANTS, tap: 2 } },
      { title: "Pick how much", text: "From your last workout up to 60 days.", picture: { kind: "chips", items: ["Last workout", "Today", "7 days", "30 days"], on: 0 } },
      { title: "Write your question", text: "In the box below, or later in the chat." },
      COPY,
    ],
    tips: ["Nothing to paste back this time. Just read the answer."],
    tour: { view: "today", stops: [
      OPEN_COACH,
      { at: { css: ".coach-wants button", text: "Talk about my results" }, say: "Tap Talk about my results." },
      { at: { css: "#panel-coach .coach-range" }, look: true, say: "Pick how much your AI should see." },
      { at: { css: "#panel-coach button", text: "Copy for AI" }, look: true, say: "Copy it, and paste it into your AI chat." },
    ] },
  },
  {
    id: "ai-gym", title: "Tell your AI what your gym has", words: "equipment gym home hotel place machines dumbbells coach",
    steps: [
      { title: "Open Coach and tap the + beside Gym", text: "With no gym yet, it says Add a gym.", picture: { kind: "button", label: "Add a gym", icon: "plus", quiet: true } },
      { title: "Give it a name", text: "Such as Home or Hotel." },
      { title: "Tap everything it has, then Save gym", picture: { kind: "chips", items: ["Barbell", "Dumbbells", "Bench"], on: 1 } },
      { title: "Tap its name on Coach to use it", text: "Tap another one when you train somewhere else." },
    ],
    tour: { view: "today", sample: true, stops: [
      OPEN_COACH,
      { at: { css: "#panel-coach .gym-add" }, say: "Tap the plus to add a gym." },
      { at: { css: '[role="dialog"].coach-sheet input' }, look: true, say: "Type a name here." },
      { at: { css: '[role="dialog"] .gym-group' }, look: true, say: "Tap what it has. There is more below." },
      { at: { css: '[role="dialog"] button', text: "Save gym" }, look: true, say: "Then save it. Your AI will plan with what is there." },
    ] },
  },
  {
    id: "ai-include", title: "Choose what your AI sees", words: "privacy private hide include summary energy preview exact text see or change bodyweight coach",
    steps: [
      { title: "Open Coach and tap See or change", text: "It is under Copy for AI." },
      { title: "Set your energy", text: "Slide from 1 to 10. Leave it if you don’t want to say." },
      { title: "Open What is included", text: "Turn off anything you want to keep to yourself, such as bodyweight." },
      { title: "Open Preview exact text", text: "These are the exact words your AI gets." },
    ],
    tour: { view: "today", sample: true, stops: [
      OPEN_COACH,
      SEE_OR_CHANGE,
      { at: { css: ".coach-change .coach-energy" }, look: true, say: "Slide to say how much energy you have today." },
      { at: { css: ".coach-change summary", text: "What is included" }, say: "Tap What is included." },
      { at: { css: ".coach-change .switch-list" }, look: true, say: "Turn off what your AI does not need." },
      { at: { css: ".coach-change summary", text: "Preview exact text" }, look: true, say: "Open this to read exactly what gets copied." },
    ] },
  },
  {
    id: "ai-options", title: "Use all Coach options", words: "advanced more settings time sleep soreness new chat continue history request how you feel",
    steps: [
      { title: "Open Coach and tap See or change" },
      { title: "Tap All options and templates", picture: { kind: "button", label: "All options and templates", quiet: true } },
      { title: "New chat, or one you already have?", text: "Start a new chat tells your AI all about you. Continue existing chat sends your recent training and how you feel." },
      { title: "Open How you feel today", text: "Sleep, sore muscles, and anything that hurts." },
      { title: "Open More options", text: "Pick how far back to look, or write your own request." },
      { title: "Tap the copy button at the bottom", text: "Then paste it into your AI chat." },
    ],
    tour: { view: "today", sample: true, stops: [
      OPEN_COACH,
      SEE_OR_CHANGE,
      ALL_OPTIONS,
      { at: { css: '[role="dialog"] .coach-mode-picker' }, look: true, say: "A chat you already have, or a new one that gets everything about you." },
      { at: { css: '[role="dialog"] summary', text: "How you feel today" }, look: true, say: "Sleep, sore muscles and limits go in here." },
      { at: { css: '[role="dialog"] summary', text: "More options" }, look: true, say: "How far back to look, and your own request." },
      { at: { css: '[role="dialog"] .today-main-button' }, look: true, say: "Then copy it for your AI chat." },
    ] },
  },
  {
    id: "ai-templates", title: "Get a routine you can repeat", words: "template templates ppl push pull legs upper lower split routine program ai coach",
    steps: [
      { title: "On Coach, tap See or change" },
      { title: "Tap All options and templates, then Workout templates" },
      { title: "Pick how many, and the style", text: "Such as Push / Pull / Legs." },
      { title: "Tap Copy template request", text: "Paste it into your AI chat and send it.", picture: { kind: "button", label: "Copy template request", icon: "copy" } },
      { title: "Paste the answer on Coach", text: "Pick Template there. You find them under Templates on Today." },
    ],
    tour: { view: "today", sample: true, stops: [
      OPEN_COACH,
      SEE_OR_CHANGE,
      ALL_OPTIONS,
      { at: { css: '[role="dialog"] button', text: "Workout templates" }, say: "Tap Workout templates." },
      { at: { css: '[role="dialog"] label', text: "Split / routine style" }, look: true, say: "Write the style you like." },
      { at: { css: '[role="dialog"] .today-main-button' }, look: true, say: "Then copy the request for your AI chat." },
    ] },
  },
  {
    id: "ai-photo", title: "Turn a photo into a workout", words: "picture camera screenshot whiteboard image crossfit wod scan",
    steps: [
      { title: "Open Coach and tap Paste workout", picture: { kind: "button", label: "Paste workout", icon: "paste", quiet: true } },
      { title: "Tap Got a photo of a workout?", text: "This copies a request for your AI." },
      { title: "Send it to your AI with the photo" },
      { title: "Copy the answer and paste it in the same place" },
    ],
    tour: { view: "today", stops: [
      OPEN_COACH,
      { at: { css: "#panel-coach button", text: "Paste workout" }, say: "Tap Paste workout." },
      { at: { css: '[role="dialog"] .photo-help' }, look: true, say: "Tap this to copy the request. Send it to your AI with your photo." },
    ] },
  },
  {
    id: "ai-fix", title: "When a paste does not work", words: "error failed cannot read problem broken fitlog paste import wrong",
    steps: [
      { title: "On Coach, open Paste didn’t work?", text: "It is at the bottom." },
      { title: "Tap Copy message for AI", picture: { kind: "button", label: "Copy message for AI", icon: "copy", quiet: true } },
      { title: "Send it in the same chat", text: "Your AI writes the workout again in a way the app can read." },
      { title: "Copy the new answer and tap Paste workout" },
    ],
    tips: ["Copy the whole answer, from the first line to the last. A missing line is the usual reason."],
    tour: { view: "today", stops: [
      OPEN_COACH,
      { at: { css: ".coach-format-disclosure > summary" }, say: "Tap Paste didn’t work?" },
      { at: { css: ".coach-format-disclosure button" }, look: true, say: "Copy this message and send it in the same chat." },
    ] },
  },
  {
    id: "about-you", title: "Tell your AI about you", words: "goals profile equipment gym injury limits restrictions about schedule",
    steps: [
      { title: "Settings, then Goals and dates", text: "Add your goals. Put the most important one first.", picture: { kind: "row", icon: "goals", label: "Goals and dates" } },
      { title: "Settings, then About you", text: "What you have done before, your time, and anything that hurts.", picture: { kind: "row", icon: "you", label: "About you" } },
      { title: "On Coach, add your gym", text: "Tap the + beside Gym, then pick what it has." },
    ],
    tips: ["All of this goes into the summary you copy on Coach."],
    tour: { view: "settings", stops: [
      { at: { css: "#settings-goals" }, say: "Tap Goals and dates." },
      { at: { css: ".settings-page button", text: "Add a" }, look: true, say: "Add your goals here. The first one counts most." },
      { at: { css: ".settings-back" }, say: "Now go back to Settings." },
      { at: { css: "#settings-you" }, say: "Tap About you." },
      { at: { css: ".settings-page .settings-panel" }, look: true, say: "Write what your AI should always know." },
    ] },
  },
  {
    id: "progress", title: "See if you are getting stronger", words: "progress chart graph best lifts pr record muscles bodyweight weight calendar volume",
    steps: [
      { title: "Open Progress", text: "Overview shows this week and your best lifts.", picture: { kind: "tab", tab: "progress" } },
      { title: "Tap a lift for its chart" },
      { title: "Use the tabs at the top", text: "Lifts, Cardio and Body hold the details.", picture: { kind: "chips", items: ["Overview", "Lifts", "Cardio", "Body"], on: 1 } },
    ],
    tips: ["Log your bodyweight under Body.", "The button with the sliders hides what you don’t need."],
    tour: { view: "progress", sample: true, stops: [
      { at: { css: "#panel-progress button", text: "Best:" }, look: true, say: "Your best set, and how much it went up. Tap it later for the chart." },
      { at: { css: "#panel-progress button", text: "Muscles" }, look: true, say: "Which muscles you trained in the last 7 days." },
      { at: { css: "#progress-tab-body" }, look: true, say: "Your bodyweight is under Body." },
      { at: { css: '#panel-progress button[aria-label="Training calendar"]' }, look: true, say: "And your training calendar is here." },
    ] },
  },
  {
    id: "streak", title: "Keep your streak when life happens", words: "streak flame freeze pause sick vacation travel week goal days",
    steps: [
      { title: "On Today, tap the flame", picture: { kind: "streak" } },
      { title: "Sick or away? Tap Add a pause", text: "Pick the first and last day. It is free, and past days work too." },
      { title: "A bad week? A freeze saves it", text: "4 full weeks earn one. It works by itself." },
      { title: "Tap Change to set your goal", text: "From 1 to 7 training days a week." },
    ],
    tour: { view: "today", sample: true, stops: [
      { at: { css: ".today-streak-link" }, say: "Tap the flame." },
      { at: { css: ".streak-actions" }, look: true, say: "Pause when you are sick or away. Or freeze a week you know will be hard." },
      { at: { css: ".streak-goal-row" }, look: true, say: "Change how many days a week you want to train." },
    ] },
  },
  {
    id: "history", title: "Find, change or share a workout", words: "history edit delete date past old share picture card search copy mistake",
    steps: [
      { title: "Open History", text: "Tap the magnifier to search for a workout or exercise.", picture: { kind: "tab", tab: "history" } },
      { title: "Tap a workout to open it", text: "Edit changes the sets. Change date moves it." },
      { title: "Tap the share button for a picture", picture: { kind: "share" } },
    ],
    tour: { view: "history", sample: true, stops: [
      { at: { css: '#panel-history button[aria-label="Search history"]' }, look: true, say: "Search for a workout or exercise here." },
      { at: { css: "#panel-history button", text: "Upper pull" }, say: "Tap this workout to open it." },
      { at: { css: "#panel-history button", text: "Edit" }, look: true, say: "Made a mistake? Edit it here." },
      { at: { css: '#panel-history button[aria-label="Share card for Upper pull"]' }, look: true, say: "And this turns it into a picture to share." },
    ] },
  },
  {
    id: "units", title: "Pounds or kilos, and rest time", words: "kg lb unit kilograms pounds rest timer sound bar weight default beep",
    steps: [
      { title: "Settings, then Workout defaults", picture: { kind: "row", icon: "defaults", label: "Workout defaults" } },
      { title: "Pick your unit", picture: { kind: "chips", items: ["Pounds (lb)", "Kilograms (kg)"], on: 0 } },
      { title: "Type your usual rest in seconds", text: "90 is a minute and a half. The sound switch is lower on the page." },
    ],
    tips: ["Only one exercise needs another rest? Change it there, beside its picture."],
    tour: { view: "settings", stops: [
      { at: { css: "#settings-defaults" }, say: "Tap Workout defaults." },
      { at: { css: '[aria-label="Default unit"]' }, look: true, say: "Pick pounds or kilograms." },
      { at: { css: "label.field-label", text: "Default rest" }, look: true, say: "Your usual rest, in seconds." },
    ] },
  },
  {
    id: "colors", title: "Change the colors", words: "theme color accent dark female male body picture muscle look",
    steps: [
      { title: "Settings, then Colors and pictures", picture: { kind: "row", icon: "colors", label: "Colors and pictures" } },
      { title: "Tap a color", text: "It changes right away. The body picture and exercise pictures are on the same page." },
    ],
    tour: { view: "settings", stops: [
      { at: { css: "#settings-colors" }, say: "Tap Colors and pictures." },
      { at: { css: ".display-preferences > :first-child" }, look: true, say: "Tap any color to try it." },
    ] },
  },
  {
    id: "buttons", title: "Put your activities first", words: "pin hide buttons order activities favorite quick log",
    steps: [
      { title: "Settings, then Your buttons", picture: { kind: "row", icon: "visible", label: "Your buttons" } },
      { title: "Pin what you do most", text: "Pinned ones stay on top when you log something." },
      { title: "Hide what you never do", text: "Search still finds it." },
    ],
    tour: { view: "settings", stops: [
      { at: { css: "#settings-visible" }, say: "Tap Your buttons." },
      { at: { css: ".settings-page .settings-panel", text: "Pinned" }, look: true, say: "Pin your favorites here." },
      { at: { css: ".settings-page .settings-panel", text: "Hidden" }, look: true, say: "And hide the ones you never use." },
    ] },
  },
  {
    id: "backup", title: "Save a backup", words: "backup save export file icloud safe lose data json",
    steps: [
      { title: "Open Settings and tap Save", text: "It is near the top.", picture: { kind: "row", icon: "backup", label: "No backup yet" } },
      { title: "Choose Save to Files", text: "iCloud Drive is a good place. Closing that window saves nothing." },
    ],
    tips: ["Your log is only on this device. Deleting browser data can erase it, so save a backup often."],
    tour: { view: "settings", stops: [
      { at: { css: ".settings-backup-card" }, look: true, say: "Tap Save here, then choose Save to Files." },
      { at: { css: "#settings-backup" }, look: true, say: "Restoring a backup is in here." },
    ] },
  },
  {
    id: "phone", title: "Move to a new phone", words: "new phone transfer restore move device computer sync iphone import backup",
    steps: [
      { title: "On the old phone, save a backup", text: "Put it in iCloud Drive, or send it to yourself.", picture: { kind: "button", label: "Save a backup", icon: "file" } },
      { title: "On the new phone, open Coach Loop", text: "Add it to your Home Screen first, and open it from there." },
      { title: "Settings, then Backup and restore", picture: { kind: "row", icon: "backup", label: "Backup and restore" } },
      { title: "Tap Restore a backup", text: "Pick the file. You see what is inside before anything changes." },
    ],
    tips: ["Two devices do not sync. Each keeps its own log."],
    tour: { view: "settings", stops: [
      { at: { css: "#settings-backup" }, say: "Tap Backup and restore." },
      { at: { css: ".settings-page .settings-row", text: "Restore a backup" }, look: true, say: "On the new phone, tap this and pick your file." },
    ] },
  },
  {
    id: "offline", title: "Use it like an app, also offline", words: "install home screen offline safari icon internet airplane gym update",
    steps: [
      { title: "In Safari, tap Share" },
      { title: "Tap Add to Home Screen, then Add", text: "Not there? Scroll down." },
      { title: "Open it once while online", text: "After that it works without internet. About and updates says when it is ready.", picture: { kind: "row", icon: "about", label: "About and updates" } },
    ],
    tips: ["Already have workouts in Safari? Save a backup first. The new app starts empty."],
    tour: { view: "settings", stops: [
      { at: { css: "#settings-about" }, say: "Tap About and updates." },
      { at: { css: ".settings-page .settings-panel" }, look: true, say: "This says when the app is ready to use offline, and if there is an update." },
      { at: { css: ".settings-page summary", text: "Install on iPhone" }, look: true, optional: true, say: "The steps for your Home Screen are in here." },
    ] },
  },
];

export const GUIDE_GROUPS: ReadonlyArray<{ title: string; topics: readonly GuideTopicId[] }> = [
  { title: "Start here", topics: ["tabs", "workout", "activity"] },
  { title: "During a workout", topics: ["set", "swap", "superset", "form", "boxes", "template"] },
  { title: "Coach and your AI", topics: ["coach", "ai", "ai-week", "ai-results", "ai-gym", "ai-include", "ai-options", "ai-templates", "ai-photo", "ai-fix"] },
  { title: "Afterwards", topics: ["progress", "history", "streak"] },
  { title: "Make it yours", topics: ["about-you", "units", "buttons", "colors"] },
  { title: "Keep it safe", topics: ["backup", "phone", "offline"] },
];

const BY_ID = new Map(TOPICS.map((topic) => [topic.id, topic]));
export const guideTopic = (id: GuideTopicId): GuideTopic => BY_ID.get(id)!;
export const isGuideTopic = (value: unknown): value is GuideTopicId => typeof value === "string" && BY_ID.has(value as GuideTopicId);

const plain = (text: string) => text.toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9]+/g, " ").trim();
/** Every word typed must start a word of the topic. Matches in the title come first. */
export function searchGuide(query: string): GuideTopic[] {
  const typed = plain(query).split(" ").filter(Boolean);
  if (!typed.length) return [];
  const has = (text: string) => { const words = plain(text).split(" "); return typed.every((part) => words.some((word) => word.startsWith(part))); };
  const everything = (topic: GuideTopic) => [topic.title, topic.words, ...topic.steps.flatMap((step) => [step.title, step.text ?? ""]), ...(topic.tips ?? [])].join(" ");
  const ordered = GUIDE_GROUPS.flatMap((group) => group.topics).map(guideTopic);
  const rank = (topic: GuideTopic) => has(topic.title) ? 0 : has(`${topic.title} ${topic.words}`) ? 1 : has(everything(topic)) ? 2 : 3;
  return ordered.map((topic) => ({ topic, rank: rank(topic) })).filter((item) => item.rank < 3).sort((a, b) => a.rank - b.rank).map((item) => item.topic);
}
