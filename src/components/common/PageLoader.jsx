// Shown while a lazily loaded page is downloading
export default function PageLoader() {
  return (
    <div className="grid min-h-[calc(100vh-3.5rem)] place-items-center">
      <div className="spinner"></div>
    </div>
  );
}
