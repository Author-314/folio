export const briefs = {
  site: {
    title: "Tide Press",
    next: "Tide Editions",
    path: "/journal",
    detail: "Tidal pools",
    brief:
      'Build a two-page coastal publication. Home / has title "Tide Press", one evocative sentence, and link "Open journal" to /journal. There show title "Tidal pools", two short original sentences about tide pools and link "Back home" to /. Fade the home page in from opacity 0 to 1 over 480ms on entry. No animation under prefers-reduced-motion: reduce.',
  },
  app: {
    title: "Clay Club",
    next: "Clay Studio",
    path: "/done",
    detail: "Seat reserved",
    brief:
      'Build a two-screen pottery reservation app with dummy data. On / show title "Clay Club", a short invitation, and two type=button choices "Morning" and "Evening" outside the form. Each click sets only that button aria-pressed=true with a visible outline. Show the chosen word as a separate visible status. Form with a required email input labeled "Email", submit button "Reserve". Invalid email must stay on the form. Valid submission goes to /done with title "Seat reserved" and link "Back home" to /. No real submission or storage.',
  },
};
export type Case = keyof typeof briefs;
export function brief(id: Case, edit: boolean) {
  const b = briefs[id];
  if (edit)
    return (
      'Change only the visible home title "' +
      b.title +
      '" to "' +
      b.next +
      '". Keep all functionality and styling.'
    );
  return (
    b.brief +
    " One finished direction. Both URLs must support direct loading. Use exact quoted labels, keyboard and touch support, responsive single column at 390px and 1440px with no horizontal overflow. Use warm cream #fff8ed as the main background, ink #162f34 text, system sans-serif, titles at least 32px and body at least 16px. Use ample padding, distinct high-contrast actions, and a clear hierarchy. Text and CSS only. No external assets, storage or network calls."
  );
}
export const directPrompt =
  "Create the complete site from scratch as one standalone index.html with inline CSS and JS. A local server sends this file for all routes. Use location.pathname and native links. No build dependencies. Return raw HTML.";
export const designPrompt =
  'Design one Folio v2 project. Return JSON only, the set object for design.patch. Use exactly keys /project (name and brief), /variants/a, /actions and /timelines. Variant fields name,start:"home",order:["home","detail"],screens:{home,detail}. Each screen has name,route,root:"page",nodes keyed by lowercase ID. Use a stack root with children IDs, text nodes (home title ID title), links with to:"@detail" or "@home". Flat CSS string values in style with kebab-case keys. No shorthand background or font. No components or assets. If needed a form node has children input IDs, label as submit caption and action ID, no submit child (generated). Input name email. Buttons have text and action ID, select action intent is the exact choice word. A page transition references an entry timeline. Follow the supplied contract.';
export const rules =
  "Act as the coding agent for this benchmark. Respond with only the requested artifact, compact single line, no markdown, no commentary, no tools or files. The driver writes it, tests it in a browser and returns any failures. Minimize code length without dropping requirements.";
