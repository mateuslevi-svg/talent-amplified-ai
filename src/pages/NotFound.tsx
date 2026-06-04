import { useLocation } from "react-router-dom";
import { useEffect } from "react";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
    
    // Fallback: If the path starts with /vagas/ or /vaga/, try to redirect to /vaga/
    if (location.pathname.startsWith('/vagas/') || location.pathname.startsWith('/vaga/')) {
      const parts = location.pathname.split('/');
      const idOrSlug = parts[2];
      if (idOrSlug) {
        window.location.href = `/vaga/${idOrSlug}`;
      }
    }
  }, [location.pathname]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted">
      <div className="text-center">
        <h1 className="mb-4 text-4xl font-bold">404</h1>
        <p className="mb-4 text-xl text-muted-foreground">Oops! Page not found</p>
        <a href="/" className="text-primary underline hover:text-primary/90">
          Return to Home
        </a>
      </div>
    </div>
  );
};

export default NotFound;
