/** Study deck routes. Card query strings stay on /learn, so the path does not change per card. */
export function isLearnPath(pathname: string) {
  return pathname === "/learn" || pathname.startsWith("/learn/");
}

/** A second card must not add a history entry. The system back key then leaves the deck. */
export function learnCardNavigation(currentPath: string): "push" | "replace" {
  return isLearnPath(currentPath) ? "replace" : "push";
}

/**
 * Back landed on another studied card. That is still the deck, so it should
 * leave for home instead of walking the earlier cards.
 */
export function backShouldLeaveDeck(previousPath: string, nextPath: string) {
  return isLearnPath(previousPath) && isLearnPath(nextPath);
}

/** A deck the learner already started survives an app switch. A fresh open does not. */
export function shouldPreserveLearnQueue(resume: boolean | undefined, queueLength: number) {
  return Boolean(resume) && queueLength > 0;
}

/**
 * One step of leaving the deck.
 * "back" — the URL is still a studied card, so pop another history entry.
 * "home" — the in-app control asked for the homepage and we landed somewhere else.
 * "stay" — the URL is already the page that should be showing.
 */
export function deckExitStep(pathname: string, ensureHome: boolean): "back" | "home" | "stay" {
  if (isLearnPath(pathname)) return "back";
  if (ensureHome && pathname !== "/") return "home";
  return "stay";
}
