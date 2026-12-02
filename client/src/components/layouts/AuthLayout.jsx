import { Outlet } from "react-router-dom";

const LANDING_URL = (import.meta.env.VITE_LANDING_URL || "https://studeq.onrender.com").replace(/\/+$/, "");

const AuthLayout = () => {
  return (
    <div className="min-h-screen bg-[#fbfaf6]">
      <div className="mx-auto max-w-[1160px] px-5 pt-2 flex justify-end">
        <a
          href={`${LANDING_URL}/`}
          className="text-xs font-medium text-[#686274] hover:text-[#7c3aed] transition"
        >
          ← Back to home
        </a>
      </div>
      <Outlet />
    </div>
  );
};

export default AuthLayout;
