<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { CircleAlert, Clock, Eye, EyeOff } from '@lucide/svelte';
  import PageHeader from '$lib/components/PageHeader.svelte';
  import { PAGE_KINDS } from '$lib/page-kinds';
  import { Button } from '$lib/ui/button';
  import { signIn } from './session.svelte';

  const MESSAGES = {
    empty: 'Vyplňte uživatelské jméno i heslo.',
    invalid: 'Nesprávné uživatelské jméno nebo heslo.',
    unavailable: 'Server neodpovídá. Zkuste to prosím za chvíli znovu.'
  };

  let username = $state('');
  let password = $state('');
  let shown = $state(false);
  let sending = $state(false);
  let failure = $state<keyof typeof MESSAGES | null>(null);
  let usernameField: HTMLInputElement;
  let passwordField: HTMLInputElement;

  const expired = $derived(page.url.searchParams.has('vyprselo') && !failure);

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    if (sending) return;
    const name = username.trim();
    if (!name || !password) {
      failure = 'empty';
      (name ? passwordField : usernameField).focus();
      return;
    }
    sending = true;
    failure = null;
    const result = await signIn(name, password).catch(() => 'unavailable' as const);
    if (result === 'ok') {
      await goto(resolve('/admin'), { replaceState: true });
      return;
    }
    sending = false;
    failure = result;
    // The name stays; only a refused password has to be typed again.
    if (result === 'invalid') password = '';
    passwordField.focus();
  }
</script>

<svelte:head>
  <title>Přihlášení do administrace | TdA</title>
  <meta name="robots" content="noindex" />
</svelte:head>

<div class="login">
  <PageHeader kind={PAGE_KINDS.admin.label} icon={PAGE_KINDS.admin.icon} title="Přihlášení" />

  <form onsubmit={submit} novalidate aria-label="Přihlášení">
    {#if failure}
      <p class="notice error" role="alert" id="login-error">
        <CircleAlert class="size-5" aria-hidden="true" />{MESSAGES[failure]}
      </p>
    {:else if expired}
      <p class="notice" role="status">
        <Clock class="size-5" aria-hidden="true" />Přihlášení vypršelo. Přihlaste se znovu.
      </p>
    {/if}

    <div class="field">
      <label for="username">Uživatelské jméno</label>
      <input
        id="username"
        name="username"
        type="text"
        autocomplete="username"
        autocapitalize="none"
        autocorrect="off"
        spellcheck="false"
        required
        bind:value={username}
        bind:this={usernameField}
        aria-invalid={failure === 'invalid' || (failure === 'empty' && !username.trim())}
        aria-describedby={failure ? 'login-error' : undefined}
      />
    </div>

    <div class="field">
      <label for="password">Heslo</label>
      <div class="secret">
        <input
          id="password"
          name="password"
          type={shown ? 'text' : 'password'}
          autocomplete="current-password"
          required
          bind:value={password}
          bind:this={passwordField}
          aria-invalid={failure === 'invalid' || (failure === 'empty' && !password)}
          aria-describedby={failure ? 'login-error' : undefined}
        />
        <button
          type="button"
          onclick={() => (shown = !shown)}
          aria-pressed={shown}
          aria-label="Zobrazit heslo"
          title={shown ? 'Skrýt heslo' : 'Zobrazit heslo'}
        >
          {#if shown}<EyeOff class="size-5" aria-hidden="true" />{:else}<Eye
              class="size-5"
              aria-hidden="true"
            />{/if}
        </button>
      </div>
    </div>

    <Button type="submit" size="lg" aria-disabled={sending}>
      {sending ? 'Přihlašuji…' : 'Přihlásit se'}
    </Button>
  </form>
</div>

<style>
  .login {
    max-width: 26rem;
    margin: clamp(0rem, 6vh, 4rem) auto 0;
  }
  /* A paper card with a coloured top band, like the line timetables. */
  form {
    display: grid;
    gap: 1.25rem;
    padding: 1.5rem;
    border: 1px solid var(--border);
    border-top: 6px solid var(--primary);
    border-radius: var(--radius);
    background: var(--card);
    box-shadow: var(--shadow-sm);
  }
  .field {
    display: grid;
    gap: 0.375rem;
  }
  label {
    font-size: var(--fs-base);
    font-weight: var(--weight-strong);
  }
  input {
    width: 100%;
    height: 3rem;
    padding: 0 0.875rem;
    border: 1px solid var(--input);
    border-radius: var(--radius);
    background: var(--background);
    color: var(--foreground);
    font: inherit;
    font-size: var(--fs-base);
    transition:
      border-color var(--motion-fast) var(--ease-out),
      box-shadow var(--motion-fast) var(--ease-out);
  }
  input:focus-visible {
    border-color: var(--ring);
    outline: none;
    box-shadow: 0 0 0 3px color-mix(in oklch, var(--ring) 22%, transparent);
  }
  input[aria-invalid='true'] {
    border-color: var(--destructive);
  }
  .secret {
    position: relative;
  }
  .secret input {
    padding-right: 3.25rem;
  }
  .secret button {
    position: absolute;
    inset: 0.125rem 0.125rem 0.125rem auto;
    display: grid;
    place-items: center;
    width: 2.75rem;
    border-radius: var(--radius);
    color: var(--muted-foreground);
    cursor: pointer;
  }
  .secret button:hover {
    color: var(--foreground);
  }
  .secret button:focus-visible {
    outline-offset: -3px;
  }
  .notice {
    display: flex;
    align-items: center;
    gap: 0.625rem;
    padding: 0.625rem 0.75rem;
    border-radius: var(--radius);
    background: var(--muted);
    font-weight: var(--weight-semibold);
    line-height: 1.35;
  }
  .notice :global(svg) {
    flex: none;
  }
  .notice.error {
    background: color-mix(in oklch, var(--destructive) 10%, transparent);
    color: var(--destructive);
  }
</style>
