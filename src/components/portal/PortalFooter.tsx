const PortalFooter = () => {
  return (
    <footer className="border-t border-border bg-secondary/50 py-10">
      <div className="container">
        <div className="flex flex-col items-center justify-between gap-4 md:flex-row">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-md bg-primary">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
                <path d="M12 2L2 7L12 12L22 7L12 2Z" fill="hsl(var(--primary-foreground))" />
                <path d="M2 17L12 22L22 17" stroke="hsl(var(--primary-foreground))" strokeWidth="2" strokeLinecap="round" />
                <path d="M2 12L12 17L22 12" stroke="hsl(var(--primary-foreground))" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </div>
            <span className="font-heading text-sm font-bold text-foreground">Amplify Talentos</span>
          </div>

          <p className="text-xs text-muted-foreground">
            © 2026 Amplify Talentos. Potencializando talentos com inteligência artificial.
          </p>
        </div>
      </div>
    </footer>
  );
};

export default PortalFooter;
