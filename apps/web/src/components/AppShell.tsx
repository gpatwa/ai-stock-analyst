import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";

export function AppShell() {
  const auth = useAuth();
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
          <Link to="/companies" className="text-lg font-semibold tracking-normal">
            AI Stock Analyst
          </Link>
          <nav className="flex items-center gap-3 text-sm">
            <NavLink
              to="/companies"
              className={({ isActive }) => (isActive ? "font-medium text-primary" : "text-muted-foreground")}
            >
              Companies
            </NavLink>
            {auth.user ? <span className="hidden text-muted-foreground sm:inline">{auth.user.email}</span> : null}
            <Button
              variant="outline"
              size="sm"
              onClick={async () => {
                await auth.logout();
                navigate("/login");
              }}
            >
              Sign out
            </Button>
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8">
        <Outlet />
      </main>
    </div>
  );
}
