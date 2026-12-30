/** What just happened to a record. */
export type Notice = { text: string; link?: { href: string; label: string } };

let current = $state.raw<{ at: string; notice: Notice } | null>(null);

/** Says it on the page at this address, until that page is left (see AdminNotice). */
export function announce(at: string, notice: Notice) {
  current = { at, notice };
}

export function noticeAt(address: string) {
  return current?.at === address ? current.notice : null;
}

export function forgetNotice(address: string) {
  if (current?.at === address) current = null;
}
