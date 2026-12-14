import { cookies } from "next/headers";
import { Suspense } from "react";

async function ThemeValue() {
  const jar = await cookies();
  const theme = jar.get("theme")?.value ?? "none";
  return <p>theme={theme}</p>;
}

export default function Page() {
  return (
    <main>
      <h1>Reads cookies</h1>
      <p>COOKIE_SHELL_MARKER</p>
      <Suspense fallback={<p>theme=loading</p>}>
        <ThemeValue />
      </Suspense>
    </main>
  );
}
