/** Plain GET form: works before any JavaScript loads. */
/** `classes` replaces the app styling (the landing page brings its own). */
export function JoinCodeForm({ compact, classes, submitLabel = 'Go' }: { compact?: boolean; classes?: { form: string; input: string; button: string }; submitLabel?: string }) {
  return (
    <form action="/j" method="get" className={classes?.form ?? 'flex w-full max-w-sm items-stretch gap-2'}>
      <label htmlFor={compact ? 'code-compact' : 'code'} className="sr-only">Have a code?</label>
      <input
        id={compact ? 'code-compact' : 'code'}
        name="code"
        required
        minLength={4}
        maxLength={8}
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        placeholder="Have a code?"
        className={classes?.input ?? 'h-12 min-w-0 flex-1 rounded border border-border-control bg-transparent px-3 font-mono text-md uppercase tracking-[0.15em] placeholder:font-sans placeholder:normal-case placeholder:tracking-normal placeholder:text-fg-3 focus:border-accent focus:outline-none focus:shadow-glow lg:h-10'}
      />
      <button type="submit" className={classes?.button ?? 'h-12 rounded border border-border-strong px-4 text-sm font-medium hover:bg-hover lg:h-10'}>{submitLabel}</button>
    </form>
  );
}
