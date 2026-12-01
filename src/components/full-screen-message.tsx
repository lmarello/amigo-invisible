export function FullScreenMessage({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <main className="dots-dark flex min-h-dvh items-center justify-center p-6">
      <div className="flex w-full max-w-sm flex-col gap-4 rounded-[28px] bg-white p-7 text-lg leading-relaxed shadow-xl">
        <h1 className="text-4xl leading-none">{title}</h1>
        {children}
      </div>
    </main>
  );
}
