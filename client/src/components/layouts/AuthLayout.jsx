import { Outlet } from "react-router-dom";
import { landingHref } from "../../lib/siteUrls.js";

const AuthLayout = () => {
  return (
    <div className="min-h-screen bg-[#fbfaf6]">
      <div className="mx-auto max-w-[1160px] px-5 pt-2 flex justify-end">
        <a
          href={landingHref("/")}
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
