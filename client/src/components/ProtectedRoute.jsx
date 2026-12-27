import React, { useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import useUser from "../ContextApi/useUser.js";

const POST_LOGIN_REDIRECT_KEY = "studeq_post_login_redirect";
const AUTH_PUBLIC_PATHS = new Set(["/", "/login", "/register", "/verify-email", "/reset-password"]);

const ProtectedRoute = ({ component }) => {
  const { user, loading } = useUser();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (!loading && !user) {
      const pathname = location.pathname || "";
      const targetPath = `${pathname}${location.search || ""}`;
      if (targetPath && pathname.startsWith("/") && !AUTH_PUBLIC_PATHS.has(pathname)) {
        try {
          sessionStorage.setItem(POST_LOGIN_REDIRECT_KEY, targetPath);
        } catch {
          // ignore storage quota errors
        }
      }
      navigate("/login", { replace: true });
    }
  }, [loading, user, navigate, location.pathname, location.search]);

  if (loading) return null;
  return user ? component : null;
};

export default ProtectedRoute;
