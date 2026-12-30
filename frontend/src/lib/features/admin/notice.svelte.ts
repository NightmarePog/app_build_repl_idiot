/** What just happened to a record; the list it belongs to shows it until it is left. */
export type Notice = { text: string; link?: { href: string; label: string } };

let notice = $state.raw<Notice | null>(null);

export function announce(next: Notice | null) {
  notice = next;
}

export function currentNotice() {
  return notice;
}
