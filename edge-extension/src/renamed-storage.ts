/** Preserve queued work and send history when moving to the Tally storage keys. */
export async function readRenamedStorage(
  area: chrome.storage.StorageArea,
  names: Record<string, string>,
): Promise<Record<string, unknown>> {
  const saved = await area.get([...Object.keys(names), ...Object.values(names)]);
  const migrated: Record<string, unknown> = {};
  const previousKeys: string[] = [];
  for (const [key, previousKey] of Object.entries(names)) {
    if (saved[key] === undefined && saved[previousKey] !== undefined) {
      migrated[key] = saved[previousKey];
      previousKeys.push(previousKey);
    }
  }
  if (previousKeys.length) {
    await area.set(migrated);
    await area.remove(previousKeys);
  }
  return { ...saved, ...migrated };
}
