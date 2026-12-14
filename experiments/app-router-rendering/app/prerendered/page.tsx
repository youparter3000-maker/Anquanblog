export default function PrerenderedPage() {
  return (
    <main>
      <h1>Prerendered route</h1>
      <p>PRERENDERED_MARKER</p>
      <p>This route does not call cookies, headers, or fetch.</p>
    </main>
  );
}
