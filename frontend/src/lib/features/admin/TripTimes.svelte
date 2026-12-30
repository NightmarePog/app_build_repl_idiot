<script lang="ts">
  import { CircleAlert } from '@lucide/svelte';
  import { isPale } from '$lib/features/lines/line-style';
  import type { Minutes, TimeErrors, Times } from './trip-times';

  /** The timetable of a trip: arrival and departure at every stop of its route. */
  let {
    stops,
    color,
    times,
    minutes,
    errors,
    hint,
    onedit,
    onleave
  }: {
    stops: { id: number; name: string }[];
    color: string;
    times: Times[];
    minutes: Minutes[];
    errors: TimeErrors;
    hint: string;
    onedit: (index: number, side: keyof Times, value: string) => void;
    onleave: (index: number, side: keyof Times) => void;
  } = $props();

  const SIDES = [
    { side: 'arrival', label: 'Příjezd' },
    { side: 'departure', label: 'Odjezd' }
  ] as const;

  /** Both times of a stop can miss for the same reason, which is said once. */
  const messagesOf = ({ arrival, departure }: Partial<Times>) =>
    [...new Set([arrival, departure])].filter((message) => message !== undefined);

  /** The stop where the trip gets past midnight; every time below it is after midnight too. */
  const midnight = $derived(minutes.findIndex((row) => row.departure >= 1440));
</script>

<table class:line-cased={isPale(color)} style:--line={color}>
  <caption>Jízdní řád<span class="hint">{hint}</span></caption>
  <thead>
    <tr>
      <th scope="col">Zastávka</th>
      {#each SIDES as { label } (label)}<th scope="col">{label}</th>{/each}
    </tr>
  </thead>
  <tbody>
    {#each stops as stop, index (stop.id)}
      {@const row = times[index]}
      {@const wrong = errors[index] ?? {}}
      {@const messages = messagesOf(wrong)}
      <tr>
        <th scope="row">
          <span class="dot" aria-hidden="true"></span>{stop.name}
          {#if index === midnight}
            <span class="night"
              >{minutes[index].arrival >= 1440 ? '' : 'odjezd '}po půlnoci, další den</span
            >
          {/if}
        </th>
        {#each SIDES as { side, label } (side)}
          {@const id = `trip-${side}-${index + 1}`}
          <td>
            <input
              {id}
              type="text"
              inputmode="numeric"
              autocomplete="off"
              maxlength="5"
              aria-label={`${label}, ${stop.name}`}
              aria-invalid={wrong[side] ? 'true' : undefined}
              aria-describedby={wrong[side]
                ? `trip-error-${index + 1}-${messages.indexOf(wrong[side])}`
                : undefined}
              disabled={!row}
              value={row?.[side] ?? ''}
              oninput={(event) => onedit(index, side, event.currentTarget.value)}
              onblur={() => onleave(index, side)}
            />
          </td>
        {/each}
      </tr>
      {#if messages.length}
        <tr class="wrong">
          <td colspan="3">
            {#each messages as message, order (message)}
              <p id={`trip-error-${index + 1}-${order}`}>
                <CircleAlert class="size-4" aria-hidden="true" />{message}
              </p>
            {/each}
          </td>
        </tr>
      {/if}
    {/each}
  </tbody>
</table>

<style>
  table {
    align-self: start;
    width: 100%;
    border-collapse: collapse;
    text-align: left;
  }
  caption {
    margin-bottom: 0.25rem;
    font-weight: var(--weight-strong);
    text-align: left;
  }
  thead th {
    padding-block: 0.25rem;
    color: var(--muted-foreground);
    font-size: var(--fs-sm);
    font-weight: var(--weight-semibold);
  }
  thead th + th,
  td {
    width: 6.25rem;
    padding-left: 0.75rem;
  }
  tbody th {
    position: relative;
    padding: 0.625rem 0 0.625rem 1.75rem;
    font-weight: var(--weight-strong);
    line-height: 1.3;
    overflow-wrap: anywhere;
  }
  /* The strip map of the route, one piece per row. */
  tbody th::before,
  .wrong td::before {
    content: '';
    position: absolute;
    inset: 0 auto 0 0.3125rem;
    width: 0.375rem;
    border-inline: 1.5px solid var(--line-stroke, transparent);
    background: var(--line);
  }
  tbody tr:first-child th::before {
    top: 50%;
  }
  tbody tr:not(.wrong):last-child th::before,
  tbody tr:nth-last-child(2):has(+ .wrong) th::before {
    bottom: 50%;
  }
  .wrong:last-child td::before {
    display: none;
  }
  .dot {
    position: absolute;
    top: calc(50% - 0.5rem);
    left: 0;
    z-index: 1;
    width: 1rem;
    height: 1rem;
    border: 3px solid var(--foreground);
    border-radius: 50%;
    background: var(--card);
  }
  td {
    padding-block: 0.25rem;
    vertical-align: middle;
  }
  input {
    width: 100%;
    height: 2.75rem;
    padding: 0 0.75rem;
    border: 1px solid var(--input);
    border-radius: var(--radius);
    background: var(--background);
    color: var(--foreground);
    font: inherit;
    font-variant-numeric: tabular-nums;
  }
  input:focus-visible {
    border-color: var(--ring);
    outline: none;
    box-shadow: 0 0 0 3px color-mix(in oklch, var(--ring) 22%, transparent);
  }
  input[aria-invalid] {
    border-color: var(--destructive);
  }
  .hint {
    display: block;
    margin-block: 0.25rem 0.75rem;
    color: var(--muted-foreground);
    font-size: var(--fs-sm);
    font-weight: 500;
    line-height: 1.5;
  }
  .night {
    display: block;
    margin-top: 0.125rem;
    color: var(--muted-foreground);
    font-size: var(--fs-sm);
    font-weight: 500;
  }
  .wrong td {
    position: relative;
    width: auto;
    padding: 0 0 0.5rem 1.75rem;
  }
  .wrong p {
    display: flex;
    gap: 0.375rem;
    color: var(--destructive);
    font-size: var(--fs-sm);
    font-weight: var(--weight-semibold);
  }
  .wrong :global(svg) {
    flex: none;
    margin-top: 0.1em;
  }
  @media (max-width: 479px) {
    thead th + th,
    td {
      width: 5rem;
      padding-left: 0.5rem;
    }
    input {
      padding: 0 0.5rem;
    }
  }
</style>
