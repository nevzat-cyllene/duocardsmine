export function highlightTarget(example: string, target: string) {
  if (!example || !target) return [{ text: example || "", highlight: false }];
  const escaped = target.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(`(${escaped})`, "ig");
  const parts = example.split(regex);
  return parts.filter(Boolean).map((part) => ({
    text: part,
    highlight: part.toLocaleLowerCase() === target.toLocaleLowerCase(),
  }));
}
