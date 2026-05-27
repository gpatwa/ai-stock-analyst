import { Navigate, Outlet } from "react-router-dom";
import { getAccessToken } from "@/lib/api";
import { useAuth } from "@/lib/auth";

export function ProtectedRoute() {
  const auth = useAuth();

  if (!getAccessToken()) return <Navigate to="/login" replace />;
  if (auth.isLoading) return <div className="py-10 text-sm text-muted-foreground">Loading session...</div>;

  return <Outlet />;
}
