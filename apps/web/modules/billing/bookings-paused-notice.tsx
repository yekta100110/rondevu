export function BookingsPausedNotice(props: { title: string; description: string }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="surface-elevated flex w-full max-w-md flex-col gap-3 rounded-2xl p-7 text-center sm:p-8">
        <h1 className="type-title-3 text-balance text-foreground">{props.title}</h1>
        <p className="type-footnote text-pretty text-muted-foreground">{props.description}</p>
      </div>
    </main>
  );
}
