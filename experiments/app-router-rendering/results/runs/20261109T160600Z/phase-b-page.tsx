import { cookies } from "next/headers";

export default async function Page() {
  const jar = await cookies();
  const theme = jar.get("theme")?.value ?? "none";
  return (
    <main>
      <h1>Reads cookies</h1>
      <p>COOKIE_PAGE_MARKER</p>
      <p>theme={theme}</p>
    </main>
  );
}
