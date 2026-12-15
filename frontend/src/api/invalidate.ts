import type { QueryClient, QueryKey } from "@tanstack/react-query";
import { keys } from "./query-keys";

function refresh(client: QueryClient, ...queries: QueryKey[]) {
  return Promise.all(queries.map((queryKey) => client.invalidateQueries({ queryKey })));
}

export function invalidateFinance(client: QueryClient) {
  return refresh(client, keys.ledger, keys.capture, keys.summary);
}
export function invalidateMeals(client: QueryClient) {
  return refresh(client, keys.meals, keys.capture, keys.summary);
}
export function invalidateCapture(client: QueryClient) {
  return refresh(client, keys.capture, keys.ledger, keys.meals, keys.summary);
}
export function invalidateProcessedRecords(client: QueryClient) {
  return refresh(client, keys.ledger, keys.meals, keys.summary);
}
